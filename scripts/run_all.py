"""Run every experiment and write results/*.json.  All seeds are fixed.  Usage: run_all.py [--reps 30]"""
import argparse, json, time
from multiprocessing import Pool
from pathlib import Path
import numpy as np
from faculty_sim import analysis as A, co2, markov, model as M, petri, queues, rng, timetable as T, variates as V
from faculty_sim.config import PARAMS, ROOT

OUT = ROOT / "results"; SEED = 20262027
WARMUP = 1000                              # customers dropped, chosen from results/welch.json
DAYS = T.DAYS


def queues_of(r): return {q: M.queue_series(r[f"{q}_log"])[::5].tolist() for q in ("caf", "print", "kiosk") if f"{q}_log" in r}
def per5(x): return np.add.reduceat(x, np.arange(0, len(x), 5)).tolist()          # events per 5 minutes


def day_job(a):
    day, k, over, member = a
    r = M.simulate_day(day, SEED, k, member=member, over=over)
    return dict(kpi=r["kpi"], queue=queues_of(r), present=r["present"][::5].tolist(), teachers=float(r["teachers"].max()), door=per5(r["door"]), moves=per5(r["moves"]), lunch=r["lunch"][::5].tolist(),
                agronomy=r["agronomy"][::5].tolist(), links={n: float(np.convolve(x, np.ones(10)).max()) for n, x in r["links"].items()}, occ={p: v[::5].tolist() for p, v in r["occupancy"].items()}, slotmax={p: [float(v[M.minute(s[0] + 60)]) for s in M.SLOTS.values()] for p, v in (r["occupancy"] | {"agronomy": r["agronomy"]}).items()})


def brief_changes():
    """Changes tested in the brief's faculty: scenarios, then every input of the cafeteria and of the labs by 20%."""
    v = lambda n, f: dict(vary={n: f})
    out = {"Base": {}, "+20% students": dict(scale=1.2), "One lab closed": dict(labs=2), "One more cafeteria counter": dict(counters=4)}
    for name, key in (("Customers of the cafeteria", "caf_rate"), ("Service time at the cafeteria", "caf_service"), ("Free-access arrivals", "lab_rate"), ("Length of free access", "lab_session"), ("Time spent in the faculty", "stay")):
        for f in (0.8, 1.2): out[f"{name}|{f}"] = v(key, f)
    return out


def brief_change_job(a): name, k = a; return M.simulate_brief(SEED, k, **brief_changes()[name])["kpi"]


def brief_study(pool, n=200):
    names = list(brief_changes()); res = pool.map(brief_change_job, [(m, k) for m in names for k in range(n)], chunksize=20)
    return {m: {q: A.ci([r[q] for r in res[i * n:(i + 1) * n]]) for q in ("caf_wait", "lab_full", "lab_busy", "lab_loss")} for i, m in enumerate(names)}


def brief_job(k): r = M.simulate_brief(SEED, k); return dict(kpi=r["kpi"], queue=queues_of(r), entered=r["entered"], present=r["present"][::5].tolist(), occ={p: v[::5].tolist() for p, v in r["occupancy"].items()})


def queue_job(a):
    name, k = a
    if name == "mm3":                       # long run; warm-up dropped (see Welch)
        T = 5000; r = M.poisson_service(SEED + 1, k, 2.0, 1.2, 3, T); w = np.array(r["waits"][WARMUP:]); t0 = r["log"][WARMUP][0]
        during = lambda i, j: sum(max(min(x[j], T) - max(x[i], t0), 0) for x in r["log"]) / (T - t0)      # mean number of customers in that phase after the warm-up
        return dict(Wq=w.mean(), p_wait=(w > 1e-9).mean(), rho=during(1, 2) / 3, Lq=during(0, 1))
    if name == "mm1k":
        r = M.poisson_service(SEED + 2, k, 0.4, 2.0, 1, 10000, 10); return dict(loss=r["rejected"] / r["arrivals"], Wq=float(np.mean(r["waits"])), util=r["utilisation"], X=r["served"] / r["T"])
    if name == "erlang": r = M.poisson_service(SEED + 3, k, 0.5, 45.0, 30, 20000, 30); return dict(loss=r["rejected"] / r["arrivals"])
    r = M.poisson_service(SEED + 4, k, 2.0, 1.2, 3, 2000); return r["waits"][:3800]      # Welch


