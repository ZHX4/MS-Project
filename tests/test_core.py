import math
import numpy as np, pytest
from faculty_sim import co2, markov, petri, queues, rng, variates
from faculty_sim.config import PARAMS

# ---- random numbers
def test_lcg_reproduces_the_published_minstd_check_value():
    # Park & Miller (1988): starting from 1, the 10 000th value is 1043618065
    g = rng.LCG(1); g.random(10_000)
    assert g.state == 1043618065

def test_lcg_period_on_a_small_modulus():
    assert rng.period(a=3, m=31, seed=1) == 30      # 3 is a primitive root of 31: full period
    assert rng.period(a=2, m=31, seed=1) == 5       # 2 is not

def test_streams_do_not_overlap_and_are_reproducible():
    a, b = rng.stream(7, 0), rng.stream(7, 1)
    assert not set(a.random(1000)) & set(b.random(1000))
    assert (rng.stream(7, 3).random(5) == rng.stream(7, 3).random(5)).all()

def test_scalar_and_vector_draws_give_the_same_sequence():
    a, b = rng.LCG(5), rng.LCG(5); x = [a.random() for _ in range(5000)] + list(a.random(3)) + [a.random()]
    assert x == list(b.random(5004)) and a.state == b.state

def test_uniformity_tests_accept_the_lcg_and_reject_a_bad_sequence():
    u = rng.LCG(12345).random(20_000)
    for t in (rng.chi2_uniform, rng.ks_uniform, rng.runs_up_down): assert t(u)["p"] > 0.01
    assert rng.chi2_uniform(u ** 1.1)["p"] < 1e-3
    assert rng.runs_up_down(np.sort(u))["p"] < 1e-3

# ---- variates
def test_variates_have_the_right_moments():
    g = rng.LCG(2024); n = 100_000
    e = variates.exponential(g, 1.2, n); z = variates.normal(g, 5, 1.5, n); d = variates.discrete(g, [0.2, 0.5, 0.3], n)
    assert e.mean() == pytest.approx(1.2, abs=0.02) and e.std() == pytest.approx(1.2, abs=0.03)
    assert z.mean() == pytest.approx(5, abs=0.02) and z.std() == pytest.approx(1.5, abs=0.02)
    assert np.bincount(d) / n == pytest.approx([0.2, 0.5, 0.3], abs=0.01)

# ---- Markov chain
def test_markov_chain_of_the_brief():
    P = markov.brief_matrix(); pi = markov.stationary(P)
    assert pi @ P == pytest.approx(pi) and pi.sum() == pytest.approx(1)
    assert markov.is_irreducible(P) and markov.chain_period(P) == 1
    assert markov.transient(P, [0, 0, 0, 0, 1], 1)[1] == pytest.approx(P[4])
    assert not markov.is_irreducible(np.eye(2)) and markov.chain_period(np.array([[0, 1], [1, 0.]])) == 2

# ---- queues
def test_mmc_cafeteria_by_hand():
    # a = 2.4: 1 + 2.4 + 2.88 + (2.304)/(1-0.8) = 17.8, so pi0 = 1/17.8 and C = 11.52/17.8
    q = queues.mmc(2.0, 1 / 1.2, 3)
    assert q["rho"] == pytest.approx(0.8) and q["p0"] == pytest.approx(1 / 17.8)
    assert q["p_wait"] == pytest.approx(11.52 / 17.8) and q["Lq"] == pytest.approx(4 * 11.52 / 17.8)
    assert q["W"] == pytest.approx(q["Wq"] + 1.2)
    with pytest.raises(ValueError): queues.mmc(2.0, 1 / 1.2, 2)

def test_mm1k_printer_by_hand():
    q = queues.mm1k(0.4, 0.5, 10)
    assert q["p_loss"] == pytest.approx(0.2 * 0.8 ** 10 / (1 - 0.8 ** 11)) and sum(q["pi"]) == pytest.approx(1)
    k = queues.min_k(0.4, 0.5, 0.01)
    assert queues.mm1k(0.4, 0.5, k)["p_loss"] < 0.01 <= queues.mm1k(0.4, 0.5, k - 1)["p_loss"]

def test_erlang_b_small_case():
    assert queues.erlang_b(2.0, 2) == pytest.approx(2 / 5)          # (4/2)/(1+2+2)
    assert queues.erlang_b(22.5, 90) < 1e-6

# ---- CO2
def test_co2_solvers_against_the_exact_solution():
    exact = co2.exact(40, 1000, 1.5)
    assert co2.solve("rk4", 40, 1000, dt=1 / 60)[1][-1] == pytest.approx(exact, abs=1e-4)
    err = [max(abs(co2.solve("euler", 40, 1000, dt=d)[1] - co2.exact(40, 1000, co2.solve("euler", 40, 1000, dt=d)[0]))) for d in (0.02, 0.01)]
    assert err[0] / err[1] == pytest.approx(2, abs=0.2)             # Euler is first order

def test_smallest_ventilation_keeps_the_limit():
    q = co2.min_ventilation(40)
    assert co2.exact(40, q, 1.5) == pytest.approx(1000, abs=0.01) and co2.exact(40, q - 5, 1.5) > 1000

# ---- Petri net
def test_lab_net_structure():
    net = petri.lab_net(2); g = petri.reachability(net)
    assert not g["deadlocks"] and g["bounded"] and petri.is_live(net, g)
    inv = petri.p_invariants(net)
    assert len(inv) == 3 and all((v @ net.C == 0).all() for v in inv)
    names = {frozenset((net.places[i], int(x)) for i, x in enumerate(v) if x) for v in inv}
    assert frozenset({("Idle", 1), ("InUse", 1), ("Session", 2)}) in names

def test_no_free_access_during_a_session():
    net = petri.lab_net(3); i = {p: k for k, p in enumerate(net.places)}
    assert all(m[i["InUse"]] == 0 for m in petri.reachability(net)["markings"] if m[i["Session"]])

def test_spn_steady_state_is_a_distribution():
    r = petri.spn_steady_state(petri.lab_net(5), petri.default_rates())
    assert sum(r["pi"]) == pytest.approx(1) and 0 < r["session_fraction"] < 1


def test_worked_examples_of_the_course():
    # chapter 3: web server sizing (K = 8), trucks (2.4 h, Lq 0.225), two slow servers (P(wait) 0.711), three lines and 2 erlangs (4/19)
    assert queues.min_k(30, 50, 0.01) == 8 and queues.mm1k(30, 50, 7)["p_loss"] == pytest.approx(.0114, abs=1e-4)
    t = queues.mmc(6 / 24, 2 / 3, 1); assert t["W"] == pytest.approx(2.4) and t["Lq"] == pytest.approx(.225)
    m = queues.mmc(8, 5, 2); assert m["p_wait"] == pytest.approx(6.4 / 9) and m["W"] == pytest.approx(.556, abs=1e-3)
    assert queues.erlang_b(2, 3) == pytest.approx(4 / 19)
    # chapter 2: three-state chain, pi = (2, 3, 2) / 7 and pi(2) = (5, 5, 2) / 12
    P = np.array([[1/2, 1/2, 0], [1/3, 1/3, 1/3], [0, 1/2, 1/2]])
    assert markov.stationary(P) == pytest.approx(np.array([2, 3, 2]) / 7) and markov.transient(P, [1, 0, 0], 2)[2] == pytest.approx(np.array([5, 5, 2]) / 12)
