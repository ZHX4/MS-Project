import numpy as np, pytest
from faculty_sim import analysis as A

def test_ci_by_hand():
    m, h = A.ci([1, 2, 3, 4, 5]); assert m == 3 and h == pytest.approx(2.776 * np.sqrt(2.5 / 5), abs=1e-3)

def test_ci_covers_the_true_mean_about_95_percent_of_the_time():
    r = np.random.default_rng(0); hit = [abs(m) < h for m, h in (A.ci(r.normal(size=20)) for _ in range(2000))]
    assert np.mean(hit) == pytest.approx(0.95, abs=0.02)

def test_fit_accepts_the_right_law_and_rejects_the_wrong_one():
    x = np.random.default_rng(1).exponential(1.2, 300)
    a, b = A.fit_tests(x, "exponential"), A.fit_tests(x, "normal")
    assert min(a["p_ks"], a["p_chi2"]) > 0.05 > max(b["p_ks"], b["p_chi2"])

def test_warmup_of_a_known_transient():
    i = np.arange(1000); assert A.warmup_index(1 - np.exp(-i / 50)) == pytest.approx(50 * np.log(20), abs=3)
