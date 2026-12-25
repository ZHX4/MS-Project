"""Random variates built on our generator."""
from bisect import bisect_right
from math import cos, log, pi, sqrt
import numpy as np


def exponential(g, mean, n=None):
    """Inverse transform: X = -mean ln(U)."""
    return -mean * log(g.random()) if n is None else -mean * np.log(g.random(n))


def normal(g, mu, sd, n=None):
    """Box-Muller."""
    if n is None: return mu + sd * sqrt(-2 * log(g.random())) * cos(2 * pi * g.random())
    k = (n + 1) // 2
    r, t = np.sqrt(-2 * np.log(g.random(k))), 2 * np.pi * g.random(k)
    z = np.concatenate([r * np.cos(t), r * np.sin(t)])
    return mu + sd * z[:n]


def discrete(g, p, n=None):
    """Inverse transform on the cumulative probabilities; returns indices."""
    c = np.cumsum(p); c[-1] = 1.0
    return bisect_right(c.tolist(), g.random()) if n is None else np.searchsorted(c, g.random(n), side="right")


def sampler(p):
    """Fast scalar version of `discrete` for a fixed distribution."""
    c = np.cumsum(p); c[-1] = 1.0; c = c.tolist()
    return lambda g: bisect_right(c, g.random())
