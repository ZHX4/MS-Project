"""Discrete-event simulation of the faculty in SimPy (process interaction).

simulate_brief  Model B: the brief's default faculty (Poisson entrances, Markov movements, service streams)
simulate_day    Model D: the real faculty; every student follows the official timetable of their group
run_service     one isolated service, used for the hand trace and for validation against queueing theory
Times are minutes after midnight.  All randomness comes from our own generator (rng.stream).
"""
from collections import defaultdict
from datetime import date, timedelta
from math import cos, log, pi, sqrt
import numpy as np, simpy
from . import variates as V
from .building import B as PLAN, DOOR, away, place_of, prayer_times, route
from .config import PARAMS
from .rng import stream
from .timetable import DAYS, build_groups, keep_rooms, kind, official, sessions

START, END = 450, 1080                                   # 07:30 to 18:00
N_MIN = END - START + 1
F, SV, B = PARAMS["faculty"], PARAMS["services"], PARAMS["brief"]
SERVICES = PLAN["services"]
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
def simulate_brief(seed, k=0, scale=1.0, labs=3, counters=None, vary=None):
    """One day of the brief's faculty.  vary = factors applied to one input: caf_rate, caf_service, lab_rate, lab_session, stay."""
    x = dict(caf_rate=1.0, caf_service=1.0, lab_rate=1.0, lab_session=1.0, stay=1.0) | (vary or {})
    g, env = stream(seed, k), simpy.Environment(START); tally = Tally()
    P, states = [V.sampler(r) for r in PARAMS["markov"]["P"]], ["class", "lab", "library", "cafeteria", "outdoor"]
    caf, pr = SV["cafeteria"], SV["printer"]
    seats = {"class": sum(B["rooms"][x]["n"] * B["rooms"][x]["seats"] for x in ("amphi", "classroom")), "lab": labs * B["rooms"]["lab"]["seats"],
             "library": B["rooms"]["library"]["seats"]}
    here, turned, tried = defaultdict(int), defaultdict(int), defaultdict(int); count = dict(entered=0, left=0)
    windows = B["sessions"]["value"]
    in_session = lambda t: any(a <= t < b for a, b in windows)

    def student():
        count["entered"] += 1; tally.add("present", env.now, 1)
        stay = max(V.normal(g, B["stay_h"]["mean"], B["stay_h"]["sd"]), B["stay_h"]["min"]) * 60
        out, s = env.now + stay * x["stay"], 4
        while env.now < out:
            s = P[s](g); loc = states[s]
            if loc == "class" and not in_session(env.now): loc = "outdoor"      # rooms are empty during the breaks
            tried[loc] += 1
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
    env.process(feed(cafeteria, [(a, b, l * scale * x["caf_rate"]) for a, b, l in ((START, p0, caf["rate_off"]), (p0, p1, caf["rate_peak"]), (p1, END, caf["rate_off"]))], caf["mean_service"] * x["caf_service"]))
    env.process(feed(printer, [(START, END, pr["rate"] * scale)], pr["mean_service"]))
    env.process(feed(lab_use, [(START, END, SV["free_labs"]["rate"] * scale * x["lab_rate"])], SV["free_labs"]["mean_session"] * x["lab_session"]))
    env.run(until=END)
    peak = [w for w, l in zip(cafeteria.waits, cafeteria.log) if p0 <= l[0] < p1]
    present = tally.series("present")
    kpi = dict(peak_present=float(present.max()), caf_wait=_mean(peak), caf_p95=_p95(peak), caf_max_queue=cafeteria.max_q,
               print_wait=_mean(printer.waits), print_loss=printer.rejected / max(len(printer.arrivals), 1), lab_loss=lab_use.rejected / max(len(lab_use.arrivals), 1),
               library_full=turned["library"], lab_full=turned["lab"] / max(tried["lab"], 1), lab_busy=sum(min(e, END) - s for _, s, e in lab_use.log) / ((END - START) * labs * 30))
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
PLACES = ["amphi", "classroom", "computer_lab", "science_lab", "garden", "kiosk", "library", "prayer", "corridor"]
DRAWS = 64                                                # uniform numbers reserved for each student


