"""Draw every figure of the report from results/*.json (no simulation here)."""
import json
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt, numpy as np
from matplotlib.colors import LinearSegmentedColormap
from scipy import stats
from faculty_sim import co2, petri, rng, timetable as T, variates as V
from faculty_sim.config import PARAMS, ROOT

OUT = ROOT / "report/figures"; OUT.mkdir(parents=True, exist_ok=True)
R = lambda n: json.loads((ROOT / f"results/{n}.json").read_text())
BLUE, ORANGE, AQUA, YELLOW, PINK, GREEN, VIOLET, RED = "#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"
INK, MUTED, GRID = "#191919", "#666666", "#e4e4e4"
SEQ = LinearSegmentedColormap.from_list("b", ["#eef5fe", "#9dc8f7", "#338ced", "#1757ac", "#0e3d7e"])
plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 8, "axes.edgecolor": "#b5b5b5", "axes.labelcolor": MUTED, "text.color": INK, "xtick.color": MUTED, "ytick.color": MUTED, "axes.grid": True, "grid.color": GRID,
                     "grid.linewidth": .6, "axes.axisbelow": True, "axes.spines.top": False, "axes.spines.right": False, "legend.frameon": False, "axes.titlesize": 8.5, "axes.titleweight": "bold", "axes.titlelocation": "left", "lines.linewidth": 1.8, "svg.fonttype": "none", "pdf.fonttype": 42})
DAYS, FULL = T.DAYS, dict(Sun="Sunday", Mon="Monday", Tue="Tuesday", Wed="Wednesday", Thu="Thursday")
t5 = np.arange(450, 1081, 5) / 60
KIND = dict(amphi="Amphitheatres", classroom="Classrooms", computer_lab="Computer labs", science_lab="Science labs")


SLIDES = False                       # second pass: larger text and taller shape for the presentation
_subplots = plt.subplots


def subplots(*a, figsize, **k): return _subplots(*a, figsize=(figsize[0] * .82, figsize[1] * 1.12) if SLIDES else figsize, **k)
plt.subplots = subplots


def save(f, name):
    if SLIDES: f.savefig(OUT / f"slide_{name}.pdf", bbox_inches="tight", metadata={"CreationDate": None})
    else: f.savefig(OUT / f"{name}.pdf", bbox_inches="tight", metadata={"CreationDate": None}); f.savefig(OUT / f"{name}.png", dpi=200, bbox_inches="tight")
    plt.close(f)
def hours(ax, step=2): h = range(8, 19, step); ax.set_xticks(list(h), [f"{x}:00" for x in h]); ax.set_xlim(7.5, 18)


def lam():
    f, ax = plt.subplots(figsize=(5.2, 2.2)); p = PARAMS["brief"]["arrivals_per_min"]["value"]
    x = [a / 60 for a, _, _ in p] + [18]; ax.stairs([r for *_, r in p], x, color=BLUE, lw=2, fill=True, alpha=.18); ax.stairs([r for *_, r in p], x, color=BLUE, lw=2)
    for a, b, r in p: ax.text((a + b) / 120, r + .4, str(r), ha="center")
    ax.set(ylabel="Arrivals per minute", ylim=(0, 17), yticks=range(0, 16, 5)); hours(ax); save(f, "lambda")


def presence():
    b, br = R("base"), R("brief"); f, axs = plt.subplots(1, 6, figsize=(7.4, 2), sharey=True)
    for ax, d in zip(axs, DAYS):
        m, h = np.array(b[d]["present"]), np.array(b[d]["present_hw"]); ax.fill_between(t5, 0, m, color=BLUE, alpha=.14, lw=0); ax.plot(t5, m, color=BLUE)
        i = m.argmax(); ax.plot(t5[i], m[i], "o", ms=4, color=BLUE); ax.text(12.6, 6350, f"max {m[i]:,.0f}", ha="center", fontsize=7); ax.set_title(FULL[d]); hours(ax, 4)
    ax = axs[5]; m = np.array(br["present"]); ax.fill_between(t5, 0, m, color=ORANGE, alpha=.14, lw=0); ax.plot(t5, m, color=ORANGE); ax.text(12.6, 1500, f"max {m.max():,.0f}", ha="center", fontsize=7); ax.set_title("1200 students"); hours(ax, 4)
    axs[0].set(ylabel="Students present", ylim=(0, 7000)); f.tight_layout(w_pad=.4); save(f, "presence")


