"""Groups, their weekly schedule, and the reconstruction of missing timetables."""
from collections import defaultdict
from dataclasses import dataclass, field
from functools import lru_cache
import numpy as np, pandas as pd
from scipy.optimize import linear_sum_assignment
from .building import away, distance, place_of, route
from .config import PARAMS, ROOT

DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu"]
CLEAN = ROOT / "data/clean"
RANK = {"TP": 0, "TD": 1, "L": 2}                  # if a printed timetable has a clash, keep the compulsory session
SIZE = PARAMS["faculty"]["seats"]


def kind(r):
    if r.startswith(("A", "ED-A")): return "amphi"
    if r.startswith(("LabPh", "LC")): return "science_lab"
    if r.startswith(("L", "ED-L")): return "computer_lab"
    return "unknown" if r == "?" else "classroom"


@dataclass
class Group:
    programme: str; name: str; size: int
    plan: dict = field(default_factory=dict)       # (day, slot) -> (type, [rooms])

    def day(self, d): return {s: v for (dd, s), v in self.plan.items() if dd == d}


def formations(): return pd.read_csv(CLEAN / "formations.csv", keep_default_na=False, na_values=[""]).set_index("code")


def official(): return pd.read_csv(CLEAN / "sessions.csv")


def reconstructed(member=0):
    """Sessions of ensemble member `member` for programmes without an official timetable."""
    p = CLEAN / "reconstructed.csv"
    if not p.exists(): return official().iloc[:0]
    r = pd.read_csv(p); have = set(official().programme)
    r = r[~r.programme.isin(have)]                 # an official timetable always wins
    return r[r.member == member % r.member.nunique()] if len(r) else r


def sessions(member=0): return pd.concat([official(), reconstructed(member)], ignore_index=True)


def group_names(code, n, rows):
    named = sorted({g for x in rows.groups for g in x.split("+") if g != "*"}, key=lambda g: (g[0], int(g[1:])))
    return named if len(named) == n else [f"G{i + 1}" for i in range(n)]


def build_groups(member=0, scale=1.0, sess=None):
    f, s = formations(), sessions(member) if sess is None else sess
    out = []
    for code, r in f.iterrows():
        rows = s[s.programme == code]; n = int(r.groups); names = group_names(code, n, rows)
        total = int(round(r.headcount * scale)); base, extra = divmod(total, n)
        gs = {g: Group(code, g, base + (i < extra)) for i, g in enumerate(names)}
        for x in rows.itertuples():
            for g in (names if x.groups == "*" else x.groups.split("+")):
                if g not in gs: continue
                old = gs[g].plan.get((x.day, x.slot))
                if old is None or RANK[x.type] < RANK[old[0]]: gs[g].plan[x.day, x.slot] = (x.type, x.rooms.split("+"))
        out += gs.values()
    return out


def slot_presence(groups, attendance=True):
    """Expected students in class, array day x slot."""
    a = PARAMS["faculty"]["attendance"]; m = np.zeros((5, 6))
    for g in groups:
        for (d, s), (t, _) in g.plan.items(): m[DAYS.index(d), s - 1] += g.size * (a[t] if attendance else 1)
    return m


def room_load(groups):
    """Expected students per (room, day, slot); a session in several rooms is split equally."""
    a = PARAMS["faculty"]["attendance"]; load = defaultdict(float)
    for g in groups:
        for (d, s), (t, rooms) in g.plan.items():
            for r in rooms:
                if r != "?": load[r, d, s] += g.size * a[t] / len(rooms)
    return load