def default_options():
    a = F["attendance"]; v = lambda k: F[k]["value"]; ms = lambda k: (F[k]["mean"], F[k]["sd"])
    return dict(attendance={t: a[t] for t in ("L", "TD", "TP")}, lead=ms("arrival_lead"), lag=F["leave_lag"]["mean"],
                lunch=v("lunch_out"), lunch_late=v("lunch_late"), trip=ms("lunch_trip"), leave_gap=v("leave_in_gap"),
                kiosk=v("kiosk_share"), sellers=v("kiosk_sellers"), kiosk_service=F["kiosk_service"]["mean"],
                library=v("library_visit"), library_seats=v("library_seats"), library_stay=F["library_stay"]["mean"],
                prayer=v("prayer_share"), prayer_min=v("prayer_minutes"), women=v("women_share"), date=v("date"),
                speed=ms("walking_speed"), agronomy=v("agronomy_walk"), scale=1.0,
                keep_rooms=False, early=0.0, shift=0, shifted=())   # `early`: classes end 0 to `early` min before time; programmes in `shifted` start `shift` min later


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


class Draws:
    """The random numbers of one student.  Each decision has its own place in the list, so a scenario changes the
    decision and never the luck of the student: the comparison between two scenarios is as sharp as possible."""
    def __init__(self, u): self.u = u
    def attends(self, sl): return self.u[sl - 1]
    def normal(self, i, m, sd): return m + sd * sqrt(-2 * log(self.u[i])) * cos(2 * pi * self.u[i + 1])
    def lead(self, p): return self.normal(6, *p)
    def speed(self, p): return min(max(self.normal(8, *p), .7), 2.0) * 60                      # metres per minute
    woman = property(lambda s: s.u[10]); prays = property(lambda s: s.u[11]); buys = property(lambda s: s.u[12]); buy_when = property(lambda s: s.u[13])
    def service(self, m): return -m * log(self.u[14])
    def lag(self, m): return -m * log(self.u[15])
    buy_at = property(lambda s: s.u[16])
    def stay(self, m): return -m * log(self.u[17])
    def home(self, sl): return self.u[17 + sl]                                               # sl = slot of the next class, 1 to 6
    def eats(self, sl): return self.u[23 + sl]
    def slow(self, sl): return self.u[29 + sl]
    def reads(self, sl): return self.u[35 + sl]
    def trip(self, sl, p): return self.normal(40 + 2 * sl, *p)                               # 42 to 53