def where():
    b = R("base")["Sun"]["occ"]; f, ax = plt.subplots(figsize=(6.4, 2.8))
    parts = [("amphi", "Amphitheatres", BLUE), ("classroom", "Classrooms", ORANGE), ("computer_lab", "Computer labs", AQUA), ("science_lab", "Science labs", YELLOW), ("garden", "Garden", GREEN), ("kiosk", "Kiosk", VIOLET), ("prayer", "Prayer rooms", PINK), ("library", "Small library", RED), ("corridor", "Corridors", "#c9c9c9")]
    ax.stackplot(t5, [b[k] for k, *_ in parts], colors=[c for *_, c in parts], labels=[n for _, n, _ in parts], edgecolor="white", linewidth=.8)
    ax.set(ylabel="Students"); hours(ax, 1); h, l = ax.get_legend_handles_labels(); ax.legend(h[::-1], l[::-1], loc="center left", bbox_to_anchor=(1, .5)); save(f, "where_sunday")


def rooms():
    s = T.sessions(0); s = s.assign(r=s.rooms.str.split("+")).explode("r"); s = s[s.r != "?"]; s["k"] = s.r.map(T.kind)
    M = np.array([[s[(s.k == k) & (s.day == d) & (s.slot == i)].r.nunique() / s[s.k == k].r.nunique() * 100 for d in DAYS for i in range(1, 7)] for k in KIND])
    f, ax = plt.subplots(figsize=(7.2, 1.7)); ax.imshow(M, cmap=SEQ, vmin=0, vmax=100, aspect="auto"); ax.grid(False)
    for (i, j), v in np.ndenumerate(M): ax.text(j, i, f"{v:.0f}", ha="center", va="center", fontsize=6.5, color="white" if v > 55 else INK)
    for j in range(6, 30, 6): ax.axvline(j - .5, color="white", lw=3)
    ax.set_yticks(range(4), [f"{n} ({s[s.k == k].r.nunique()})" for k, n in KIND.items()]); ax.set_xticks(range(30), ["8", "9:30", "11", "12:30", "14", "15:30"] * 5, fontsize=5.6); ax.tick_params(length=0); ax.spines[:].set_visible(False)
    for i, d in enumerate(DAYS): ax.text(6 * i + 2.5, -.75, FULL[d], ha="center", fontweight="bold")
    save(f, "rooms_used"); (ROOT / "results/rooms_used.json").write_text(json.dumps({k: dict(week=float(M[i].mean()), rooms=int(s[s.k == k].r.nunique()), slots=M[i].tolist()) for i, k in enumerate(KIND)}, indent=1) + "\n")


def fits():
    d = R("inputs"); f, axs = plt.subplots(1, 2, figsize=(6.4, 2.1))
    for ax, x, (n, v) in zip(axs, (d["obs"], d["serv"]), d["fits"].items()):
        ax.hist(x, bins=18, density=True, color=BLUE, alpha=.35, edgecolor="white"); g = np.linspace(0, max(x), 200); ax.plot(g, stats.expon.pdf(g, 0, v["mean"]), color=ORANGE, label=f"Exponential, mean {v['mean']:.2f}"); ax.set_title(n); ax.set_ylabel("Density"); ax.legend()
    f.tight_layout(); save(f, "fits")


def chain():
    a = R("analytical"); X = np.array(a["transient"]); f, ax = plt.subplots(figsize=(5.4, 2.3))
    names = PARAMS["markov"]["states"]
    for i, c in enumerate((BLUE, ORANGE, AQUA, YELLOW, PINK)): ax.plot(range(9), X[:, i], "o-", ms=3.5, color=c, label=f"{names[i]} ({a['stationary'][i]:.3f})")
    ax.set(xlabel="Steps of 30 minutes", ylabel="Probability"); ax.legend(title="State (stationary value)", loc="center left", bbox_to_anchor=(1, .5)); save(f, "markov")


def validation():
    v = R("validation"); L = {"mm3.Wq": "Cafeteria, mean wait", "mm3.p_wait": "Cafeteria, P(wait)", "mm3.rho": "Cafeteria, utilisation", "mm3.Lq": "Cafeteria, queue length", "mm1k.loss": "Printer, rejection", "mm1k.Wq": "Printer, mean wait", "mm1k.util": "Printer, utilisation", "mm1k.X": "Printer, throughput", "erlang.loss": "30 PCs, blocking"}
    f, ax = plt.subplots(figsize=(5.4, 2.6))
    for i, (k, n) in enumerate(L.items()): x = v[k]; ax.errorbar(x["mean"] / x["theory"], -i, xerr=x["hw"] / x["theory"], fmt="o", color=BLUE, ms=5, capsize=3)
    ax.axvline(1, color=INK, lw=1); ax.set_yticks([-i for i in range(9)], L.values()); ax.set_xlabel("Simulation / theory, 95% confidence interval"); save(f, "validation")


