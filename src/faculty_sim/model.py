"""Discrete-event simulation of the faculty in SimPy (process interaction).

simulate_brief  Model B: the brief's default faculty (Poisson entrances, Markov movements, service streams)
simulate_day    Model D: the real faculty; every student follows the official timetable of their group
run_service     one isolated service, used for the hand trace and for validation against queueing theory
Times are minutes after midnight.  All randomness comes from our own generator (rng.stream).
"""
from collections import defaultdict
import numpy as np, simpy
from . import variates as V
from .config import PARAMS
from .rng import stream
from .timetable import build_groups, kind, official, sessions

START, END = 450, 1080                                   # 07:30 to 18:00
N_MIN = END - START + 1
F, SV, B = PARAMS["faculty"], PARAMS["services"], PARAMS["brief"]
SLOTS = {i + 1: tuple(s) for i, s in enumerate(F["sessions"]["value"])}


def minute(t): return int(round(t)) - START


class Tally:
    """Records +1/-1 changes and rebuilds the number of people minute by minute."""
    def __init__(self): self.ev = defaultdict(list)
    def add(self, where, t, k): self.ev[where].append((t, k))
    def series(self, where):
        out = np.zeros(N_MIN + 1)
        for t, k in self.ev[where]: out[min(max(int(np.ceil(t)) - START, 0), N_MIN)] += k
        return out.cumsum()[:N_MIN]


class Service:
    """Counters with a first-come first-served queue, optional limit on people waiting or in service."""
    def __init__(self, env, servers, capacity=np.inf):
        self.env, self.res, self.capacity = env, simpy.Resource(env, servers), capacity
        self.waits, self.log, self.rejected, self.abandoned, self.served = [], [], 0, 0, 0
        self.busy = 0.0; self.area_q = self.area = 0.0; self._t = env.now; self._q = self._n = 0; self.max_q = 0
        self.arrivals = []

    def _mark(self, dq, dn):
        dt = self.env.now - self._t
        self.area_q += dt * self._q; self.area += dt * self._n
        self._t = self.env.now; self._q += dq; self._n += dn; self.max_q = max(self.max_q, self._q)

    def visit(self, service_time, patience=np.inf):
        """Generator: returns True when served, False when rejected or when patience runs out in the queue."""
        env, t0 = self.env, self.env.now; self.arrivals.append(t0)
        if self._n >= self.capacity: self.rejected += 1; return False
        self._mark(1, 1)
        with self.res.request() as req:
            if patience == np.inf: yield req
            else:
                yield req | env.timeout(max(patience, 0))
                if not req.triggered: self._mark(-1, -1); self.abandoned += 1; return False
            self._mark(-1, 0); w = env.now - t0; self.waits.append(w); self.log.append((t0, env.now, env.now + service_time))
            yield env.timeout(service_time)
            self.busy += service_time; self.served += 1; self._mark(0, -1)
        return True


def run_service(arrivals, services, servers, capacity=np.inf):
    env = simpy.Environment(); s = Service(env, servers, capacity)
    def customer(t, x):
        yield env.timeout(t); yield from s.visit(x)
    for t, x in zip(arrivals, services): env.process(customer(float(t), float(x)))
    env.run(); T = env.now
    return dict(waits=s.waits, log=s.log, rejected=s.rejected, served=s.served, T=T, mean_queue=s.area_q / T, mean_number=s.area / T,
                utilisation=s.busy / (T * servers), arrivals=len(arrivals), busy=s.busy, area=s.area)


def poisson_service(seed, k, lam, mean_service, servers, T, capacity=np.inf):
    """Week 3 assumptions: constant Poisson arrivals and exponential service on [0, T]."""
    g = stream(seed, k); n = int(lam * T + 8 * np.sqrt(lam * T) + 20)
    a = V.exponential(g, 1 / lam, n).cumsum(); a = a[a < T]
    return run_service(a, V.exponential(g, mean_service, len(a)), servers, capacity)


def nhpp(g, pieces):
    """Arrival times of a Poisson process with piecewise-constant rate (each piece is homogeneous)."""
    out = []
    for a, b, lam in pieces:
        t = a + V.exponential(g, 1 / lam) if lam > 0 else b
        while t < b: out.append(t); t += V.exponential(g, 1 / lam)
    return out


