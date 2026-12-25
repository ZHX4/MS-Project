"""Random variates built on our generator."""
import numpy as np


def exponential(g, mean, n=None):
    """Inverse transform: X = -mean ln(U)."""
    return -mean * np.log(g.random(n))


def normal(g, mu, sd, n=None):
    """Box-Muller."""
    k = 1 if n is None else (n + 1) // 2
    r, t = np.sqrt(-2 * np.log(g.random(k))), 2 * np.pi * g.random(k)
    z = np.concatenate([r * np.cos(t), r * np.sin(t)])
    return mu + sd * (float(z[0]) if n is None else z[:n])


def discrete(g, p, n=None):
    """Inverse transform on the cumulative probabilities; returns indices."""
    c = np.cumsum(p); c[-1] = 1.0
    i = np.searchsorted(c, g.random(n), side="right")
    return int(i) if n is None else i