def welch():
    w = R("welch"); f, ax = plt.subplots(figsize=(5.4, 2.2)); ax.plot(w["raw"], color="#c9c9c9", lw=.7, label="Mean of 200 replications"); ax.plot(w["smooth"], color=BLUE, label="Moving average"); ax.axhline(w["theory"], color=ORANGE, label=f"Theory, {w['theory']:.2f} min"); ax.axvline(w["warmup"], color=INK, lw=1, ls="--")
    ax.text(w["warmup"] + 25, .1, f"warm-up {w['warmup']}", fontsize=7); ax.set(xlabel="Customer number", ylabel="Wait (min)", xlim=(0, len(w["smooth"])), ylim=(0, None)); ax.legend(loc="lower right"); save(f, "welch")


def scen():
    s = R("scenarios")["days"]; names = [n for n in s["Sun"] if n not in ("Base", "One more kiosk seller")][::-1]; f, axs = plt.subplots(1, 3, figsize=(7.4, 2.3), sharey=True)
    for ax, (q, t) in zip(axs, (("moves10", "Walks"), ("link10", "Busiest corridor"), ("door10", "Doors"))):
        for j, d in enumerate(DAYS):
            m, h = np.array([[v / s[d]["Base"]["kpi"][q][0] * 100 for v in s[d][n]["diff"][q]] for n in names]).T; ax.errorbar(m, np.arange(len(names)) + .24 - .12 * j, xerr=h, fmt="o", ms=3.2, capsize=1.5, lw=1, color=(BLUE, ORANGE, AQUA, YELLOW, PINK)[j], label=FULL[d])
        ax.axvline(0, color=INK, lw=.9); ax.set_title(t); ax.set_xlabel("Change from base case (%)")
    axs[0].set_yticks(range(len(names)), names); axs[0].set_ylim(-.6, len(names) - .4); f.legend(*axs[0].get_legend_handles_labels(), loc="lower center", bbox_to_anchor=(.55, -.09), ncol=5, fontsize=7); f.tight_layout(w_pad=.6); save(f, "scenarios")


def flows():
    b = R("base"); f, axs = plt.subplots(1, 2, figsize=(7.2, 2.3), sharey=True)
    for ax, k, t in zip(axs, ("moves", "door"), ("Walks between places", "People through the doors")):
        ax.fill_between(t5, 0, b["Sun"][k], color=BLUE, alpha=.18, lw=0); ax.plot(t5, b["Sun"][k], color=BLUE, lw=1.4, label="Sunday"); ax.plot(t5, b["Thu"][k], color=ORANGE, lw=1.4, label="Thursday"); ax.set_title(t); hours(ax)
    axs[0].set(ylabel="People per 5 minutes", ylim=(0, None)); axs[1].legend(); f.tight_layout(); save(f, "flows")


def breaks():
    b = R("base"); f, axs = plt.subplots(1, 2, figsize=(7.0, 2.2))
    for d, c in zip(DAYS, (BLUE, AQUA, YELLOW, PINK, ORANGE)): axs[0].plot(t5, b[d]["occ"]["garden"], color=c, lw=1.4, label=FULL[d]); axs[1].plot(t5, b[d]["lunch"], color=c, lw=1.4, label=FULL[d])
    for ax, t in zip(axs, ("Resting in the garden", "Out of the faculty for lunch")): ax.set_title(t); ax.set_ylim(0, None); hours(ax)
    axs[0].set_ylabel("Students"); axs[1].legend(fontsize=7); f.tight_layout(); save(f, "breaks")