# ---------------------------------------------------------------- Model B
def simulate_brief(seed, k=0, scale=1.0, labs=3, counters=None):
    g, env = stream(seed, k), simpy.Environment(START); tally = Tally()
    P, states = [V.sampler(r) for r in PARAMS["markov"]["P"]], ["class", "lab", "library", "cafeteria", "outdoor"]
    caf, pr = SV["cafeteria"], SV["printer"]
    seats = {"class": sum(B["rooms"][x]["n"] * B["rooms"][x]["seats"] for x in ("amphi", "classroom")), "lab": labs * B["rooms"]["lab"]["seats"],
             "library": B["rooms"]["library"]["seats"]}
    here, turned = defaultdict(int), defaultdict(int); count = dict(entered=0, left=0)
    windows = B["sessions"]["value"]
    in_session = lambda t: any(a <= t < b for a, b in windows)

    def student():
        count["entered"] += 1; tally.add("present", env.now, 1)
        stay = max(V.normal(g, B["stay_h"]["mean"], B["stay_h"]["sd"]), B["stay_h"]["min"]) * 60
        out, s = env.now + stay, 4
        while env.now < out:
            s = P[s](g); loc = states[s]
            if loc == "class" and not in_session(env.now): loc = "outdoor"      # rooms are empty during the breaks
            if loc in seats and here[loc] >= seats[loc]: turned[loc] += 1; loc = "outdoor"
            here[loc] += 1; tally.add(loc, env.now, 1)
            yield env.timeout(min(30, out - env.now))
            here[loc] -= 1; tally.add(loc, env.now, -1)
        count["left"] += 1; tally.add("present", env.now, -1)

    def source():
        for t in nhpp(g, [(a, b, l * scale) for a, b, l in B["arrivals_per_min"]["value"]]):
            yield env.timeout(t - env.now); env.process(student())

    cafeteria, printer = Service(env, counters or caf["counters"]), Service(env, pr["servers"], pr["K"])
    lab_use = Service(env, labs * 30, labs * 30)                                # M/M/c/c: no waiting

    def feed(svc, pieces, mean):
        for t in nhpp(g, pieces):
            yield env.timeout(t - env.now); env.process(svc.visit(V.exponential(g, mean)))

    p0, p1 = caf["peak"]
    env.process(source())
    env.process(feed(cafeteria, [(START, p0, caf["rate_off"] * scale), (p0, p1, caf["rate_peak"] * scale), (p1, END, caf["rate_off"] * scale)], caf["mean_service"]))
    env.process(feed(printer, [(START, END, pr["rate"] * scale)], pr["mean_service"]))
    env.process(feed(lab_use, [(START, END, SV["free_labs"]["rate"] * scale)], SV["free_labs"]["mean_session"]))
    env.run(until=END)
    peak = [w for w, l in zip(cafeteria.waits, cafeteria.log) if p0 <= l[0] < p1]
    present = tally.series("present")
    kpi = dict(peak_present=float(present.max()), caf_wait=_mean(peak), caf_p95=_p95(peak), caf_max_queue=cafeteria.max_q,
               print_wait=_mean(printer.waits), print_loss=printer.rejected / max(len(printer.arrivals), 1), lab_loss=lab_use.rejected / max(len(lab_use.arrivals), 1),
               library_full=turned["library"])
    return dict(kpi=kpi, caf_log=cafeteria.log, print_log=printer.log, present=present, occupancy={s: tally.series(s) for s in states}, entered=count["entered"], left=count["left"],
                still_present=count["entered"] - count["left"])


def queue_series(log):
    """People waiting (not yet served) minute by minute, from (arrival, start, end) records."""
    t = Tally()
    for a, b, _ in log: t.add("q", a, 1); t.add("q", b, -1)
    return t.series("q")


def _mean(x): return float(np.mean(x)) if len(x) else 0.0
def _p95(x): return float(np.percentile(x, 95)) if len(x) else 0.0


