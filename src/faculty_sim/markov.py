"""Discrete-time Markov chain of student locations."""
from math import gcd
import numpy as np
from .config import PARAMS

STATES = PARAMS["markov"]["states"]


def brief_matrix(): return np.array(PARAMS["markov"]["P"], float)


def transient(P, pi0, steps):
    out = [np.asarray(pi0, float)]
    for _ in range(steps): out.append(out[-1] @ P)
    return np.array(out)


def stationary(P):
    n = len(P)
    A = np.vstack([P.T - np.eye(n), np.ones(n)])
    return np.linalg.lstsq(A, np.r_[np.zeros(n), 1.0], rcond=None)[0]


def is_irreducible(P):
    n = len(P)
    return bool((np.linalg.matrix_power(np.eye(n) + (P > 0), n - 1) > 0).all())


def chain_period(P):
    """gcd of the lengths of cycles through state 0 (irreducible chain)."""
    n, B, X, g = len(P), P > 0, np.eye(len(P), dtype=bool), 0
    for k in range(1, 2 * n * n + 1):
        X = (X.astype(int) @ B.astype(int)) > 0
        if X[0, 0]: g = gcd(g, k)
    return g