def labs():
    L = R("scenarios")["rooms"]["labs"]; n = [int(k) for k in L]; a, b = np.array(list(L.values())).T; f, ax = plt.subplots(figsize=(4.6, 2.1))
    ax.bar(n, b, color=BLUE, width=.6, label="Free lab in the same slot"); ax.bar(n, a - b, bottom=b, color=ORANGE, width=.6, label="No lab free", edgecolor="white")
    for x, y, z in zip(n, a, b): ax.text(x, y + 3, f"{(1 - z / y) * 100:.0f}%", ha="center", fontsize=7)
    ax.set(xlabel="Computer labs closed, the busiest first", ylabel="Weekly sessions", ylim=(0, a.max() * 1.12)); ax.grid(axis="x", visible=False); ax.legend(loc="upper left", fontsize=7); save(f, "labs_closed")


def sens():
    s = R("sensitivity"); f, axs = plt.subplots(1, 2, figsize=(6.2, 2.5), sharey=True); order = sorted((n for n in s if n != "base"), key=lambda n: sum(abs(s[n]["0.8"][q] - s[n]["1.2"][q]) for q in ("link10", "door10")))
    for ax, (q, t) in zip(axs, (("link10", "Busiest corridor, 10 min"), ("door10", "Doors, busiest 10 min"))):
        b = s["base"][q]; it = [(n, s[n]["0.8"][q], s[n]["1.2"][q]) for n in order]
        for i, (n, lo, hi) in enumerate(it): ax.barh(i, lo - b, left=b, color=AQUA, height=.55, label="Input −20%" if not i else None); ax.barh(i, hi - b, left=b, color=ORANGE, height=.55, label="Input +20%" if not i else None)
        ax.axvline(b, color=INK, lw=.9); ax.set_yticks(range(len(it)), [n for n, *_ in it]); ax.set_title(t); ax.grid(axis="y", visible=False); ax.margins(x=.08)
    axs[0].legend(loc="lower right", fontsize=7); f.tight_layout(); save(f, "sensitivity")


NAMES = {"hall-bc": "Hall to B and C", "f-hall": "Amphitheatres 4-6 to hall", "bc-a": "B and C to amphitheatres 1-3", "de-f": "D and E to amphitheatres 4-6", "bc upstairs": "Stairs to the computer labs", "bc downstairs": "Stairs to the lower tutorial rooms, B and C",
         "de upstairs": "Stairs to the science labs", "de downstairs": "Stairs to the lower classrooms, D and E", "k-de": "K to D and E", "plaza-hall": "Main entrance"}


def outline(ax):
    d = json.loads((ROOT / "data/faculty_outline.json").read_text(encoding="utf-8"))
    ax.fill(*np.array(d["outline"]).T, facecolor="#dbe7f5", edgecolor="#17325c", lw=1.1); ax.fill(*np.array(d["garden"]).T, facecolor="#cfe6c9", edgecolor="#6a9a63", lw=.8)
    ax.set_xlim(-4, 215); ax.set_ylim(150, -4); ax.set_aspect("equal"); ax.axis("off")


def plan():
    """The building: outline from OpenStreetMap, blocks as the team described them."""
    f, ax = plt.subplots(figsize=(6.4, 4.2)); outline(ax)
    for x, y, t, u in ((108, 20, "A", "Amphitheatres\n1, 2, 3"), (162, 25, "B", "3 floors"), (186, 47, "C", "3 floors"), (24, 80, "D", "3 floors"), (41, 107, "E", "3 floors"), (100, 105, "F", "Amphitheatres\n4, 5, 6"), (157, 97, "G", "Hall"), (69, 19, "J", ""), (38, 38, "K", "")):
        ax.text(x, y, t, ha="center", va="center", fontsize=10, fontweight="bold"); ax.text(x, y + 8.5, u, ha="center", va="center", fontsize=6.2, color=MUTED)
    for x, y, t in ((102, 62, "Garden"), (199, 112, "Administration"), (160, 141, "Main stairs")): ax.text(x, y, t, ha="center", va="center", fontsize=7.5)
    ax.plot([0, 50], [138, 138], color=INK, lw=2); ax.text(25, 134, "50 m", ha="center", fontsize=7); save(f, "plan")


