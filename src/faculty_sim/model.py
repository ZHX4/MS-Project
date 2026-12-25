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
from .timetable import build_groups, keep_rooms, kind, official, sessions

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
    a = F["attendance"]; v = lambda k: F[k]["value"]
    return dict(attendance={t: a[t] for t in ("L", "TD", "TP")}, lead=(F["arrival_lead"]["mean"], F["arrival_lead"]["sd"]), lag=F["leave_lag"]["mean"],
                lunch=v("lunch_out"), lunch_late=v("lunch_late"), trip=(F["lunch_trip"]["mean"], F["lunch_trip"]["sd"]), leave_gap=v("leave_in_gap"),
                kiosk=v("kiosk_share"), sellers=v("kiosk_sellers"), kiosk_service=F["kiosk_service"]["mean"], scale=1.0,
                keep_rooms=False, early=0.0, shift=0, shifted=())   # `early`: classes end 0 to `early` min before time; programmes in `shifted` start `shift` min later


PLACES = ["amphi", "classroom", "computer_lab", "science_lab", "garden", "kiosk", "hall"]    # garden: free slots; hall: before the first class and before leaving


def per_minute(times):
    out = np.zeros(N_MIN)
    for t in times: out[min(max(minute(t), 0), N_MIN - 1)] += 1
    return out


def busiest(times, width=10):
    """Largest number of events in any `width` consecutive minutes."""
    return float(np.convolve(per_minute(times), np.ones(width)).max())


def lunch_start(a, b, sat, o):
    """Free from a to b: (time of leaving for lunch, probability) or None.  sat = slots attended so far."""
    t = max(a, F["lunch_window"]["start"]); late = F["lunch_window"]["late"]
    if b - t < 60: return None
    return t, o["lunch"] if t < late or (a < late + 60 and {3, 4} <= sat) else o["lunch_late"]


