"""Write report/numbers.tex (one LaTeX macro per number quoted in the texts) and report/tables/*.tex from results/*.json."""
import json
import numpy as np
from faculty_sim import markov, model as M, petri, timetable as T
from faculty_sim.config import PARAMS, ROOT

OUT = ROOT / "report/tables"; OUT.mkdir(parents=True, exist_ok=True)
R = lambda n: json.loads((ROOT / f"results/{n}.json").read_text(encoding="utf-8"))
DAY = dict(Sun="Sunday", Mon="Monday", Tue="Tuesday", Wed="Wednesday", Thu="Thursday")
N = {}


def num(name, v, f="{}"): N[name] = f.format(v).replace("%", r"\%").replace("-", "$-$")
def ci(v, d=2, k=1, sign=False): return f"\\ensuremath{{{v[0] * k:{'+' if sign else ''},.{d}f} \\pm {v[1] * k:,.{d}f}}}".replace(",", "{,}")
def table(name, spec, head, rows): (OUT / f"{name}.tex").write_text("\\begin{tabular}{" + spec + "}\n\\toprule\n" + " & ".join(map(str, head)) + " \\\\\n\\midrule\n" + "\n".join(r if isinstance(r, str) else " & ".join(map(str, r)) + " \\\\" for r in rows) + "\n\\bottomrule\n\\end{tabular}\n", encoding="utf-8")
def esc(s): return str(s).replace("%", r"\%").replace("&", r"\&").replace("_", r"\_").replace("+", "$+$")


base, sc, an, br, inp, val, w, rec, co, sens, cnt, jmt, rooms = (R(n) for n in ("base", "scenarios", "analytical", "brief", "inputs", "validation", "welch", "reconstruction", "co2", "sensitivity", "counters", "jmt", "rooms_used"))
f, s = T.formations(), T.official()

# ---- data
num("Students", f.headcount.sum(), "{:,}"); num("Groups", int(f.groups.sum())); num("Programmes", len(f)); num("OfficialSessions", len(s), "{:,}")
num("Rooms", len({r for x in s.rooms for r in x.split("+") if r != "?"}))
miss = f.loc[["L2-SI", "L3-SI"]].headcount.sum(); num("MissingStudents", miss); num("MissingShare", miss / f.headcount.sum() * 100, "{:.1f}")
num("LooSlotMin", min(x["mae_slot"] for x in rec["leave_one_out"]) * 100, "{:.0f}"); num("LooSlotMax", max(x["mae_slot"] for x in rec["leave_one_out"]) * 100, "{:.0f}")
num("LooFacMin", min(x["faculty_err"] for x in rec["leave_one_out"]) * 100, "{:.1f}"); num("LooFacMax", max(x["faculty_err"] for x in rec["leave_one_out"]) * 100, "{:.1f}")
for k, n in (("peak_present", "Peak"), ("caf_wait", "Wait"), ("lab_loss", "Lab")): num("SdMember" + n, rec["sd_member"][k] * (100 if n == "Lab" else 1), "{:.0f}" if n == "Peak" else "{:.2f}" if n == "Wait" else "{:.1f}"); num("SdSeed" + n, rec["sd_seed"][k] * (100 if n == "Lab" else 1), "{:.0f}" if n == "Peak" else "{:.2f}" if n == "Wait" else "{:.1f}")
table("loo", "lrrr", ["Hidden programme", "Students", "Error on it (\\%)", "Error on faculty (\\%)"], [[x["code"], x["students"], f"{x['mae_slot'] * 100:.0f}", f"{x['faculty_err'] * 100:.1f}"] for x in rec["leave_one_out"]])

# ---- agreement between simulated and expected numbers of students in class
err = []
for d in DAY:
    e = np.mean([T.slot_presence(T.build_groups(m)) for m in range(30)], 0)[T.DAYS.index(d)]; got = sum(np.array(base[d]["slots"][k]) for k in ("amphi", "classroom", "computer_lab", "science_lab")); err += list((got - e) / e)
num("SlotErrMean", np.mean(np.abs(err)) * 100, "{:.1f}"); num("SlotErrMax", np.max(np.abs(err)) * 100, "{:.1f}")