def corridors():
    """Largest number of people in ten minutes on each connection, Sunday, today and with the offset of 15 minutes."""
    from faculty_sim.building import LINKS, NODES
    L = R("base")["Sun"]["links"]; f, axs = plt.subplots(1, 2, figsize=(7.4, 2.9), gridspec_kw=dict(width_ratios=[1.25, 1])); ax = axs[0]; outline(ax)
    for l in LINKS:
        n = f"{l['from']}-{l['to']}"
        if n not in NAMES or n not in L: continue
        x, y = np.array([NODES[l["from"]], *l.get("via", []), NODES[l["to"]]]).T; ax.plot(x, y, color=ORANGE, lw=L[n] / 230, solid_capstyle="butt", solid_joinstyle="round", alpha=.9)
        k = len(x) // 2; ax.text((x[k - 1] + x[k]) / 2, (y[k - 1] + y[k]) / 2, f"{L[n]:,.0f}", fontsize=6.5, ha="center", va="center", bbox=dict(boxstyle="round,pad=.15", fc="white", ec="none", alpha=.9))
    it = sorted((L[n], NAMES[n]) for n in NAMES if n in L); ax = axs[1]; ax.barh(range(len(it)), [v for v, _ in it], color=ORANGE, height=.6); ax.set_yticks(range(len(it)), [n for _, n in it], fontsize=6.3)
    for i, (v, _) in enumerate(it): ax.text(v + 30, i, f"{v:,.0f}", va="center", fontsize=6.5)
    ax.set_xlabel("People in the busiest 10 minutes"); ax.set_xlim(0, max(v for v, _ in it) * 1.17); ax.grid(axis="y", visible=False); f.tight_layout(); save(f, "corridors")


def air():
    d = R("co2"); f, axs = plt.subplots(1, 3, figsize=(7.4, 2.25)); ax = axs[0]
    for q, c in zip((100, 500, 1000, 1500), (RED, ORANGE, AQUA, BLUE)):
        h = np.linspace(0, 1.5, 100); y = co2.exact(40, q, h); ax.plot(h * 60, y, color=c); ax.text(92, y[-1] + {1000: 130, 1500: -130}.get(q, 0), f"{q} m³/h", va="center", fontsize=6.5)
    ax.axhline(1000, color=INK, lw=.9, ls="--"); ax.set(xlabel="Minutes", ylabel="CO₂ (ppm)", xlim=(0, 128)); ax.set_xticks([0, 30, 60, 90]); ax.set_title("40 students, 200 m³")
    ax = axs[1]
    for m, c, n in (("euler", ORANGE, "Euler"), ("rk4", BLUE, "RK4")): ax.loglog(np.array(d["steps_h"]) * 60, d["errors"][m], "o-", ms=4, color=c, label=n)
    ax.set(xlabel="Step (min)", ylabel="Largest error (ppm)"); ax.set_xticks([.75, 1.5, 3, 6], ["0.75", "1.5", "3", "6"]); ax.minorticks_off(); ax.legend(); ax.set_title("Order of the methods")
    ax = axs[2]; Q = np.arange(100, 3001, 100); V = PARAMS["faculty"]["volume_m3"]
    for k, c in (("classroom", BLUE), ("computer_lab", ORANGE), ("science_lab", AQUA)):
        n = np.array([x["q_min"] for x in d["rooms"] if x["kind"] == k]); ax.plot(Q, [(n > q).mean() * 100 for q in Q], color=c, label=KIND[k])
    ax.axvline(1500, color=INK, lw=.9, ls="--"); ax.set(xlabel="Ventilation (m³/h)", ylabel="Sessions above 1000 ppm (%)", ylim=(0, 102)); ax.legend(fontsize=6.5); ax.set_title("Real sessions"); f.tight_layout(w_pad=.8); save(f, "co2")


def recon():
    r = R("reconstruction"); f, axs = plt.subplots(1, 2, figsize=(7.0, 2.2)); ax = axs[0]; L = r["leave_one_out"][::-1]
    ax.barh(range(len(L)), [x["mae_slot"] * 100 for x in L], color=BLUE, height=.35, align="edge", label="Of the hidden programme"); ax.barh([i - .37 for i in range(len(L))], [x["faculty_err"] * 100 for x in L], color=ORANGE, height=.35, align="edge", label="Of the whole faculty")
    ax.set_yticks(range(len(L)), [x["code"] for x in L]); ax.set(xlabel="Mean error on students in class per slot (%)", xlim=(0, 30)); ax.legend(fontsize=6.5, loc="lower center", bbox_to_anchor=(.5, 1), ncol=2); ax.grid(axis="y", visible=False)
    P = np.array([T.slot_presence(T.build_groups(m)) for m in range(30)])[:, 0]; ax = axs[1]; x = np.arange(6); ax.fill_between(x, P.min(0), P.max(0), color=BLUE, alpha=.2, lw=0, label="Range of 30 timetables"); ax.plot(x, P.mean(0), "o-", ms=4, color=BLUE, label="Mean"); ax.set_xticks(x, ["8:00", "9:30", "11:00", "12:30", "14:00", "15:30"]); ax.set(ylabel="In class, Sunday", ylim=(0, None)); ax.legend(loc="lower left", fontsize=7); f.tight_layout(); save(f, "reconstruction")