# ---------------------------------------------------------------- reconstruction
def reconstruct(code, n_groups, n_lect, n_td, n_tp, rng, base=None, taken=None, max_day=5, tries=200):
    """Random timetable that respects every hard constraint.

    Hard: a room holds one session at a time (rooms used by the official timetable are excluded), lectures gather
    all groups in a free amphitheatre, a group attends one session at a time and at most `max_day` a day.
    Soft: slots are drawn with the frequencies seen in the official timetable, and sessions next to another session
    of the same group are preferred, which gives compact days as in real timetables.  Two sessions in a row are never
    in two different buildings: the official timetable almost always avoids it.
    """
    base = official() if base is None else base
    freq = np.ones((5, 6))
    for x in base.itertuples(): freq[DAYS.index(x.day), x.slot - 1] += 1
    used0 = {(r, DAYS.index(x.day), x.slot - 1) for x in base.itertuples() for r in x.rooms.split("+") if r != "?"}
    if taken: used0 |= taken
    pool = defaultdict(list)
    for r in sorted({r for x in base.rooms for r in x.split("+")}): pool[kind(r)].append(r)
    cells = [(d, s) for d in range(5) for s in range(6)]
    for _ in range(tries):
        used, busy, rows, far = set(used0), np.zeros((n_groups, 5, 6), bool), [], np.zeros((n_groups, 5, 6), int)

        def rooms_for(groups, rtype, d, s):
            """Free rooms that do not force a change of building just before or after another session."""
            near = {int(v) for q in (s - 1, s + 1) if 0 <= q < 6 for v in far[groups, d, q] if v}
            return [r for r in pool[rtype] if (r, d, s) not in used and near <= {1 + away(r)}]

        def place(groups, rtype, typ):
            sub = busy[groups]; load = sub.sum(2).max(0); w = np.zeros(30)
            for i, (d, s) in enumerate(cells):
                if sub[:, d, s].any() or load[d] >= max_day: continue
                if typ == "L" and sum(1 for q in rows if q[2] == "L" and q[0] == d) >= 3: continue
                if not rooms_for(groups, rtype, d, s): continue
                near = (s > 0 and sub[:, d, s - 1].any()) or (s < 5 and sub[:, d, s + 1].any())
                w[i] = freq[d, s] * (3 if near else 1)
            if not w.any(): return False
            d, s = cells[rng.choice(30, p=w / w.sum())]
            free = rooms_for(groups, rtype, d, s)
            r = free[rng.integers(len(free))]
            used.add((r, d, s)); busy[groups, d, s] = True; far[groups, d, s] = 1 + away(r); rows.append((d, s, typ, groups, r))
            return True

        ok = all(place(list(range(n_groups)), "amphi", "L") for _ in range(n_lect))
        jobs = [(g, t) for g in range(n_groups) for t in ["TP"] * n_tp + ["TD"] * n_td]
        for j in rng.permutation(len(jobs)) if ok else []:
            g, t = jobs[j]
            if not place([g], "classroom" if t == "TD" else "computer_lab", t): ok = False; break
        if ok:
            df = pd.DataFrame([dict(source="RECON", programme=code, day=DAYS[d], slot=s + 1, type=t,
                                    groups="*" if len(g) > 1 or n_groups == 1 else f"G{g[0] + 1}", rooms=r, subject="reconstructed")
                               for d, s, t, g, r in rows])
            return df, used - used0
    raise RuntimeError(f"no feasible timetable found for {code}")


def leave_one_out(code, rng, runs=20):
    """Hide a known programme, reconstruct it, and compare the number of its students in class per (day, slot)."""
    f, s = formations(), official(); r = f.loc[code]; true = s[s.programme == code]; n = int(r.groups)
    names = group_names(code, n, true)
    per = lambda t: int(round(sum(n if g == "*" else len(g.split("+")) for g in true[true.type == t].groups) / n))
    one = lambda df: slot_presence([g for g in build_groups(sess=df) if g.programme == code])
    T = one(true); R = np.array([one(reconstruct(code, n, per("L"), per("TD"), per("TP"), rng, base=s[s.programme != code])[0]) for _ in range(runs)])
    whole = slot_presence(build_groups(sess=s))
    return dict(code=code, students=int(r.headcount), true=T, recon=R,
                bias_slot=float(np.abs(R.mean(0) - T).mean() / r.headcount), mae_slot=float(np.abs(R - T).mean() / r.headcount),
                err_total=float(abs(R.sum((1, 2)).mean() - T.sum()) / T.sum()),
                faculty_err=float(np.abs(R - T).mean() / whole.mean()))