# ---- analytical
q, k1 = an["mmc"], an["mm1k"]
for a, v, fm in (("CafRho", q["rho"], "{:.2f}"), ("CafPzero", q["p0"], "{:.4f}"), ("CafPw", q["p_wait"], "{:.4f}"), ("CafLq", q["Lq"], "{:.3f}"), ("CafWq", q["Wq"], "{:.3f}"), ("CafW", q["W"], "{:.3f}"), ("PrLoss", k1["p_loss"] * 100, "{:.2f}"), ("PrX", k1["throughput"], "{:.4f}"), ("PrW", k1["W"], "{:.2f}"), ("PrU", k1["utilisation"], "{:.4f}"), ("PrL", k1["L"], "{:.3f}"), ("PrK", an["min_K"], "{}"),
                 ("ErlA", an["erlang"]["30"] * 100, "{:.2f}"), ("Library", an["library_900"], "{:.0f}"), ("SpnFraction", an["spn"]["session_fraction"] * 100, "{:.1f}"), ("SpnStates", an["spn"]["states"], "{}"), ("LabBooked", an["lab_booked_share"] * 100, "{:.1f}"), ("Nlabs", an["n_labs"], "{}"),
                 ("OpX", an["operational"]["X"], "{:.3f}"), ("OpS", an["operational"]["S"], "{:.3f}"), ("OpU", an["operational"]["U"], "{:.3f}"), ("OpN", an["operational"]["N"], "{:.2f}"), ("OpR", an["operational"]["R"], "{:.2f}")): num(a, v, fm)
m, e = f"{an['erlang']['60']:.1e}".split("e"); num("ErlB", f"{m}\\times10^{{{int(e)}}}"); N["ErlB"] = N["ErlB"].replace("$-$", "-")
table("printerpi", "l" + "r" * 11, ["$n$"] + list(range(11)), [["$\\pi_n$"] + [f"{x:.3f}" for x in k1["pi"]]])
X = np.array(an["transient"]); st = ["C", "L", "B", "F", "O"]
table("transient", "rrrrrr", ["$t$"] + st, [[t] + [f"{x:.4f}" for x in X[t]] for t in range(1, 9)] + ["\\midrule"] + [["$\\pi$"] + [f"{x:.4f}" for x in an["stationary"]]])
p = an["petri"]; num("PnMarkings", len(p["markings"])); num("PnArcs", len(p["edges"]))
for key in ("Pre", "Post", "C"): table("petri" + key.lower(), "l" + "r" * 8, [""] + p["transitions"], [[pl] + [str(x).replace("-", "$-$") for x in row] for pl, row in zip(p["places"], p[key])])
N["PnInv"] = "; ".join("$" + " + ".join((f"{y}" if y > 1 else "") + f"M(\\mathrm{{{pl}}})" for y, pl in zip(v, p["places"]) if y) + f" = {int(np.dot(v, p['markings'][0]))}$" for v in p["invariants"])
assert all(v == 1 or v == 2 for row in p["invariants"] for v in row if v)

# ---- inputs
nm = {"chi2_uniform": "$\\chi^2$, 100 classes", "ks_uniform": "Kolmogorov--Smirnov", "runs_up_down": "Runs up and down"}
table("rng", "lrrrr", ["Test", "LCG, $p$", "PCG64, $p$", "LCG, rejected", "PCG64, rejected"], [[nm[t]] + [f"{inp['rng'][g][t]['p']:.3f}" for g in ("LCG", "NumPy PCG64")] + [f"{inp['second_level'][g][t]['rejected'] * 100:.1f}\\%" for g in ("LCG", "NumPy PCG64")] for t in nm])
rows = []
for name, d in inp["fits"].items():
    for t in d["tests"]: rows.append([name.split(" (")[0].replace("-", "--") if t["law"] == "exponential" else "", t["law"].capitalize(), f"{t['chi2']:.1f} ({t['df']})", f"{t['p_chi2']:.3f}" if t["p_chi2"] >= .001 else "$<0.001$", f"{t['ks']:.3f}", f"{t['p_ks']:.3f}", "accepted" if min(t["p_chi2"], t["p_ks"]) > .05 else "rejected"])
