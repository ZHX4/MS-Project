"""Closed-form queueing models and operational laws. Rates per minute, times in minutes."""
from math import factorial


def mmc(lam, mu, c):
    a, rho = lam / mu, lam / (c * mu)
    if rho >= 1: raise ValueError(f"unstable queue: rho = {rho:.2f}")
    tail = a**c / factorial(c) / (1 - rho)
    p0 = 1 / (sum(a**k / factorial(k) for k in range(c)) + tail)
    pw = tail * p0; Lq = pw * rho / (1 - rho); Wq = Lq / lam
    return dict(rho=rho, p0=p0, p_wait=pw, Lq=Lq, Wq=Wq, W=Wq + 1 / mu, L=Lq + a)


def min_servers(lam, mu, max_wq):
    c = int(lam / mu) + 1
    while mmc(lam, mu, c)["Wq"] >= max_wq: c += 1
    return c


def mm1k(lam, mu, K):
    r = lam / mu
    w = [r**n for n in range(K + 1)]; pi = [x / sum(w) for x in w]
    thr = lam * (1 - pi[K]); L = sum(n * p for n, p in enumerate(pi))
    return dict(pi=pi, p_loss=pi[K], throughput=thr, L=L, W=L / thr, utilisation=1 - pi[0], Wq=L / thr - 1 / mu)


def min_k(lam, mu, max_loss):
    K = 1
    while mm1k(lam, mu, K)["p_loss"] >= max_loss: K += 1
    return K


def erlang_b(a, c):
    b = 1.0
    for k in range(1, c + 1): b = a * b / (k + a * b)
    return b


def operational(arrivals, completions, busy, area, T, servers=1):
    """Utilisation law U = X S and Little's law N = X R from measured totals."""
    X, S, U, N = completions / T, busy / completions, busy / (T * servers), area / T
    return dict(X=X, S=S, U=U, U_law=X * S / servers, N=N, R=area / completions, N_law=X * (area / completions), balance=completions / arrivals)