def simulate_day(day, seed, k=0, member=None, groups=None, over=None, trace=False):
    """One day of the real faculty.  member = which reconstructed SI timetable to use (default: replication number)."""
    o = {**default_options(), **(over or {})}
    env = simpy.Environment(START - 60); tally = Tally(); custom = groups is not None
    if not custom:
        member = k if member is None else member
        groups = build_groups(member, o["scale"], keep_rooms(member) if o["keep_rooms"] else None)
    s = sessions(member or 0) if not custom else official().iloc[:0]
    kiosk = Service(env, o["sellers"]); prayers = prayer_times(date.fromisoformat(o["date"]) + timedelta(DAYS.index(day)))[:2]
    count = dict(entered=0, left=0, students=0, library=0, full=0, metres=0.0); door, moves, log_, late, links = [], [], [], [], defaultdict(list)
    g2 = stream(seed + 1, k); ends_u = {}
    SV_AT = {n: tuple(p) for n, p in SERVICES.items()}; far = o["agronomy"] - F["agronomy_walk"]["value"]; same_floor = PLAN["same_floor_m"]
    if o["early"]:
        g2.random(10)                                         # the first values after a small seed are small
        for room in sorted({r[0] for grp in groups for _, r in grp.day(day).values()}):
            for sl in range(1, 7): ends_u[room, sl] = g2.random()

    def note(who, what):
        if trace: log_.append((round(env.now, 6), who, what))

    def way(a, b):
        """Metres and links between two places; the distance to agronomy is an input."""
        d, path = route(a, b)
        return (d + far, tuple((n, w + far if n == "agronomy-street" else w) for n, w in path)) if far and "agronomy" in (a[0], b[0]) and a != b else (d, path)

    def student(i, plan, delay, u):
        x = Draws(u); att = [(sl, *plan[sl]) for sl in sorted(plan) if x.attends(sl) < o["attendance"][plan[sl][0]]]
        if not att: return
        who, v = f"student {i}", x.speed(o["speed"]); prays = o["prayer"] and x.prays < o["prayer"]; prayed = set()
        spot = [place_of(r[0], t) for _, t, r in att]; pos = ("street", 0); inside = False
        gaps = [j for j in range(1, len(att)) if att[j][0] > att[j - 1][0] + 1]                # free slots before session j
        buy = [0, *gaps, len(att)][int(x.buy_when * (len(gaps) + 2))] if o["kiosk"] and x.buys < o["kiosk"] else None
        prayer_room = SV_AT["prayer_women" if x.woman < o["women"] else "prayer_men"]

        def at(place, dt):
            if dt > 0: tally.add(place, env.now, 1); yield env.timeout(dt); tally.add(place, env.now, -1)

        def go(to, same=0.0):
            """Walk to another place, through the corridors; `same` = metres to another room of the same floor."""
            nonlocal pos, inside
            d, path = way(pos, to) if pos != to else (same, ())
            if d <= 0: return
            moves.append(env.now); count["metres"] += d; t = env.now
            for name, w in path: links[name].append(t + w / v / 2); t += w / v
            names = [n for n, _ in path]
            if DOOR in names:
                n = names.index(DOOR); before = sum(w for _, w in path[:n + (0 if inside else 1)]) / v
                yield from at("corridor" if inside else "road", before)
                inside = not inside; door.append(env.now); tally.add("present", env.now, 1 if inside else -1)
                count["entered" if inside else "left"] += 1; d -= before * v
            yield from at("corridor" if inside else "road", d / v); pos = to

        def need(a, b): return way(a, b)[0] / v                                               # minutes of walking

        def spend(until, j, extras=True):
            """Free time inside the faculty until the student must be in room j."""
            sl, goal = att[j][0], spot[j]
            if extras and until - env.now > 20:
                for p, tp in enumerate(prayers):
                    t0 = max(env.now, tp)
                    if prays and p not in prayed and t0 + need(pos, prayer_room) + o["prayer_min"] + need(prayer_room, goal) <= until:
                        if t0 > env.now + 5: yield from go(SV_AT["garden"]); yield from at("garden", t0 - env.now)
                        yield from go(prayer_room); note(who, "prays"); yield from at("prayer", o["prayer_min"]); prayed.add(p)
                if x.reads(sl) < o["library"] and until - env.now > 20:
                    yield from go(SV_AT["library"]); count["library"] += 1
                    if here["library"] >= o["library_seats"]: count["full"] += 1; note(who, "finds the library full")
                    else:
                        here["library"] += 1; note(who, "library"); yield from at("library", min(x.stay(o["library_stay"]), until - env.now - need(pos, goal))); here["library"] -= 1
            if buy == j and until - env.now > 2:
                wait = x.buy_at * max(until - env.now - 10, 0)
                if wait > 5: yield from go(SV_AT["garden"]); yield from at("garden", wait - need(pos, SV_AT["kiosk"]))
                yield from shop(max(until - need(SV_AT["kiosk"], goal), env.now))
            stop = until - need(SV_AT["garden"], goal)
            if extras and stop - need(pos, SV_AT["garden"]) - env.now > 3: yield from go(SV_AT["garden"]); yield from at("garden", stop - env.now)

        def shop(until):
            """Queue at the kiosk; give up when it is time to go to class."""
            yield from go(SV_AT["kiosk"]); tally.add("kiosk", env.now, 1)
            yield from kiosk.visit(x.service(o["kiosk_service"]), until - env.now); tally.add("kiosk", env.now, -1)

        def go_out(minutes, back):
            """Leave the campus, and pass the door again at `back` at the latest."""
            yield from go(("street", 0)); yield env.timeout(max(min(env.now + minutes, back) - env.now, 0))

        lead = x.lead(o["lead"]); start = SLOTS[att[0][0]][0] + delay; first = spot[0]
        begin = start - lead - need(pos, ("hall", 0) if first[0] != "agronomy" else first)
        yield env.timeout(max(begin, START - 60) - env.now); count["students"] += 1; note(who, "arrives"); sat, last = set(), None
        for j, (sl, typ, rooms) in enumerate(att):
            a, b = SLOTS[sl][0] + delay, SLOTS[sl][1] + delay; goal = spot[j]
            if j == 0:
                if buy == 0 and goal[0] != "agronomy": yield from spend(a, 0, extras=False)
            elif j in gaps:
                now = env.now; meal = lunch_start(now, a, sat, o)
                if a - now >= 180 and x.home(sl) < o["leave_gap"]: note(who, "goes home"); yield from go_out(1e9, a - 10 - need(("street", 0), goal))
                else:
                    if meal and x.eats(sl) < meal[1]:
                        if meal[0] > now: yield from spend(meal[0], j)
                        yield from at("corridor" if inside else "road", 10 * x.slow(sl)); note(who, "goes out to eat"); tally.add("lunch", env.now, 1)
                        yield from go_out(max(x.trip(sl, o["trip"]) if o["trip"][1] else o["trip"][0], 20), a - 5 - need(("street", 0), goal)); tally.add("lunch", env.now, -1)
                        if goal[0] != "agronomy" and a - env.now > 20: yield from spend(a, j)
                    elif pos[0] != "agronomy" or goal[0] != "agronomy": yield from spend(a, j)
            yield from go(goal, same_floor if last and (last != rooms[0] or last == "?") else 0.0)
            if j and j not in gaps and (rooms[0] != last or last == "?"): late.append(max(env.now - a, 0.0))
            place = "agronomy" if goal[0] == "agronomy" else kind(rooms[0]); place = "classroom" if place == "unknown" else place
            yield from at("agronomy" if place == "agronomy" else "corridor", a - env.now)
            stays = j + 1 < len(att) and j + 1 not in gaps and att[j + 1][2][0] == rooms[0] != "?"
            early = 0.0 if stays or not o["early"] else o["early"] * ends_u[rooms[0], sl]
            note(who, place); yield from at(place, b - early - env.now); last = rooms[0]; sat.add(sl)
        if buy == len(att) and inside: yield from shop(env.now + 60)
        if o["lag"] and inside: yield from at("corridor", x.lag(o["lag"]))
        yield from go(("street", 0)); note(who, "leaves")

    def teacher(start, end):
        yield env.timeout(max(start - 5 - env.now, 0)); tally.add("teachers", env.now, 1)
        yield env.timeout(end - env.now); tally.add("teachers", env.now, -1)

    here = defaultdict(int); todo = [(grp, grp.day(day)) for grp in groups]; todo = [(g, p) for g, p in todo if p]
    U = stream(seed, k).random(DRAWS * sum(g.size for g, _ in todo)).reshape(-1, DRAWS).tolist(); n = 0
    for grp, plan in todo:
        delay = o["shift"] if grp.programme in o["shifted"] else 0
        for _ in range(grp.size): env.process(student(n, plan, delay, U[n])); n += 1
    lateness = {p: o["shift"] for p in o["shifted"]}
    # one teacher per occupied room: joint lectures of several programmes are one session
    taught = {(SLOTS[r.slot][0] + lateness.get(r.programme, 0), SLOTS[r.slot][1] + lateness.get(r.programme, 0), r.rooms if r.rooms != "?" else r.Index)
              for r in s[s.day == day].itertuples() if not away(r.rooms.split("+")[0])}
    for a, b, _ in sorted(taught, key=str): env.process(teacher(a, b))
    env.run()
    present, garden, out = tally.series("present"), tally.series("garden"), tally.series("lunch"); prayer = tally.series("prayer"); agro = tally.series("agronomy")
    flow = {n: busiest(t) for n, t in links.items() if n not in ("agronomy-street", "street-plaza", DOOR)}
    kpi = dict(peak_present=float(present.max()), door10=busiest(door), moves10=busiest(moves), garden_peak=float(garden.max()), lunch_out=float(out.max()),
               corridor_peak=float(tally.series("corridor").max()), link10=max(flow.values(), default=0.0), late5=sum(t > 5 for t in late), changes=len(late), late_mean=_mean(late),
               agronomy_peak=float(agro.max()), prayer_peak=float(prayer.max()), library_visits=count["library"], library_full=count["full"] / max(count["library"], 1),
               walk_m=count["metres"] / max(count["students"], 1),
               kiosk_wait=_mean(kiosk.waits), kiosk_p95=_p95(kiosk.waits), kiosk_max_queue=kiosk.max_q, kiosk_abandon=kiosk.abandoned / max(len(kiosk.arrivals), 1),
               kiosk_customers=len(kiosk.arrivals), students=count["students"])
    return dict(kpi=kpi, present=present, teachers=tally.series("teachers"), occupancy={p: tally.series(p) for p in PLACES}, lunch=out, agronomy=agro, entered=count["entered"], left=count["left"], trace=log_,
                door=per_minute(door), moves=per_minute(moves), links={n: per_minute(t) for n, t in links.items()}, kiosk_log=kiosk.log, prayers=prayers)