table("fits", "llrrrrl", ["Data", "Law", "$\\chi^2$ (df)", "$p$", "$D$", "$p$", "At 5\\%"], rows)
a, b = inp["fits"].values()
for n, d in (("Ia", a), ("Sv", b)): num(n + "Mean", d["mean"], "{:.3f}"); num(n + "Var", d["var"], "{:.3f}"); num(n + "N", d["n"])

# ---- validation
nv = {"mm3.Wq": "Cafeteria, mean wait (min)", "mm3.p_wait": "Cafeteria, P(wait)", "mm3.rho": "Cafeteria, utilisation", "mm3.Lq": "Cafeteria, queue length", "mm1k.loss": "Printer, rejection", "mm1k.Wq": "Printer, mean wait (min)", "mm1k.util": "Printer, utilisation", "mm1k.X": "Printer, jobs per minute", "erlang.loss": "30 computers, blocking"}
jm = {"mm3.Wq": ("cafeteria", "Queue Time", 1), "mm3.rho": ("cafeteria", "Utilization", 1), "mm1k.loss": ("printer", "Drop Rate", .4), "mm1k.Wq": ("printer", "Queue Time", 1), "mm1k.util": ("printer", "Utilization", 1), "mm1k.X": ("printer", "Throughput", 1), "erlang.loss": ("computers_30", "Drop Rate", .5)}
def jcell(k):
    if k not in jm: return "--"
    a, b, d = jm[k]; x = jmt[a][b]; return f"$[{x['lower'] / d:.4f},\\ {x['upper'] / d:.4f}]$"
table("validation", "lrrr", ["Measure", "Theory", "Our simulator", "JMT, 95\\% interval"], [[n, f"{val[k]['theory']:.4f}", ci((val[k]["mean"], val[k]["hw"]), 4), jcell(k)] for k, n in nv.items()])
num("ValInside", sum(v["inside"] for v in val.values())); num("ValTotal", len(val)); num("Warmup", w["warmup"])
jl = [x for r in jmt.values() for x in r.values()]; num("JmtInside", sum(x["lower"] <= x["theory"] <= x["upper"] for x in jl)); num("JmtTotal", len(jl))
hand = M.run_service([0, 1, 2, 6, 7], [2] * 5, 1); table("trace", "rrrrr", ["Student", "Arrival", "Start", "Wait", "End"], [[i + 1] + [f"{x:g}" for x in (a_, b_, b_ - a_, c_)] for i, (a_, b_, c_) in enumerate(hand["log"])])