def summary(rs): return {q: A.ci([r["kpi"][q] for r in rs]) for q in rs[0]["kpi"]}
def paired(a, b): return {q: A.ci([y["kpi"][q] - x["kpi"][q] for x, y in zip(a, b)]) for q in a[0]["kpi"]}
def save(name, d): (OUT / f"{name}.json").write_text(json.dumps(d, indent=1, default=float) + "\n")


def scenarios():
    half, o = T.best_half(), M.default_options()
    return {"Base": {}, "+20% students": dict(scale=1.2), "30 min shift for half": dict(shift=30, shifted=half), "15 min offset for half": dict(shift=15, shifted=half),
            "Rooms closer together": dict(keep_rooms=True), "Offset and closer rooms": dict(keep_rooms=True, shift=15, shifted=half), "One more kiosk seller": dict(sellers=o["sellers"] + 1)}


EARLY = (0, 5, 10, 15)                     # classes end up to this many minutes before time
SHARES, SELLERS = (.05, .10, .15, .20, .25), (1, 2, 3, 4)


def rooms_job(m):
    a, b = T.sessions(m), T.keep_rooms(m)
    return [T.close_labs(n, m) for n in range(1, 7)], T.room_changes(T.build_groups(sess=a)), T.room_changes(T.build_groups(sess=b)), int((a.rooms != b.rooms).sum()), *([g(T.build_groups(sess=x)) for x in (a, b)] for g in (T.building_changes, T.metres))