# ---------------------------------------------------------------- Model D
def default_options():
    a = F["attendance"]
    return dict(attendance={t: a[t] for t in ("L", "TD", "TP")}, lead=(F["arrival_lead"]["mean"], F["arrival_lead"]["sd"]), lag=F["leave_lag"]["mean"],
                lunch=F["lunch_probability"]["value"], printing=F["print_probability"]["value"], leave_gap=F["leave_in_gap"]["value"],
                lunch_delay=F["lunch_delay"]["max"], meal=F["meal"]["mean"], counters=F["cafeteria_counters"]["value"], printers=F["printers"]["value"], K=SV["printer"]["K"],
                library=F["library_seats"]["value"], pc=F["seats"]["computer_lab"], closed_labs=0, scale=1.0,
                shift=0, shifted=())          # programmes in `shifted` start every session `shift` minutes later


FREE = ["lab", "library", "cafeteria", "outdoor"]


def simulate_day(day, seed, k=0, member=None, groups=None, over=None, trace=False):
    """One day of the real faculty.  member = which reconstructed SI timetable to use (default: replication number)."""
    o = {**default_options(), **(over or {})}
    g, env = stream(seed, k), simpy.Environment(START - 60); tally = Tally()
    custom = groups is not None
    if not custom:
        member = k if member is None else member
        groups = build_groups(member, o["scale"])
    P = np.array(PARAMS["markov"]["P"])[1:, 1:]; P = [V.sampler(r) for r in P / P.sum(1, keepdims=True)]   # movements during free time: "class" removed
    booked = defaultdict(set)
    s = sessions(member or 0) if not custom else official().iloc[:0]
    for x in s[s.day == day].itertuples():
        booked[x.slot] |= {r for r in x.rooms.split("+") if kind(r) == "computer_lab"}
    all_labs = {r for x in official().rooms for r in x.split("+") if kind(r) == "computer_lab"}
    n_labs = len(all_labs) - o["closed_labs"]
    slot_at = lambda t: next((i for i, (a, b) in SLOTS.items() if a <= t < b), None)
    pcs = lambda t: max(n_labs - len(booked[slot_at(t)]) if slot_at(t) else n_labs, 0) * o["pc"]
    cafeteria, printer = Service(env, o["counters"]), Service(env, o["printers"], o["K"])
    use, tries, refused = defaultdict(int), defaultdict(int), defaultdict(int); count = dict(entered=0, left=0); log = []
    U = g.random

    def note(who, what):
        if trace: log.append((env.now, who, what))

    def at(place, dt):
        """Stay dt minutes in a place."""
        if dt <= 0: return
        tally.add(place, env.now, 1); yield env.timeout(dt); tally.add(place, env.now, -1)

    def eat(until):
        """Queue at the cafeteria, give up when the next session starts, then sit and eat."""
        tally.add("cafeteria", env.now, 1)
        ok = yield from cafeteria.visit(V.exponential(g, SV["cafeteria"]["mean_service"]), until - env.now)
        if ok and env.now < until: yield env.timeout(min(V.exponential(g, o["meal"]), until - env.now))
        tally.add("cafeteria", env.now, -1)

    def lunch_time(a, b):
        """Moment at which a student free on [a, b] goes to eat (11:00-14:00), or None."""
        lo, hi = max(a, 660), min(b - 15, 840)
        return lo + U() * (hi - lo) if hi > lo else None

    def free_time(until, lunch):
        """Move between services with the Markov chain until the next session."""
        s, meal_at = 3, lunch_time(env.now, until) if lunch else None
        while env.now < until - 1e-9:
            now, rest = env.now, until - env.now
            if meal_at is not None:
                if now >= meal_at - 1e-9: meal_at = None; yield from eat(until); continue
                rest = meal_at - now
            s = P[s](g); place = FREE[s]
            if place == "cafeteria": place = "outdoor"                          # meals are generated by `lunch` only
            step = min(30, rest)
            if place == "lab":
                tries["lab"] += 1
                if use["lab"] >= pcs(now): refused["lab"] += 1; place = "outdoor"
                else: step = min(V.exponential(g, SV["free_labs"]["mean_session"]), rest)
            elif place == "library":
                tries["library"] += 1
                if use["library"] >= o["library"]: refused["library"] += 1; place = "outdoor"
            use[place] += 1; yield from at({"lab": "free_lab"}.get(place, place), step); use[place] -= 1

    def enter(): count["entered"] += 1; tally.add("present", env.now, 1)
    def leave(): count["left"] += 1; tally.add("present", env.now, -1)

    def job(t):
        yield env.timeout(t); yield from printer.visit(V.exponential(g, SV["printer"]["mean_service"]))

    def student(i, plan, delay):
        att = [(sl, *plan[sl]) for sl in sorted(plan) if U() < o["attendance"][plan[sl][0]]]
        if not att: return
        who, begin = f"student {i}", SLOTS[att[0][0]][0] + delay
        lead = V.normal(g, *o["lead"]) if o["lead"][1] else o["lead"][0]
        yield env.timeout(max(begin - lead, START - 60) - env.now)
        enter(); note(who, "arrives"); lunch = U() < o["lunch"]
        if o["printing"] and U() < o["printing"]:
            env.process(job(U() * max(SLOTS[att[-1][0]][1] + delay - env.now, 1)))
        for j, (sl, typ, rooms) in enumerate(att):
            a, b = SLOTS[sl][0] + delay, SLOTS[sl][1] + delay
            gap = a - env.now
            if j and gap >= 180 and U() < o["leave_gap"]:                        # goes home and comes back
                if lunch and 660 <= env.now < 840:
                    lunch = False; yield from at("outdoor", U() * o["lunch_delay"]); yield from eat(a)
                if a - env.now > 20:
                    leave(); yield env.timeout(a - env.now - 10); enter(); yield from at("outdoor", 10)
            elif j and gap > 0:
                before = env.now; yield from free_time(a, lunch)
                if before < 840 and a > 660: lunch = False
            elif gap > 0: yield from at("outdoor", gap)
            place = kind(rooms[0]); place = "classroom" if place == "unknown" else place
            note(who, place); yield from at(place, b - env.now)
        if lunch and 660 <= env.now < 840: yield from at("outdoor", U() * o["lunch_delay"]); yield from eat(env.now + 60)
        if o["lag"]: yield from at("outdoor", V.exponential(g, o["lag"]))
        note(who, "leaves"); leave()

    def teacher(start, end):
        yield env.timeout(max(start - 5 - env.now, 0)); tally.add("teachers", env.now, 1)
        yield env.timeout(end - env.now); tally.add("teachers", env.now, -1)

    n = 0
    for grp in groups:
        plan = grp.day(day)
        if not plan: continue
        delay = o["shift"] if grp.programme in o["shifted"] else 0
        for _ in range(grp.size): env.process(student(n, plan, delay)); n += 1
    late = {p: o["shift"] for p in o["shifted"]}
    # one teacher per occupied room: joint lectures of several programmes are one session
    taught = {(SLOTS[x.slot][0] + late.get(x.programme, 0), SLOTS[x.slot][1] + late.get(x.programme, 0), x.rooms if x.rooms != "?" else x.Index)
              for x in s[s.day == day].itertuples()}
    for a, b, _ in sorted(taught, key=str): env.process(teacher(a, b))
    env.run()
    places = ["amphi", "classroom", "computer_lab", "science_lab", "free_lab", "library", "cafeteria", "outdoor"]
    present = tally.series("present")
    kpi = dict(peak_present=float(present.max()), caf_wait=_mean(cafeteria.waits), caf_p95=_p95(cafeteria.waits), caf_max_queue=cafeteria.max_q,
               caf_abandon=cafeteria.abandoned / max(len(cafeteria.arrivals), 1), caf_customers=len(cafeteria.arrivals),
               print_wait=_mean(printer.waits), print_loss=printer.rejected / max(len(printer.arrivals), 1),
               lab_loss=refused["lab"] / max(tries["lab"], 1), library_loss=refused["library"] / max(tries["library"], 1))
    return dict(kpi=kpi, present=present, teachers=tally.series("teachers"), occupancy={p: tally.series(p) for p in places}, entered=count["entered"], left=count["left"], trace=log,
                caf_arrivals=np.array(cafeteria.arrivals), caf_log=cafeteria.log, print_log=printer.log)