# ---- experiments
K = [("peak_present", "Peak presence (students)", 0, 1), ("caf_wait", "Cafeteria, mean wait (min)", 2, 1), ("caf_p95", "Cafeteria, 95th percentile (min)", 2, 1), ("caf_max_queue", "Cafeteria, longest queue", 1, 1), ("lab_loss", "No free computer (\\%)", 1, 100), ("library_loss", "Library full (\\%)", 1, 100), ("print_loss", "Print jobs rejected (\\%)", 1, 100)]
table("base", "lrrrrr", ["Measure"] + list(DAY.values()), [[n] + [ci(base[d]["kpi"][k], g, m) for d in DAY] for k, n, g, m in K] + [["Teachers in class, maximum"] + [ci(base[d]["teachers"], 0) for d in DAY]])
table("brief", "lr", ["Measure", "Mean and 95\\% interval"], [["Entries in the day", ci(br["entered"], 0)]] + [[n, ci(br["kpi"][k], g, m)] for k, n, g, m in K if k in br["kpi"]] + [["Printer, mean wait (min)", ci(br["kpi"]["print_wait"], 2)], ["Students who find the library full", ci(br["kpi"]["library_full"], 0)]])
num("BriefPeak", br["kpi"]["peak_present"][0], "{:,.0f}"); num("BriefEntries", an["arrivals_day"], "{:,}"); num("ArrMorning", an["arrivals_0730_0930"]); num("BriefLibFull", br["kpi"]["library_full"][0], "{:,.0f}")
peak = {d: base[d]["kpi"]["peak_present"][0] for d in DAY}; num("PeakMax", max(peak.values()), "{:,.0f}"); num("PeakMin", min(peak.values()), "{:,.0f}"); N["PeakDay"] = DAY[max(peak, key=peak.get)]
for d in DAY: num("Wait" + d, base[d]["kpi"]["caf_wait"][0], "{:.2f}"); num("Pct" + d, base[d]["kpi"]["caf_p95"][0], "{:.1f}"); num("Lab" + d, base[d]["kpi"]["lab_loss"][0] * 100, "{:.0f}"); num("Need" + d, base[d]["n_needed"]["caf_wait"], "{:,}"); num("NeedPeak" + d, base[d]["n_needed"]["peak_present"]); num("NeedLab" + d, base[d]["n_needed"]["lab_loss"])
num("LibMax", max(base[d]["kpi"]["library_loss"][0] for d in DAY) * 100, "{:.0f}"); num("WaitHwMax", max(base[d]["kpi"]["caf_wait"][1] for d in DAY), "{:.2f}")
for d in ("Sun", "Thu"): num("Cust" + d, base[d]["kpi"]["caf_customers"][0], "{:,.0f}")
fin = {d: np.mean([sum(g.size for g in T.build_groups(m) if g.day(d) and max(g.day(d)) == 3) for m in range(30)]) for d in DAY}   # students whose last session ends at 12:30
num("FinishThu", round(fin["Thu"], -1), "{:,.0f}"); num("FinishOther", round(max(v for d, v in fin.items() if d != "Thu"), -1), "{:,.0f}")
def star(v, g, m=1): x = ci(v, g, m, True); return f"\\textbf{{\\boldmath {x}}}" if abs(v[0]) > v[1] else x
rows = []
for d in ("Thu", "Sun"):
    D = sc["days"][d]; b = D["Base"]["kpi"]; rows += ["\\midrule" if rows else "", f"\\multicolumn{{5}}{{l}}{{\\emph{{{DAY[d]}}}, base: wait {b['caf_wait'][0]:.2f} min, 95th percentile {b['caf_p95'][0]:.2f} min, no free computer {b['lab_loss'][0] * 100:.1f}\\%, peak {b['peak_present'][0]:,.0f}}} \\\\"]
    rows += [[esc(n), star(x["diff"]["caf_wait"], 2), star(x["diff"]["caf_p95"], 2), star(x["diff"]["lab_loss"], 1, 100), star(x["diff"]["peak_present"], 0)] for n, x in D.items() if n != "Base"]
table("scenarios", "lrrrr", ["Scenario", "Mean wait (min)", "95th pct. (min)", "No free PC (points)", "Peak presence"], [r for r in rows if r != ""])
for d in ("Sun", "Thu"):
    for n, a in (("+20% students", "Plus"), ("One lab closed", "Closed"), ("One more counter", "Counter"), ("30 min shift for half", "Shift"), ("15 min offset for half", "Offset"), ("12 counters", "Twelve"), ("12 counters + 15 min offset", "TwelveOffset")):
        x = sc["days"][d][n]; N[f"D{a}Wait{d}"] = ci(x["diff"]["caf_wait"], 2, 1, True); N[f"D{a}Lab{d}"] = ci(x["diff"]["lab_loss"], 1, 100, True); num(f"V{a}Wait{d}", x["kpi"]["caf_wait"][0], "{:.2f}"); num(f"V{a}Pct{d}", x["kpi"]["caf_p95"][0], "{:.1f}"); num(f"V{a}Lab{d}", x["kpi"]["lab_loss"][0] * 100, "{:.0f}")