def rooms_study(R):
    """Results that need the timetable only: closed computer labs, and room changes before and after the reallocation of classrooms."""
    return dict(labs={str(n): np.mean([r[0][n - 1] for r in R], 0).tolist() for n in range(1, 7)}, consecutive=float(np.mean([r[1][0] for r in R])), changes=float(np.mean([r[1][1] for r in R])),
                changes_kept=float(np.mean([r[2][1] for r in R])), moved=float(np.mean([r[3] for r in R])),
                buildings=float(np.mean([r[4][0][1] for r in R])), buildings_after=float(np.mean([r[4][1][1] for r in R])), metres=float(np.mean([r[5][0] for r in R])), metres_after=float(np.mean([r[5][1] for r in R])))


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--reps", type=int, default=30); n = ap.parse_args().reps
    OUT.mkdir(exist_ok=True); t0 = time.time(); say = lambda m: print(f"[{time.time() - t0:5.0f} s] {m}", flush=True)
    base_o = M.default_options()
    sens = {"Students": ("scale", 1.0), "Attendance": ("attendance", None), "Eating out": ("lunch", base_o["lunch"]), "Time outside": ("trip", base_o["trip"]), "Going home in long gaps": ("leave_gap", base_o["leave_gap"]),
            "Spread of arrivals": ("lead", base_o["lead"]), "Delay before leaving": ("lag", base_o["lag"]), "Kiosk customers": ("kiosk", base_o["kiosk"]), "Prayer in the faculty": ("prayer", base_o["prayer"]), "Walking speed": ("speed", base_o["speed"]), "Distance to agronomy": ("agronomy", base_o["agronomy"])}
    def vary(key, v, f):
        if key == "attendance": return {key: {t: min(x * f, 1.0) for t, x in base_o["attendance"].items()}}
        return {key: (v[0], v[1] * f) if key == "lead" else (v[0] * f, v[1]) if key in ("trip", "speed") else v * f}
    jobs = {("base", d): [(d, k, {}, None) for k in range(n)] for d in DAYS}
    for name, o in scenarios().items():
        if name != "Base":
            for d in DAYS: jobs["scenario", name, d] = [(d, k, o, None) for k in range(20)]
    for name, (key, v) in sens.items():
        for f in (0.8, 1.2): jobs["sens", name, f] = [("Sun", k, vary(key, v, f), None) for k in range(8)]
    for p in SHARES:
        for c in SELLERS: jobs["kiosk", p, c] = [("Sun", k, dict(kiosk=p, sellers=c), None) for k in range(8)]
    for e in EARLY:
        for name in ("Base", "15 min offset for half"): jobs["early", e, name] = [("Sun", k, {**scenarios()[name], "early": e}, None) for k in range(8)]
    jobs["member"] = [("Sun", 0, {}, m) for m in range(20)]; jobs["seed"] = [("Sun", k, {}, 0) for k in range(20)]
    flat = [(key, j) for key, js in jobs.items() for j in js]
    with Pool() as pool:
        res = pool.map(day_job, [j for _, j in flat], chunksize=4); R = {}
        for (key, _), r in zip(flat, res): R.setdefault(key, []).append(r)
        say(f"{len(flat)} simulated days")
        brief = pool.map(brief_job, range(30)); q = {m: pool.map(queue_job, [(m, k) for k in range(30)]) for m in ("mm3", "mm1k", "erlang")}
        W = pool.map(queue_job, [("welch", k) for k in range(200)]); study = pool.map(rooms_job, range(30)); save("brief_study", brief_study(pool)); say("brief model, queues and rooms")
    base = {d: R["base", d] for d in DAYS}
    save("base", {d: dict(kpi=summary(b), n_needed={k: A.replications_needed([r["kpi"][k] for r in b]) for k in ("peak_present", "door10", "moves10", "link10", "kiosk_wait")}, teachers=A.ci([r["teachers"] for r in b]),
                          present=np.mean([r["present"] for r in b], 0).tolist(), present_hw=[A.ci(c)[1] for c in np.array([r["present"] for r in b]).T],
                          occ={p: np.mean([r["occ"][p] for r in b], 0).tolist() for p in b[0]["occ"]}, queue={"kiosk": np.mean([r["queue"]["kiosk"] for r in b], 0).tolist()}, **{p: np.mean([r[p] for r in b], 0).tolist() for p in ("door", "moves", "lunch", "agronomy")}, links={n: float(np.mean([r["links"].get(n, 0) for r in b])) for n in b[0]["links"]}, slots={p: np.mean([r["slotmax"][p] for r in b], 0).tolist() for p in b[0]["slotmax"]}) for d, b in base.items()})
    sc = {}
    for d in DAYS:
        b = base[d][:20]; sc[d] = {"Base": dict(kpi=summary(b), diff=None)}
        for name in scenarios():
            if name != "Base": sc[d][name] = dict(kpi=summary(R["scenario", name, d]), diff=paired(b, R["scenario", name, d]))
    half, codes = T.best_half(), list(T.formations().index)
    save("scenarios", dict(days=sc, half=half, half_students=int(T.formations().loc[list(half)].headcount.sum()), clashes=T.shift_clashes(set(half))[0],
                           clashes_alternate=T.shift_clashes(set(codes[::2]))[0], room_slots=T.shift_clashes(set(half))[1], rooms=rooms_study(study)))
    save("sensitivity", {name: {str(f): {q: v[0] for q, v in summary(R["sens", name, f]).items()} for f in (0.8, 1.2)} for name in sens} | {"base": {q: v[0] for q, v in summary(base["Sun"][:8]).items()}})
    save("early", {str(e): {name: summary(R["early", e, name]) for name in ("Base", "15 min offset for half")} for e in EARLY})
    save("kiosk", {str(p): {str(c): summary(R["kiosk", p, c]) for c in SELLERS} for p in SHARES})
    ks = list(base["Sun"][0]["kpi"])
    save("reconstruction", dict(sd_member={k: float(np.std([r["kpi"][k] for r in R["member"]], ddof=1)) for k in ks}, sd_seed={k: float(np.std([r["kpi"][k] for r in R["seed"]], ddof=1)) for k in ks},
                                mean={k: float(np.mean([r["kpi"][k] for r in R["seed"]])) for k in ks},
                                leave_one_out=[{k: v for k, v in T.leave_one_out(c, np.random.default_rng(5)).items() if not isinstance(v, np.ndarray)} for c in ("L1-SM", "L2-PHY", "L2-MAT", "L2-CHI", "L3-MAT", "L3-CHI", "ING1", "ING2")]))
    say("faculty model")
    save("brief", dict(kpi=summary(brief), entered=A.ci([b["entered"] for b in brief]), present=np.mean([b["present"] for b in brief], 0).tolist(), occ={p: np.mean([b["occ"][p] for b in brief], 0).tolist() for p in brief[0]["occ"]}, queue={p: np.mean([b["queue"][p] for b in brief], 0).tolist() for p in ("caf", "print")}))

    # validation against theory
    c, k1 = queues.mmc(2.0, 1 / 1.2, 3), queues.mm1k(0.4, 0.5, 10)
    th = {"mm3": {"Wq": c["Wq"], "p_wait": c["p_wait"], "rho": c["rho"], "Lq": c["Lq"]}, "mm1k": {"loss": k1["p_loss"], "Wq": k1["Wq"], "util": k1["utilisation"], "X": k1["throughput"]}, "erlang": {"loss": queues.erlang_b(22.5, 30)}}
    val = {}
    for m in th:
        for x, t in th[m].items():
            mean, hw = A.ci([r[x] for r in q[m]]); val[f"{m}.{x}"] = dict(theory=t, mean=mean, hw=hw, inside=abs(mean - t) <= hw)
    save("validation", val)
    L = min(map(len, W)); Y = np.array([w[:L] for w in W]); curve = A.welch(Y, 200)
    save("welch", dict(raw=Y.mean(0).tolist(), smooth=curve.tolist(), warmup=A.warmup_index(curve, tol=0.05), theory=c["Wq"], reps=200))

    # analytical results
    P = markov.brief_matrix(); pi = markov.stationary(P); net = petri.lab_net(2); g = petri.reachability(net); spn = petri.spn_steady_state(petri.lab_net(30), petri.default_rates())
    s = T.official(); labs = sum((T.kind(r) == "computer_lab") for x in s.rooms for r in set(x.split("+"))); nl = len({r for x in s.rooms for r in x.split("+") if T.kind(r) == "computer_lab"})
    one = M.poisson_service(SEED + 9, 0, 2.0, 1.2, 3, 120); op = queues.operational(one["arrivals"], one["served"], one["busy"], one["area"], one["T"], 3)
    lam = PARAMS["brief"]["arrivals_per_min"]["value"]
    save("analytical", dict(mmc=c, min_counters=queues.min_servers(2.0, 1 / 1.2, 2.0), mm1k=k1, min_K=queues.min_k(0.4, 0.5, 0.01), erlang={str(n): queues.erlang_b(22.5, n) for n in (30, 60, 90)},
                            transient=markov.transient(P, [0, 0, 0, 0, 1], 8).tolist(), stationary=pi.tolist(), library_900=900 * pi[2], irreducible=markov.is_irreducible(P), period=markov.chain_period(P),
                            petri=dict(places=net.places, transitions=net.transitions, Pre=net.Pre.tolist(), Post=net.Post.tolist(), C=net.C.tolist(), markings=g["markings"], edges=g["edges"], invariants=[v.tolist() for v in petri.p_invariants(net)],
                                       live=petri.is_live(net, g), bounded=g["bounded"], deadlocks=len(g["deadlocks"])), spn={k: spn[k] for k in ("states", "session_fraction", "mean_in_use")}, spn_rates=petri.default_rates(),
                            lab_booked_share=labs / nl / 30, n_labs=nl, operational=op, arrivals_0730_0930=sum(max(0, min(b, 570) - a) * r for a, b, r in lam if a < 570), arrivals_day=sum((b - a) * r for a, b, r in lam)))

    # random numbers and goodness of fit on synthetic, timetable-derived observations
    n_u = 100_000; own, ref = rng.LCG(SEED).random(n_u), np.random.default_rng(SEED).random(n_u)
    # second level: the share of p-values below 5 % over 200 disjoint streams should itself be about 5 %
    second = {}
    for label, make in (("LCG", lambda k: rng.stream(SEED, k)), ("NumPy PCG64", lambda k: np.random.default_rng([SEED, k]))):
        ps = {t.__name__: [t(make(k).random(10_000))["p"] for k in range(200)] for t in (rng.chi2_uniform, rng.ks_uniform, rng.runs_up_down)}
        second[label] = {t: dict(rejected=float(np.mean(np.array(v) < .05)), p_uniform=rng.ks_uniform(np.array(v))["p"]) for t, v in ps.items()}
    day = M.simulate_brief(SEED + 50, 0)
    obs = V.exponential(rng.stream(SEED + 60, 0), 1 / 3.0, 200); serv = np.array([e - b for _, b, e in day["caf_log"]][:200])
    save("inputs", dict(rng={"LCG": {t.__name__: t(own) for t in (rng.chi2_uniform, rng.ks_uniform, rng.runs_up_down)}, "NumPy PCG64": {t.__name__: t(ref) for t in (rng.chi2_uniform, rng.ks_uniform, rng.runs_up_down)}}, second_level=second, small_period=rng.period(3, 31),
                        fits={"Interarrival, 08:00-09:30 (min)": dict(n=200, mean=obs.mean(), var=obs.var(ddof=1), tests=[A.fit_tests(obs, l) for l in ("exponential", "normal", "uniform")]),
                              "Cafeteria service (min)": dict(n=len(serv), mean=serv.mean(), var=serv.var(ddof=1), tests=[A.fit_tests(serv, l) for l in ("exponential", "normal", "uniform")])}, obs=obs.tolist(), serv=serv.tolist()))

    # air quality
    p = PARAMS["co2"]; vol, seats = PARAMS["faculty"]["volume_m3"], PARAMS["faculty"]["seats"]
    load = T.room_load(T.build_groups(0)); rows = []
    for (r, d, sl), n_ in load.items():
        k = T.kind(r)
        if k == "unknown": continue
        rows.append(dict(room=r, kind=k, day=d, slot=sl, people=n_, over_seats=n_ > seats[k], closed=float(co2.exact(n_, p["q_closed"], 1.5, V=vol[k])), open=float(co2.exact(n_, p["q_open"], 1.5, V=vol[k])), q_min=co2.min_ventilation(n_, V=vol[k])))
    ts = {q: {m: [v.tolist() for v in co2.solve(m, 40, q, dt=0.05)] for m in ("euler", "rk4")} for q in (100, 500, 1000, 1500)}
    err = {m: [float(np.abs(co2.solve(m, 40, 1500, dt=h)[1] - co2.exact(40, 1500, co2.solve(m, 40, 1500, dt=h)[0])).max()) for h in (0.1, 0.05, 0.025, 0.0125)] for m in ("euler", "rk4")}
    save("co2", dict(rooms=rows, curves=ts, errors=err, steps_h=[0.1, 0.05, 0.025, 0.0125], q_min_40=co2.min_ventilation(40), end={str(q): float(co2.exact(40, q, 1.5)) for q in (100, 500, 1000, 1500)}))
    say("done")


if __name__ == "__main__":
    main()
