"""Petri net of one computer lab: analysis and stochastic version.

Places       Open (free access allowed), Reserved (a session is announced), Session (running),
             Idle (free computers), InUse (computers used in free access), Tech, Away (technician)
Transitions  arrive, leave, reserve, evict (users leave before the session), start, end, call, back
A session starts only if every computer is free AND the technician is present (synchronisation).
"""
from dataclasses import dataclass
import numpy as np


@dataclass
class Net:
    places: list; transitions: list; Pre: np.ndarray; Post: np.ndarray; m0: tuple

    @property
    def C(self): return self.Post - self.Pre


def lab_net(N):
    P = ["Open", "Reserved", "Session", "Idle", "InUse", "Tech", "Away"]
    arcs = {"arrive": ({"Open": 1, "Idle": 1}, {"Open": 1, "InUse": 1}),
            "leave": ({"InUse": 1}, {"Idle": 1}),
            "reserve": ({"Open": 1}, {"Reserved": 1}),
            "evict": ({"Reserved": 1, "InUse": 1}, {"Reserved": 1, "Idle": 1}),
            "start": ({"Reserved": 1, "Idle": N, "Tech": 1}, {"Session": 1}),
            "end": ({"Session": 1}, {"Open": 1, "Idle": N, "Tech": 1}),
            "call": ({"Tech": 1}, {"Away": 1}),
            "back": ({"Away": 1}, {"Tech": 1})}
    Pre, Post = (np.array([[arcs[t][k].get(p, 0) for t in arcs] for p in P]) for k in (0, 1))
    return Net(P, list(arcs), Pre, Post, (1, 0, 0, N, 0, 1, 0))


def reachability(net, limit=20_000):
    idx, todo, edges, dead, bounded = {net.m0: 0}, [net.m0], [], [], True
    while todo:
        m = todo.pop(0); fired = False
        for t in range(len(net.transitions)):
            if (np.array(m) >= net.Pre[:, t]).all():
                fired = True; k = tuple(int(x) for x in np.array(m) + net.C[:, t])
                if k not in idx:
                    if len(idx) >= limit: bounded = False; break
                    idx[k] = len(idx); todo.append(k)
                edges.append((idx[m], t, idx[k]))
        if not fired: dead.append(m)
        if not bounded: break
    return dict(markings=list(idx), edges=edges, deadlocks=dead, bounded=bounded)


def is_live(net, g):
    """Strongly connected graph in which every transition appears: every transition stays fireable for ever."""
    n = len(g["markings"]); fwd, bwd = [[] for _ in range(n)], [[] for _ in range(n)]
    for a, _, b in g["edges"]: fwd[a].append(b); bwd[b].append(a)
    def reach(adj):
        seen, st = {0}, [0]
        while st:
            for y in adj[st.pop()]:
                if y not in seen: seen.add(y); st.append(y)
        return len(seen) == n
    return reach(fwd) and reach(bwd) and {t for _, t, _ in g["edges"]} == set(range(len(net.transitions)))


def p_invariants(net):
    """Minimal non-negative solutions of y C = 0 (Farkas algorithm)."""
    n = len(net.places); rows = [np.r_[net.C[i], np.eye(n, dtype=int)[i]] for i in range(n)]
    for t in range(len(net.transitions)):
        pos, neg = [r for r in rows if r[t] > 0], [r for r in rows if r[t] < 0]
        rows = [r for r in rows if r[t] == 0]
        for a in pos:
            for b in neg:
                r = a * -b[t] + b * a[t]; rows.append(r // np.gcd.reduce(r))
    ys = {tuple(int(x) for x in r[len(net.transitions):]) for r in rows}
    sup = {y: {i for i, x in enumerate(y) if x} for y in ys}
    return [np.array(y) for y in sorted(ys, reverse=True) if not any(sup[z] < sup[y] for z in ys)]


def default_rates(sessions_per_day=4.0, open_hours=9.0, arrival=0.5 / 3, stay=45.0):
    """Rates per minute. The reservation rate makes sessions follow each other as in the timetable."""
    gap = max(open_hours * 60 / sessions_per_day - 90, 5)
    return dict(arrive=arrival, leave=1 / stay, reserve=1 / gap, evict=1 / 3, start=1 / 2, end=1 / 90, call=1 / 240, back=1 / 10)


def spn_steady_state(net, rates):
    """CTMC of the stochastic net. 'leave' and 'evict' are infinite-server, the rest single-server."""
    g = reachability(net); n = len(g["markings"]); Q = np.zeros((n, n)); u = net.places.index("InUse")
    for a, t, b in g["edges"]:
        name = net.transitions[t]
        Q[a, b] += rates[name] * (g["markings"][a][u] if name in ("leave", "evict") else 1)
    np.fill_diagonal(Q, Q.diagonal() - Q.sum(1))
    pi = np.linalg.lstsq(np.vstack([Q.T, np.ones(n)]), np.r_[np.zeros(n), 1.0], rcond=None)[0]
    M = np.array(g["markings"]); s = net.places.index("Session")
    return dict(pi=pi, Q=Q, states=n, session_fraction=float(pi @ (M[:, s] > 0)), mean_in_use=float(pi @ M[:, u]))