b = sc["days"]["Thu"]; num("OffsetCut", (1 - b["15 min offset for half"]["kpi"]["caf_wait"][0] / b["Base"]["kpi"]["caf_wait"][0]) * 100, "{:.0f}"); num("ScBaseWaitThu", b["Base"]["kpi"]["caf_wait"][0], "{:.2f}"); num("ScBasePctThu", b["Base"]["kpi"]["caf_p95"][0], "{:.1f}"); num("ScBaseLabThu", b["Base"]["kpi"]["lab_loss"][0] * 100, "{:.0f}"); num("ScBaseLabSun", sc["days"]["Sun"]["Base"]["kpi"]["lab_loss"][0] * 100, "{:.0f}")
num("Clashes", sc["clashes"]); num("ClashesAlt", sc["clashes_alternate"]); num("RoomSlots", sc["room_slots"], "{:,}"); num("ClashShare", sc["clashes"] / sc["room_slots"] * 100, "{:.1f}"); num("HalfStudents", sc["half_students"], "{:,}"); num("HalfProgrammes", len(sc["half"])); N["HalfList"] = ", ".join(sc["half"])
table("counters", "lrrrrrrr", ["Counters"] + list(cnt["Sun"]), [[DAY[d]] + [f"{cnt[d][c]['caf_wait'][0]:.1f}" for c in cnt[d]] for d in ("Sun", "Thu")])
for d in ("Sun", "Thu"): N["MinCounters" + d] = next(c for c in cnt[d] if cnt[d][c]["caf_wait"][0] < 2)
rows = []
for n in sens["Thu"]:
    if n != "base": rows.append([n.replace("PCs", "Computers")] + [f"{sens[d][n][x][k] * m:.{g}f}" for d, k, m, g in (("Thu", "caf_wait", 1, 2), ("Sun", "lab_loss", 100, 1)) for x in ("0.8", "1.2")])
rows.sort(key=lambda r: -abs(float(r[1]) - float(r[2])))
table("sensitivity", "lrrrr", ["Input", "Wait Thu., $-20\\%$", "Wait Thu., $+20\\%$", "No PC Sun., $-20\\%$", "No PC Sun., $+20\\%$"], rows); num("SensBaseWait", sens["Thu"]["base"]["caf_wait"], "{:.2f}"); num("SensBaseLab", sens["Sun"]["base"]["lab_loss"] * 100, "{:.1f}")
for k in rooms: num("Use" + k.replace("_", "").capitalize(), rooms[k]["week"], "{:.0f}"); num("N" + k.replace("_", "").capitalize(), rooms[k]["rooms"])
seats = PARAMS["faculty"]["seats"]; table("roomuse", "lrrr", ["Rooms", "Number", "Slots in use (\\%)", "Seats taken when in use (\\%)"],
      [[n, rooms[k]["rooms"], f"{rooms[k]['week']:.0f}", f"{np.mean([x['people'] / seats[k] for x in co['rooms'] if x['kind'] == k]) * 100:.0f}"] for k, n in (("amphi", "Amphitheatres"), ("classroom", "Classrooms"), ("computer_lab", "Computer labs"), ("science_lab", "Science labs"))])

# ---- air
num("Qmin", co["q_min_40"], "{:,.0f}")
for q, n in (("100", "A"), ("500", "B"), ("1000", "C"), ("1500", "D")): num("Co" + n, co["end"][q], "{:,.0f}")
r = co["rooms"]; num("CoSessions", len(r), "{:,}")
rows = []
for k, n in (("amphi", "Amphitheatres"), ("classroom", "Classrooms"), ("computer_lab", "Computer labs"), ("science_lab", "Science labs")):
    x = [y for y in r if y["kind"] == k]; rows.append([n, len(x), f"{np.median([y['people'] for y in x]):.0f}", f"{np.mean([y['closed'] > 1000 for y in x]) * 100:.0f}", f"{np.mean([y['open'] > 1000 for y in x]) * 100:.0f}", f"{np.percentile([y['q_min'] for y in x], 90):,.0f}"])
    num("CoClosed" + k.replace("_", "").capitalize(), np.mean([y["closed"] > 1000 for y in x]) * 100, "{:.0f}"); num("CoOpen" + k.replace("_", "").capitalize(), np.mean([y["open"] > 1000 for y in x]) * 100, "{:.0f}"); num("CoQ" + k.replace("_", "").capitalize(), np.percentile([y["q_min"] for y in x], 90), "{:,.0f}")
