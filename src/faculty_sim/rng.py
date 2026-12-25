"""Our own uniform generator (MINSTD linear congruential generator) and its statistical tests."""
import numpy as np
from scipy import stats

A, M = 16807, 2**31 - 1
_BLOCK = 4096
_POW = np.empty(_BLOCK, dtype=np.uint64)            # A^1 .. A^BLOCK mod M
_x = 1
for _i in range(_BLOCK):
    _x = _x * A % M
    _POW[_i] = _x


class LCG:
    """X(i+1) = 16807 X(i) mod (2^31 - 1), U = X / M.

    random(n) computes blocks at once with X(i+j) = A^j X(i) mod M; every product is below 2^62, so
    64-bit integers are exact.
    """

    def __init__(self, seed=1):
        self._x = int(seed) % M or 1                 # state at the start of the current block
        self._u, self._ints, self._pos = (), None, 0

    @property
    def state(self): return int(self._ints[self._pos - 1]) if self._pos else self._x

    def random(self, n=None):
        if n is None:                                # one number at a time, served from a precomputed block
            if self._pos == len(self._u):
                self._x = self.state
                self._ints = (_POW * np.uint64(self._x)) % np.uint64(M)
                self._u, self._pos = (self._ints / M).tolist(), 0
            self._pos += 1
            return self._u[self._pos - 1]
        x0, out = self.state, np.empty(n)
        for s in range(0, n, _BLOCK):
            k = min(_BLOCK, n - s)
            x = (_POW[:k] * np.uint64(x0)) % np.uint64(M)
            out[s:s + k] = x / M; x0 = int(x[-1])
        self._x, self._u, self._pos = x0, (), 0
        return out


def stream(seed, k, spacing=2_000_000):
    """k-th independent stream: jump k*spacing steps ahead, so streams cannot overlap (about 1 000 exist)."""
    return LCG((int(seed) % M or 1) * pow(A, k * spacing, M) % M)


def period(a, m, seed=1):
    x, n = a * seed % m, 1
    while x != seed: x, n = a * x % m, n + 1
    return n


def chi2_uniform(u, k=100):
    obs = np.histogram(u, bins=k, range=(0, 1))[0]
    r = stats.chisquare(obs)
    return {"stat": float(r.statistic), "df": k - 1, "p": float(r.pvalue)}


def ks_uniform(u):
    r = stats.kstest(u, "uniform")
    return {"stat": float(r.statistic), "p": float(r.pvalue)}


def runs_up_down(u):
    """Runs up and down: under independence E = (2n-1)/3 and Var = (16n-29)/90."""
    s = np.diff(u) > 0
    runs, n = 1 + int((s[1:] != s[:-1]).sum()), len(u)
    z = (runs - (2 * n - 1) / 3) / np.sqrt((16 * n - 29) / 90)
    return {"stat": float(z), "runs": runs, "p": float(2 * stats.norm.sf(abs(z)))}
