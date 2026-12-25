"""CO2 in a room: dC/dt = n G 1e6 / V - Q/V (C - Cout). Time in hours, concentration in ppm."""
import numpy as np
from .config import PARAMS

_p = PARAMS["co2"]
V, G, COUT, LIMIT = _p["volume"], _p["per_student"], _p["outdoor"], _p["limit"]


def exact(n, Q, t, C0=COUT, V=V):
    eq = COUT + n * G * 1e6 / Q
    return eq + (C0 - eq) * np.exp(-Q * np.asarray(t, float) / V)


def solve(method, n, Q, T=1.5, dt=1 / 60, C0=COUT, V=V):
    f = lambda C: n * G * 1e6 / V - Q / V * (C - COUT)
    N = round(T / dt); t = np.linspace(0, T, N + 1); C = np.empty(N + 1); C[0] = C0
    for i in range(N):
        c = C[i]
        if method == "euler": C[i + 1] = c + dt * f(c)
        else:
            k1 = f(c); k2 = f(c + dt / 2 * k1); k3 = f(c + dt / 2 * k2); k4 = f(c + dt * k3)
            C[i + 1] = c + dt / 6 * (k1 + 2 * k2 + 2 * k3 + k4)
    return t, C


def min_ventilation(n, T=1.5, limit=LIMIT, V=V):
    """Smallest Q with C(t) <= limit on [0, T]. C is increasing, so only C(T) matters; bisection."""
    lo, hi = 1e-6, n * G * 1e6 / (limit - COUT) + 1
    if exact(n, lo, T, V=V) <= limit: return 0.0
    while hi - lo > 1e-6:
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if exact(n, mid, T, V=V) > limit else (lo, mid)
    return hi


def day_profile(occupancy, Q, V=V, slot_h=1.5, per_slot=18):
    """Exact solution chained over consecutive slots with n[i] people; returns hours and ppm."""
    t, c, C = [0.0], [COUT], COUT
    for i, n in enumerate(occupancy):
        h = np.linspace(0, slot_h, per_slot + 1)[1:]
        y = exact(n, Q, h, C, V); t += list(i * slot_h + h); c += list(y); C = float(y[-1])
    return np.array(t), np.array(c)