def simulate_day(day, seed, k=0, member=None, groups=None, over=None, trace=False):
    """One day of the real faculty.  member = which reconstructed SI timetable to use (default: replication number)."""
    o = {**default_options(), **(over or {})}
    g, env = stream(seed, k), simpy.Environment(START - 60); tally = Tally()
    custom = groups is not None
    if not custom:
        member = k if member is None else member
        groups = build_groups(member, o["scale"], keep_rooms(member) if o["keep_rooms"] else None)
    s = sessions(member or 0) if not custom else official().iloc[:0]
    kiosk = Service(env, o["sellers"])
    count = dict(entered=0, left=0, students=0); door, moves, log = [], [], []
    U = g.random; g2, end_early = stream(seed + 1, k), {}; g2.random()

    def ends(sl, room, delay):
        """How many minutes before the official time this class ends (the same for everybody in the room)."""
        if not o["early"]: return 0.0
        if (sl, room, delay) not in end_early: end_early[sl, room, delay] = o["early"] * g2.random()
        return end_early[sl, room, delay]

    def note(who, what):
        if trace: log.append((env.now, who, what))

    def at(place, dt):
        """Stay dt minutes in a place."""
        if dt <= 0: return
        tally.add(place, env.now, 1); yield env.timeout(dt); tally.add(place, env.now, -1)

    def enter(): count["entered"] += 1; tally.add("present", env.now, 1); door.append(env.now)
    def leave(): count["left"] += 1; tally.add("present", env.now, -1); door.append(env.now); moves.append(env.now)

    def buy(until):
        """Queue at the kiosk; give up when the next session starts."""
        moves.append(env.now); tally.add("kiosk", env.now, 1)
        yield from kiosk.visit(V.exponential(g, o["kiosk_service"]), until - env.now)
        tally.add("kiosk", env.now, -1)

    def rest(until, buys, place="garden"):
        """Garden (or hall) until the next session, with at most one stop at the kiosk."""
        if until - env.now <= 0: return
        moves.append(env.now)
        if buys:
            yield from at(place, U() * max(until - env.now - 5, 0)); yield from buy(until)
            if until > env.now: moves.append(env.now)
        yield from at(place, until - env.now)

    def go_out(until):
        """Leave the faculty and be back at `until`."""
        leave(); yield env.timeout(max(until - env.now, 0)); enter()

    def free_time(b, sat, buys, who):
        """A free slot.  Returns True when the student already waits next to the room at the end."""
        a = env.now
        if b - a >= 180 and U() < o["leave_gap"]: note(who, "goes home"); yield from go_out(b - 10); yield from rest(b, False, "hall"); return True
        meal = lunch_start(a, b, sat, o)
        if meal and U() < meal[1]:
            if meal[0] > a: yield from rest(meal[0], False)
            yield from at("hall", 10 * U())
            back = min(env.now + max(V.normal(g, *o["trip"]) if o["trip"][1] else o["trip"][0], 20), b - 5)
            note(who, "goes out to eat"); tally.add("lunch", env.now, 1); yield from go_out(back); tally.add("lunch", env.now, -1)
        yield from rest(b, buys); return False

    def student(i, plan, delay):
        att = [(sl, *plan[sl]) for sl in sorted(plan) if U() < o["attendance"][plan[sl][0]]]
        if not att: return
        count["students"] += 1; who, begin = f"student {i}", SLOTS[att[0][0]][0] + delay
        lead = V.normal(g, *o["lead"]) if o["lead"][1] else o["lead"][0]
        gaps = [j for j in range(1, len(att)) if att[j][0] > att[j - 1][0] + 1]       # free slots before session j
        buy_at = [0, *gaps, len(att)][int(U() * (len(gaps) + 2))] if o["kiosk"] and U() < o["kiosk"] else None
        yield env.timeout(max(begin - lead, START - 60) - env.now)
        enter(); note(who, "arrives"); last, sat, there = None, set(), False
        for j, (sl, typ, rooms) in enumerate(att):
            a, b = SLOTS[sl][0] + delay, SLOTS[sl][1] + delay
            if j in gaps: there = yield from free_time(a, sat, buy_at == j, who); last = None
            elif j == 0: there = a > env.now; yield from rest(a, buy_at == 0, "hall")
            elif there: yield from at("hall", a - env.now)
            place = kind(rooms[0]); place = "classroom" if place == "unknown" else place
            if not there and (rooms[0] != last or rooms[0] == "?"): moves.append(env.now)    # walks to another room
            same = j + 1 < len(att) and j + 1 not in gaps and att[j + 1][2][0] == rooms[0] != "?"
            early = 0.0 if same else ends(sl, rooms[0], delay); there = False
            note(who, place); yield from at(place, b - early - env.now); last = rooms[0]; sat.add(sl)
            if early and j + 1 < len(att) and j + 1 not in gaps: there = True; moves.append(env.now)       # walks now, waits outside the next room
        if buy_at == len(att): yield from buy(env.now + 60)
        if o["lag"]: yield from at("hall", V.exponential(g, o["lag"]))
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
    present, garden, out = tally.series("present"), tally.series("garden"), tally.series("lunch")
    kpi = dict(peak_present=float(present.max()), door10=busiest(door), moves10=busiest(moves), garden_peak=float(garden.max()), lunch_out=float(out.max()),
               kiosk_wait=_mean(kiosk.waits), kiosk_p95=_p95(kiosk.waits), kiosk_max_queue=kiosk.max_q, kiosk_abandon=kiosk.abandoned / max(len(kiosk.arrivals), 1),
               kiosk_customers=len(kiosk.arrivals), students=count["students"])
    return dict(kpi=kpi, present=present, teachers=tally.series("teachers"), occupancy={p: tally.series(p) for p in PLACES}, lunch=out, entered=count["entered"], left=count["left"], trace=log,
                door=per_minute(door), moves=per_minute(moves), kiosk_log=kiosk.log)