def rhythm(groups):
    """Shape of the week, mean over the groups: sessions a week, % of days with 3 or 4 and with 5 sessions, free slots between two
    sessions of a day (per week), and % of the days with class that start at 08:00 and that end at 17:00."""
    days = [sorted(g.day(d)) for g in groups for d in DAYS]; busy = [s for s in days if s]; n = len(groups)
    return dict(week=sum(map(len, days)) / n, three_four=100 * np.mean([len(s) in (3, 4) for s in days]), five=100 * np.mean([len(s) == 5 for s in days]),
                gaps=sum(s[-1] - s[0] + 1 - len(s) for s in busy) / n, first=100 * np.mean([s[0] == 1 for s in busy]), last=100 * np.mean([s[-1] == 6 for s in busy]))


# ---------------------------------------------------------------- shifting half of the programmes
def shift_clashes(shifted, sess=None):
    """Room-slots needed at the same time by a delayed session and the next session of a programme that is not delayed."""
    use = defaultdict(set)
    for x in (sessions(0) if sess is None else sess).itertuples():
        for r in x.rooms.split("+"):
            if r != "?": use[r, x.day, x.slot].add(x.programme)
    split = sum(1 for v in use.values() if v & shifted and v - shifted)      # joint lectures cut in two
    return split + sum(1 for (r, d, s), v in use.items() if v & shifted and use.get((r, d, s + 1), set()) - shifted), len(use)


def close_labs(n, member=0):
    """Close the n busiest computer labs of the faculty: (weekly sessions they host, sessions that find another free one in the same slot)."""
    s = sessions(member); use = defaultdict(set); every = set()
    for x in s.itertuples():
        for r in x.rooms.split("+"):
            if kind(r) == "computer_lab" and not away(r): use[x.day, x.slot].add(r); every.add(r)
    busy = lambda r: sum(r in v for v in use.values())
    shut = set(sorted(every, key=lambda r: (-busy(r), r))[:n]); moved = sum(len(v & shut) for v in use.values())
    return moved, sum(min(len(v & shut), len(every - shut - v)) for v in use.values())


def keep_rooms(member=0):
    """Same sessions, same times, other classrooms: groups walk as little as possible between consecutive sessions.

    Slot by slot, an assignment problem minimises the metres walked from the previous room and to the next one.  A room only
    receives sessions that are no larger than the largest one it already hosts in the official week.  Amphitheatres
    and labs do not change.  Returns the sessions with their new rooms.
    """
    s = sessions(member).copy(); size = {(g.programme, g.name): g.size for g in build_groups(sess=s)}; names = defaultdict(list)
    for c, n in size: names[c].append(n)
    who = [frozenset((x.programme, g) for g in (names[x.programme] if x.groups == "*" else x.groups.split("+")) if (x.programme, g) in size) for x in s.itertuples()]
    s["_who"] = who; one = s[s.rooms.map(kind).eq("classroom") & ~s.rooms.str.contains("+", regex=False)]
    booked = one.groupby(["day", "slot", "rooms"])["_who"].agg(lambda v: frozenset().union(*v)); people = booked.map(lambda v: sum(size[g] for g in v))
    cap = people.groupby(level="rooms").max(); rooms = sorted(cap.index); new = {}
    shared = {(x.day, x.slot, r) for x in s.itertuples() if "+" in x.rooms for r in x.rooms.split("+")}
    fixed = defaultdict(dict)                                                # lectures and labs that stay where they are
    for x, w in zip(s.itertuples(), who):
        for g in w: fixed[x.day, x.slot][g] = x.rooms.split("+")[0]
    official_room = {(g, x.day, x.slot): x.rooms.split("+")[0] for x, w in zip(s.itertuples(), who) for g in w}

    def after(g, d, sl):
        """Next room of the group and its weight: 1 when it is fixed, 1/2 when it may still move."""
        return (fixed[d, sl + 1][g], 1) if g in fixed[d, sl + 1] else (official_room.get((g, d, sl + 1)), .5)

    for d in DAYS:
        before = {}
        for sl in range(1, 7):
            now = dict(fixed[d, sl])
            if (d, sl) in booked.index:
                b, free = booked[d, sl], [r for r in rooms if (d, sl, r) not in shared]
                walk = np.array([[sum(size[g] * distance(before[g], r) for g in b[old] if g in before) + sum(size[g] * near * distance(r, to) for g in b[old] for to, near in [after(g, d, sl)] if to) - .5 * (r == old) if people[d, sl, old] <= cap[r] else 1e9 for r in free] for old in b.index])
                i, j = linear_sum_assignment(walk)
                for a, c in zip(i, j):
                    new[d, sl, b.index[a]] = free[c]
                    for g in b.iloc[a]: now[g] = free[c]
            before = now
    s["rooms"] = [new.get((x.day, x.slot, x.rooms), x.rooms) for x in s.itertuples()]
    return s.drop(columns="_who")