num("CoClosedAll", np.mean([y["closed"] > 1000 for y in r]) * 100, "{:.0f}"); num("CoOpenAll", np.mean([y["open"] > 1000 for y in r]) * 100, "{:.0f}")
table("air", "lrrrrr", ["Rooms", "Sessions", "Median people", "Closed windows (\\%)", "Ventilated (\\%)", "$Q_{90}$ (m$^3$/h)"], rows)
e = co["errors"]; table("ode", "lrrrr", ["Step (min)"] + [f"{h * 60:g}" for h in co["steps_h"]], [[n] + [f"{v:.4g}" for v in e[m]] for m, n in (("euler", "Euler, largest error (ppm)"), ("rk4", "RK4, largest error (ppm)"))])
num("OrdE", np.log2(e["euler"][-2] / e["euler"][-1]), "{:.2f}"); num("OrdR", np.log2(e["rk4"][-2] / e["rk4"][-1]), "{:.2f}")

# ---- inputs tagged with their origin
F = PARAMS["faculty"]; g = lambda v: f"{v:g}"
P = [("Session times", "six slots of 90 min, 8:00 to 17:00", F["sessions"]), ("Attendance", f"lecture {F['attendance']['L']:.2f}, tutorial {F['attendance']['TD']:.2f}, lab {F['attendance']['TP']:.2f}", F["attendance"]), ("Arrival before class", f"normal, mean {g(F['arrival_lead']['mean'])}, sd {g(F['arrival_lead']['sd'])} min", F["arrival_lead"]), ("Delay before leaving", f"exponential, mean {g(F['leave_lag']['mean'])} min", F["leave_lag"]),
     ("Lunch at the cafeteria", f"probability {F['lunch_probability']['value']:.2f}", F["lunch_probability"]), ("Start of lunch", f"0 to {g(F['lunch_delay']['max'])} min after class", F["lunch_delay"]), ("Meal", f"exponential, mean {g(F['meal']['mean'])} min", F["meal"]), ("Printing", f"probability {F['print_probability']['value']:.2f} a day", F["print_probability"]), ("Leaving in a long gap", f"probability {F['leave_in_gap']['value']:.2f}", F["leave_in_gap"]),
     ("Cafeteria counters", F["cafeteria_counters"]["value"], F["cafeteria_counters"]), ("Printers", F["printers"]["value"], F["printers"]), ("Library seats", F["library_seats"]["value"], F["library_seats"]), ("Seats", f"amphitheatre {seats['amphi']}, classroom {seats['classroom']}, lab {seats['computer_lab']}", F["seats"]), ("Volume", "amphitheatre 2400, other rooms 200 m$^3$", F["volume_m3"])]
why = {"Session times": "faculty timetables", "Attendance": "tutorials and labs are compulsory, lectures are not", "Arrival before class": "a negative draw is a late student", "Delay before leaving": "time to walk out", "Lunch at the cafeteria": "varied in the sensitivity analysis", "Start of lunch": "students do not all queue at once; varied", "Meal": "time at the table", "Printing": "one print every four weeks", "Leaving in a long gap": "gap of two slots or more; varied", "Cafeteria counters": "brief's ratio, 3 for 1200; varied", "Printers": "brief's ratio, 1 for 1200", "Library seats": "brief's ratio, 80 for 1200", "Seats": "brief, except amphitheatres: some sections exceed 500 students", "Volume": "brief; 6 m$^3$ per seat in amphitheatres"}
table("inputs", "@{}l>{\\raggedright\\arraybackslash}p{4.9cm}l>{\\raggedright\\arraybackslash}p{5.4cm}@{}", ["Input", "Value", "Origin", "Reason"], [[n, v, d["source"], why[n]] for n, v, d in P])

bad = [k for k in N if not k.isalpha()]; assert not bad, bad
(ROOT / "report/numbers.tex").write_text("% written by scripts/make_tables.py, do not edit\n" + "".join(f"\\newcommand{{\\{'n' + k}}}{{{v}}}\n" for k, v in N.items()), encoding="utf-8")
print(len(N), "numbers and", len(list(OUT.glob("*.tex"))), "tables written")
