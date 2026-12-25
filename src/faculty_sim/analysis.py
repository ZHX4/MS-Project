"""Output analysis: confidence intervals, replications needed, Welch warm-up, goodness of fit."""
import numpy as np
from scipy import stats


def ci(x, level=0.95):
    """Student confidence interval of the mean of independent replications: (mean, half width)."""
    x = np.asarray(x, float); n = len(x)
    return float(x.mean()), float(stats.t.ppf((1 + level) / 2, n - 1) * x.std(ddof=1) / np.sqrt(n))


def replications_needed(x, rel=0.05, level=0.95):
    """Smallest n whose half width is below rel * mean, given the pilot variance."""
    x = np.asarray(x, float); target, n = rel * abs(x.mean()), 2
    while stats.t.ppf((1 + level) / 2, n - 1) * x.std(ddof=1) / np.sqrt(n) > target: n += 1
    return n


def welch(Y, w):
    """Welch's moving average of the mean over replications. Y: replications x customers."""
    m = Y.mean(0); n = len(m)
    return np.array([m[max(0, i - min(i, w)): i + min(i, w) + 1].mean() for i in range(n - w)])


def warmup_index(curve, tail=0.5, tol=0.05):
    """First index at which the smoothed curve, rising from an empty system, comes within tol of its long-run level."""
    level = curve[int(len(curve) * (1 - tail)):].mean()
    return int(np.argmax(np.abs(curve - level) <= tol * abs(level)))


def fit_tests(x, law, bins=10):
    """Chi-square (equiprobable classes) and Kolmogorov-Smirnov tests after estimating the parameters.

    Estimating parameters makes the tabulated K-S p-value too large, so it is computed by simulation (Lilliefors).
    """
    x = np.asarray(x, float); n = len(x)
    d = {"exponential": stats.expon, "normal": stats.norm, "uniform": stats.uniform}[law]
    est = {"exponential": lambda y: (0, y.mean()), "normal": lambda y: (y.mean(), y.std(ddof=1)), "uniform": lambda y: (y.min(), np.ptp(y))}[law]
    par = est(x); npar = {"exponential": 1, "normal": 2, "uniform": 2}[law]
    obs = np.histogram(d.cdf(x, *par), bins=bins, range=(0, 1))[0]
    c = float(((obs - n / bins) ** 2 / (n / bins)).sum()); df = bins - 1 - npar
    D = stats.kstest(x, d.cdf, args=par).statistic; r = np.random.default_rng(0)
    sim = [stats.kstest(y, d.cdf, args=est(y)).statistic for y in (d.rvs(*par, size=n, random_state=r) for _ in range(500))]
    return dict(law=law, params=[float(v) for v in par], chi2=c, df=df, p_chi2=float(stats.chi2.sf(c, df)), ks=float(D), p_ks=float((np.sum(np.array(sim) >= D) + 1) / 501))