def room_changes(groups):
    """Weekly number of times a student has two sessions in a row, and how often the second one is in another room."""
    n = m = 0
    for g in groups:
        for (d, sl), (_, r) in g.plan.items():
            nxt = g.plan.get((d, sl + 1))
            if nxt: n += g.size; m += g.size * (nxt[1][0] != r[0] or r[0] == "?")
    return n, m


def building_changes(groups):
    """Weekly number of times a student has two sessions in a row, and how often they are in two different buildings."""
    n = m = 0
    for g in groups:
        for (d, sl), (_, r) in g.plan.items():
            nxt = g.plan.get((d, sl + 1))
            if nxt: n += g.size; m += g.size * (away(nxt[1][0]) != away(r[0]))
    return n, m


def metres(groups):
    """Metres walked in a week between two consecutive sessions, all students together."""
    return sum(g.size * distance(r[0], g.plan[d, sl + 1][1][0], t, g.plan[d, sl + 1][0]) for g in groups for (d, sl), (t, r) in g.plan.items() if (d, sl + 1) in g.plan)


@lru_cache(None)
def corridor_users(members=10):
    """Per programme: expected students who pass between the hall and blocks B and C, array day x change of slot (0 before the first)."""
    a = PARAMS["faculty"]["attendance"]; out = {c: np.zeros((5, 7)) for c in formations().index}
    uses = lru_cache(None)(lambda x, y: any(g[0] == "hall-bc" for g in route(place_of(x) if x else ("street", 0), place_of(y) if y else ("street", 0))[1]))
    for m in range(members):
        for g in build_groups(m):
            for d, day in enumerate(DAYS):
                p = g.day(day)
                for b in range(7):
                    x, y = p.get(b), p.get(b + 1)
                    if (x or y) and uses(x and x[1][0], y and y[1][0]): out[g.programme][d, b] += g.size * a[(x or y)[0]] / members
    return out


def larger_wave(shifted):
    """Per day: people of the larger of the two waves in that corridor, at the busiest change of slot."""
    u = corridor_users(); late = sum((v for c, v in u.items() if c in shifted), np.zeros((5, 7)))
    return np.maximum(late, sum(u.values()) - late).max(1)


def best_half(seed=0, iters=24000, person=0.05):
    """Local search: about half of the students, few room clashes when they start later, and two waves of similar size in the busiest corridor.

    One clash counts as much as 20 people more in the larger wave of one day.
    """
    f, s = formations(), sessions(0); codes = list(f.index); size = f.headcount.to_dict(); half = sum(size.values()) / 2
    nxt, joint = defaultdict(int), defaultdict(int); use = defaultdict(set)
    for x in s.itertuples():
        for r in x.rooms.split("+"):
            if r != "?": use[r, x.day, x.slot].add(x.programme)
    for (r, d, sl), v in use.items():
        for a in v:
            for b in use.get((r, d, sl + 1), ()): nxt[a, b] += 1
            for b in v:
                if a < b: joint[a, b] += 1
    cost = lambda S: sum(n for (a, b), n in nxt.items() if a in S and b not in S) + sum(n for (a, b), n in joint.items() if (a in S) != (b in S)) \
        + 0.5 * max(0, abs(sum(size.get(c, 0) for c in S) - half) - 370) \
        + person * larger_wave(S).sum()     # within 5 % of one half
    r, best = np.random.default_rng(seed), None
    for _ in range(6):
        S = {c for c in codes if r.random() < .5}; c = cost(S)
        for i in range(iters // 6):
            N = S ^ set(r.choice(codes, size=r.integers(1, 4), replace=False)); cn = cost(N)
            if cn <= c or r.random() < np.exp((c - cn) / (8 * (1 - i / (iters / 6)) + .01)): S, c = N, cn
        if best is None or c < best[0]: best = (c, S)
    return tuple(sorted(str(c) for c in best[1]))