def queue_lengths():
    br = R("brief"); f, ax = plt.subplots(figsize=(4.6, 2.1))
    for k, c, n in (("caf", BLUE, "Cafeteria, 3 counters"), ("print", ORANGE, "Printer")): ax.plot(t5, br["queue"][k], color=c, label=n)
    ax.set(ylabel="Students waiting", ylim=(0, None)); hours(ax); ax.legend(fontsize=7); save(f, "queues")


def variate_histograms():
    g = rng.LCG(20262027); n = 20_000; f, axs = plt.subplots(1, 3, figsize=(7.2, 1.9))
    x = V.exponential(g, 1.2, n); axs[0].hist(x, bins=50, range=(0, 8), density=True, color=BLUE, alpha=.35); h = np.linspace(0, 8, 200); axs[0].plot(h, stats.expon.pdf(h, 0, 1.2), color=ORANGE); axs[0].set_title("Exponential, mean 1.2")
    x = V.normal(g, 5, 1.5, n); axs[1].hist(x, bins=50, range=(-1, 11), density=True, color=BLUE, alpha=.35); h = np.linspace(-1, 11, 200); axs[1].plot(h, stats.norm.pdf(h, 5, 1.5), color=ORANGE); axs[1].set_title("Normal, Box-Muller (5, 1.5)")
    p = np.array(PARAMS["markov"]["P"][2]); x = np.bincount(V.discrete(g, p, n), minlength=5) / n; axs[2].bar(range(5), x, color=BLUE, alpha=.35, width=.6); axs[2].plot(range(5), p, "o", color=ORANGE, ms=5); axs[2].set_xticks(range(5), ["C", "L", "B", "F", "O"]); axs[2].set_title("Discrete, from the library"); axs[2].grid(axis="x", visible=False)
    axs[0].set_ylabel("Density"); f.tight_layout(); save(f, "variates")


def reach():
    """Reachability graph of the lab net with 2 computers, laid out by phase, computers in use and technician."""
    net = petri.lab_net(2); g = petri.reachability(net); pl = {p: i for i, p in enumerate(net.places)}; f, ax = plt.subplots(figsize=(7.2, 3.3))
    def pos(m):
        if m[pl["Session"]]: return 6.6, 1.5
        return m[pl["InUse"]] * 1.9 + .55 * m[pl["Away"]] , (3 if m[pl["Open"]] else 1.0) - 1.0 * m[pl["Away"]] + (.35 if m[pl["Open"]] else 0)
    XY = [pos(m) for m in g["markings"]]; col = {"arrive": BLUE, "leave": BLUE, "reserve": ORANGE, "evict": ORANGE, "start": GREEN, "end": GREEN, "call": "#a9a9a9", "back": "#a9a9a9"}
    for a, t, b in g["edges"]:
        n = net.transitions[t]; ax.annotate("", XY[b], XY[a], arrowprops=dict(arrowstyle="-|>", color=col[n], lw=1.1, shrinkA=13, shrinkB=13, connectionstyle="arc3,rad=.14", mutation_scale=8))
    for i, (m, (x, y)) in enumerate(zip(g["markings"], XY)): ax.text(x, y, "".join(map(str, m)), ha="center", va="center", fontsize=6.8, bbox=dict(boxstyle="round,pad=.32", fc="white", ec=INK, lw=.8))
    for c, n in ((BLUE, "arrive, leave"), (ORANGE, "reserve, evict"), (GREEN, "start, end"), ("#a9a9a9", "call, back")): ax.plot([], [], color=c, label=n)
    ax.legend(loc="upper right", fontsize=7); ax.set(xlim=(-.6, 7.4), ylim=(-.45, 3.8)); ax.axis("off"); save(f, "reachability")


if __name__ == "__main__":
    for fn in (lam, presence, where, rooms, fits, chain, validation, welch, scen, flows, breaks, labs, sens, plan, corridors, air, recon, queue_lengths, variate_histograms, reach): fn()
    SLIDES = True
    for fn in (where, chain, validation, scen, sens, recon, flows, breaks, labs, corridors): fn()
    print("figures written to", OUT)
