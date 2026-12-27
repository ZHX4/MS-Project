"""Write report/numbers.tex (one LaTeX macro per number quoted in the texts) and report/tables/*.tex from results/*.json."""
import json
from datetime import date, timedelta
import numpy as np
from faculty_sim.building import away, prayer_times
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


base, sc, an, br, inp, val, w, rec, co, sens, kio, jmt, rooms = (R(n) for n in ("base", "scenarios", "analytical", "brief", "inputs", "validation", "welch", "reconstruction", "co2", "sensitivity", "kiosk", "jmt", "rooms_used"))
f, s = T.formations(), T.official()

# ---- data
num("Students", f.headcount.sum(), "{:,}"); num("Groups", int(f.groups.sum())); num("Programmes", len(f)); num("OfficialSessions", len(s), "{:,}")
num("Rooms", len({r for x in s.rooms for r in x.split("+") if r != "?"}))
use = {}
for x in s.itertuples():
    for r in x.rooms.split("+"): use.setdefault((r, x.day, x.slot), []).append(x.type)
num("Twice", sum(k[0] != "?" and len(v) > 1 and set(v) != {"L"} for k, v in use.items()))
miss = f.loc[["L2-SI", "L3-SI"]].headcount.sum(); num("MissingStudents", miss); num("MissingShare", miss / f.headcount.sum() * 100, "{:.1f}")
num("LooSlotMin", min(x["mae_slot"] for x in rec["leave_one_out"]) * 100, "{:.0f}"); num("LooSlotMax", max(x["mae_slot"] for x in rec["leave_one_out"]) * 100, "{:.0f}")
num("LooFacMin", min(x["faculty_err"] for x in rec["leave_one_out"]) * 100, "{:.1f}"); num("LooFacMax", max(x["faculty_err"] for x in rec["leave_one_out"]) * 100, "{:.1f}")
for k, n in (("peak_present", "Peak"), ("moves10", "Moves"), ("link10", "Link")): num("SdMember" + n, rec["sd_member"][k], "{:.0f}"); num("SdSeed" + n, rec["sd_seed"][k], "{:.0f}"); num("SdShare" + n, rec["sd_member"][k] / rec["mean"][k] * 100, "{:.1f}")
table("loo", "lrrr", ["Hidden programme", "Students", "Error on it (\\%)", "Error on faculty (\\%)"], [[x["code"], x["students"], f"{x['mae_slot'] * 100:.0f}", f"{x['faculty_err'] * 100:.1f}"] for x in rec["leave_one_out"]])

# ---- shape of the week: real second and third years with at least six groups, against the two rebuilt programmes
REAL = ("L2-PHY", "L2-CHI", "L2-MAT", "L3-PHF", "L3-CHI", "L3-MAT"); ALL = [T.build_groups(m) for m in range(30)]
one = {c: T.rhythm([g for g in ALL[0] if g.programme == c]) for c in REAL}; real = T.rhythm([g for g in ALL[0] if g.programme in REAL])
built = {c: T.rhythm([g for G in ALL for g in G if g.programme == c]) for c in ("L2-SI", "L3-SI")}
table("rhythm", "lrrrr", ["Per group", "Real, mean", "Real, range", "L2 SI, rebuilt", "L3 SI, rebuilt"],
      [[n] + [f"{real[k]:.{d}f}", f"{min(x[k] for x in one.values()):.{d}f}--{max(x[k] for x in one.values()):.{d}f}"] + [f"{built[c][k]:.{d}f}" for c in built]
       for n, k, d in (("Sessions a week", "week", 1), ("Days with 3 or 4 sessions (\\%)", "three_four", 0), ("Days with 5 sessions (\\%)", "five", 0), ("Free slots between classes, a week", "gaps", 1), ("Days that start at 8:00 (\\%)", "first", 0), ("Days that end at 17:00 (\\%)", "last", 0))])

# ---- agreement between simulated and expected numbers of students in class, main building
# (the count of the agronomy building also holds students who wait there between two classes)
def in_class(m):
    a = PARAMS["faculty"]["attendance"]; x = np.zeros((5, 6))
    for g in T.build_groups(m):
        for (d, sl), (t, r) in g.plan.items():
            if not away(r[0]): x[T.DAYS.index(d), sl - 1] += g.size * a[t]
    return x


err = []; EXP = np.mean([in_class(m) for m in range(30)], 0)
for d in DAY:
    e = EXP[T.DAYS.index(d)]; got = sum(np.array(base[d]["slots"][k]) for k in ("amphi", "classroom", "computer_lab", "science_lab")); err += list((got - e) / e)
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
    for t in d["tests"]: rows.append([name.split(" (")[0].replace("-", "--") if t["law"] == "exponential" else "", t["law"].capitalize(), f"{t['chi2']:.1f} ({t['df']})", f"{t['p_chi2']:.3f}" if t["p_chi2"] >= .001 else "$<0.001$", f"{t['ks']:.3f}", f"{t['p_ks']:.3f}" if t["p_ks"] > 1 / 500 else "$\\leq0.002$", "accepted" if min(t["p_chi2"], t["p_ks"]) > .05 else "rejected"])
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
K = [("students", "Students who come", 0), ("peak_present", "Peak presence", 0), ("moves10", "Walks, busiest 10 min", 0), ("link10", "Busiest corridor, 10 min", 0), ("door10", "Doors, busiest 10 min", 0), ("garden_peak", "Garden, maximum", 0), ("lunch_out", "Out for lunch, maximum", 0), ("agronomy_peak", "In the agronomy building, maximum", 0), ("prayer_peak", "Prayer rooms, maximum", 0), ("late5", "More than 5 min late between classes", 0), ("walk_m", "Metres walked per student", 0)]
KB = [("peak_present", "Peak presence (students)", 0, 1), ("caf_wait", "Cafeteria, mean wait (min)", 2, 1), ("caf_p95", "Cafeteria, 95th percentile (min)", 2, 1), ("caf_max_queue", "Cafeteria, longest queue", 1, 1), ("lab_loss", "No free computer (\\%)", 1, 100), ("print_loss", "Print jobs rejected (\\%)", 1, 100)]
table("base", "lrrrrr", ["Measure"] + list(DAY.values()), [[n] + [ci(base[d]["kpi"][k], g) for d in DAY] for k, n, g in K] + [["Teachers in class, maximum"] + [ci(base[d]["teachers"], 0) for d in DAY]])
bs = R("brief_study"); NB = bs["Base"]; pc = lambda v: f"{v[0] * 100:.0f}\\%"
rows = [["Default values", ci(NB["caf_wait"], 2), pc(NB["lab_full"])], ["\\midrule"]] + [[esc(n), ci(bs[n]["caf_wait"], 2), pc(bs[n]["lab_full"])] for n in ("+20% students", "One lab closed", "One more cafeteria counter")] + [["\\midrule"]]
for n in dict.fromkeys(k.split("|")[0] for k in bs if "|" in k):
    lo, hi = bs[n + "|0.8"], bs[n + "|1.2"]; rows.append([f"{n}, $\\mp$20\\%", f"{lo['caf_wait'][0]:.2f} / {hi['caf_wait'][0]:.2f}", f"{pc(lo['lab_full'])} / {pc(hi['lab_full'])}"])
table("briefstudy", "lrr", ["Change", "Cafeteria, mean wait (min)", "Labs full"], [r if len(r) > 1 else r[0] for r in rows])
for n, k in (("Base", "Base"), ("Plus", "+20% students"), ("Closed", "One lab closed"), ("Four", "One more cafeteria counter"), ("ServeHi", "Service time at the cafeteria|1.2"), ("ServeLo", "Service time at the cafeteria|0.8"), ("StayHi", "Time spent in the faculty|1.2"), ("StayLo", "Time spent in the faculty|0.8")):
    num("BsWait" + n, bs[k]["caf_wait"][0], "{:.1f}"); num("BsLab" + n, bs[k]["lab_full"][0] * 100, "{:.0f}")
table("brief", "lr", ["Measure", "Mean and 95\\% interval"], [["Entries in the day", ci(br["entered"], 0)]] + [[n, ci(br["kpi"][k], g, m)] for k, n, g, m in KB] + [["Printer, mean wait (min)", ci(br["kpi"]["print_wait"], 2)], ["Students who find the library full", ci(br["kpi"]["library_full"], 0)]])
num("ChainCaf", np.mean(br["occ"]["cafeteria"][48:72]) / 30, "{:.1f}")       # 11:30 to 13:30; each visit lasts 30 minutes
num("BriefPeak", br["kpi"]["peak_present"][0], "{:,.0f}"); num("BriefEntries", an["arrivals_day"], "{:,}"); num("ArrMorning", an["arrivals_0730_0930"]); num("BriefLibFull", br["kpi"]["library_full"][0], "{:,.0f}")
peak = {d: base[d]["kpi"]["peak_present"][0] for d in DAY}; num("PeakMax", max(peak.values()), "{:,.0f}"); num("PeakMin", min(peak.values()), "{:,.0f}"); N["PeakDay"] = DAY[max(peak, key=peak.get)]
kp = lambda k, d="Sun", n="Base": sc["days"][d][n]["kpi"][k][0]
for k, n in (("moves10", "Moves"), ("link10", "Link"), ("door10", "Door"), ("garden_peak", "Garden"), ("lunch_out", "Lunch"), ("agronomy_peak", "Agro"), ("prayer_peak", "Prayer"), ("late5", "Late"), ("walk_m", "Walk"), ("corridor_peak", "Corridor")):
    v = {d: base[d]["kpi"][k][0] for d in DAY}; num(n + "Max", max(v.values()), "{:,.0f}"); num(n + "Min", min(v.values()), "{:,.0f}"); N[n + "Day"], N[n + "MinDay"] = DAY[max(v, key=v.get)], DAY[min(v, key=v.get)]
clock = lambda i: f"{(450 + 5 * i) // 60}:{(450 + 5 * i) % 60:02d}"
for k, n in (("moves", "Moves"), ("door", "Door")):
    for d in ("Sun", "Thu"): N[n + "Time" + d] = clock(int(np.argmax(base[d][k])))
top = max(base[d]["kpi"]["door10"][0] for d in DAY); num("DoorFlow", top / 600, "{:.1f}"); num("DoorWidth", top / 600 / 1.23, "{:.1f}")   # 1.23 persons per metre and second: Weidmann
for k, n in (("peak_present", "Peak"), ("moves10", "Moves"), ("door10", "Door"), ("link10", "Link"), ("kiosk_wait", "Kiosk")): num("Need" + n, max(base[d]["n_needed"][k] for d in DAY), "{:,}")
def star(v, g=0): x = ci(v, g, 1, True); return f"\\textbf{{\\boldmath {x}}}" if abs(v[0]) > v[1] else x
Q, rows = ("moves10", "link10", "door10", "peak_present"), []
for d in ("Sun", "Thu"):
    D = sc["days"][d]; rows += (["\\midrule"] if rows else []) + [f"\\multicolumn{{5}}{{l}}{{\\emph{{{DAY[d]}}}, base: {kp('moves10', d):,.0f} walks, {kp('link10', d):,.0f} in the corridor, {kp('door10', d):,.0f} at the doors, {kp('peak_present', d):,.0f} present}} \\\\"]
    rows += [[esc(n)] + [star(x["diff"][q]) for q in Q] for n, x in D.items() if n not in ("Base", "One more kiosk seller")]
table("scenarios", "lrrrr", ["Scenario", "Walks, 10 min", "Busiest corridor", "Doors, 10 min", "Peak presence"], rows)
for n, a in (("+20% students", "Plus"), ("30 min shift for half", "Shift"), ("15 min offset for half", "Offset"), ("Rooms closer together", "Keep"), ("Offset and closer rooms", "Both")):
    for k, m in (("moves10", "Moves"), ("link10", "Link"), ("door10", "Door"), ("peak_present", "Peak"), ("late5", "Late")):
        cut = [(1 - kp(k, d, n) / kp(k, d)) * 100 * (-1 if a == "Plus" else 1) for d in DAY]; num(a + m + "Lo", min(cut), "{:.0f}"); num(a + m + "Hi", max(cut), "{:.0f}")
cut = {n: {d: (1 - kp("link10", d, n) / kp("link10", d)) * 100 for d in DAY} for n in ("15 min offset for half", "30 min shift for half")}; o_, s_ = cut.values(); low = min(o_, key=o_.get)
num("OffsetLinkFour", sorted(o_.values())[1], "{:.0f}"); N["OffsetLowDay"] = DAY[low]; num("ShiftMoreLow", s_[low] - o_[low], "{:.0f}"); num("ShiftMoreRest", max(s_[d] - o_[d] for d in DAY if d != low), "{:.0f}")
rm = sc["rooms"]; num("ChangeShare", rm["changes"] / rm["consecutive"] * 100, "{:.0f}"); num("ChangeKept", rm["changes_kept"] / rm["consecutive"] * 100, "{:.0f}"); num("ChangeCut", (1 - rm["changes_kept"] / rm["changes"]) * 100, "{:.0f}"); num("ChangeWeek", round(rm["changes"] - rm["changes_kept"], -2), "{:,.0f}"); num("RoomsMoved", rm["moved"], "{:.0f}")
num("Consecutive", round(rm["consecutive"], -2), "{:,.0f}"); num("Crossings", rm["buildings"], "{:,.0f}"); num("CrossShare", rm["buildings"] / rm["consecutive"] * 100, "{:.1f}"); num("CrossAfter", rm["buildings_after"], "{:,.0f}"); num("CrossCut", (1 - rm["buildings_after"] / rm["buildings"]) * 100, "{:.0f}")
num("KmWeek", rm["metres"] / 1000, "{:,.0f}"); num("KmAfter", rm["metres_after"] / 1000, "{:,.0f}"); num("KmCut", (1 - rm["metres_after"] / rm["metres"]) * 100, "{:.0f}")
rr = {r for x in s.rooms for r in x.split("+") if r != "?"}; far = {r for r in rr if away(r)}; num("RoomsHere", len(rr - far)); num("RoomsFar", len(far)); num("SessFar", int(sum(any(away(r) for r in x.split("+")) for x in s.rooms))); num("SessFarShare", np.mean([away(x.split("+")[0]) for x in s.rooms]) * 100, "{:.0f}")
LK = base["Sun"]["links"]
for a_, k_ in (("Hbc", "hall-bc"), ("Fh", "f-hall"), ("Bca", "bc-a"), ("Def", "de-f"), ("Ubc", "bc upstairs"), ("Dbc", "bc downstairs")): num("Link" + a_, LK[k_], "{:,.0f}")
pt = [prayer_times(date.fromisoformat(PARAMS["faculty"]["date"]["value"]) + timedelta(i)) for i in range(5)]; hm = lambda t: f"{int(t) // 60}:{int(t) % 60:02d}"; N["Dhuhr"], N["Asr"] = hm(pt[0][0]), hm(pt[0][1])
num("AgroMinutes", PARAMS["faculty"]["agronomy_walk"]["value"] / PARAMS["faculty"]["walking_speed"]["mean"] / 60, "{:.0f}")
for n, w in zip(("1", "2", "4", "6"), ("One", "Two", "Four", "Six")): x = rm["labs"][n]; num("Labs" + w, x[0], "{:.0f}"); num("LabsLost" + w, x[0] - x[1], "{:.0f}"); num("LabsLostShare" + w, (1 - x[1] / x[0]) * 100, "{:.0f}")
num("LabsRatioFour", 1 / (1 - rm["labs"]["4"][1] / rm["labs"]["4"][0]), "{:.0f}"); num("LectAll", int((s.type == "L").sum())); num("LectClass", int(((s.type == "L") & s.rooms.map(lambda r: T.kind(r) == "classroom")).sum()))
num("Clashes", sc["clashes"]); num("ClashesAlt", sc["clashes_alternate"]); num("RoomSlots", sc["room_slots"], "{:,}"); num("ClashShare", sc["clashes"] / sc["room_slots"] * 100, "{:.1f}"); num("HalfStudents", sc["half_students"], "{:,}"); num("HalfProgrammes", len(sc["half"])); N["HalfList"] = ", ".join(sc["half"])
sel = list(next(iter(kio.values()))); table("kiosk", "l" + "r" * len(sel), ["Students who buy"] + [f"{c} seller{'s' if c != '1' else ''}" for c in sel], [[f"{float(p) * 100:.0f}\\%"] + [f"{kio[p][c]['kiosk_wait'][0]:.1f}" for c in sel] for p in kio])
kw = [kio[p][c]["kiosk_wait"][0] for p in kio for c in sel]; num("KioskLo", min(kw), "{:.1f}"); num("KioskHi", max(kw), "{:.0f}")
rows = [[n] + [f"{(sens[n][x][k] / sens['base'][k] - 1) * 100:+.1f}\\%".replace("-", "$-$").replace("+", "$+$") for k in ("link10", "door10", "peak_present") for x in ("0.8", "1.2")] for n in sens if n != "base"]
table("sensitivity", "lrrrrrr", ["Input", "Corridor, $-20\\%$", "$+20\\%$", "Doors, $-20\\%$", "$+20\\%$", "Peak, $-20\\%$", "$+20\\%$"], rows)
for q_, n_ in (("moves10", "Moves"), ("link10", "Link"), ("door10", "Door")):
    dev = lambda names: [abs(sens[n][x][q_] / sens["base"][q_] - 1) * 100 for n in names for x in ("0.8", "1.2")]
    num("First" + n_, max(dev([n for n in sens if n not in ("base", "Students", "Attendance")])), "{:.1f}"); num("Att" + n_ + "Lo", min(dev(["Attendance"])), "{:.0f}"); num("Att" + n_ + "Hi", max(dev(["Attendance"])), "{:.0f}")
ea = R("early"); OFFS = "15 min offset for half"; ek = lambda e, n: ea[e][n]["moves10"][0]
table("early", "lrrr", ["Classes end", "Walks, base", "Walks, offset", "Reduction"], [["on time" if e == "0" else f"0 to {e} min early", f"{ek(e, 'Base'):,.0f}", f"{ek(e, OFFS):,.0f}", f"{(1 - ek(e, OFFS) / ek(e, 'Base')) * 100:.0f}\\%"] for e in ea])
cuts = [(1 - ek(e, OFFS) / ek(e, "Base")) * 100 for e in ea if e != "0"]; num("EarlyCutLo", min(cuts), "{:.0f}"); num("EarlyCutHi", max(cuts), "{:.0f}")
o = json.loads((ROOT / "data/faculty_outline.json").read_text(encoding="utf-8")); num("GardenArea", round(o["garden_m2"], -2), "{:,}")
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
val_ = lambda k: F[k]["value"]
P = [("Session times", "six slots of 90 min, 8:00 to 17:00", F["sessions"]), ("Services", "garden, kiosk, prayer rooms, small library; large library closed, no cafeteria", F["services"]), ("Rooms marked Ex-Droit", "in the agronomy building", F["services"]), ("Walk to agronomy", f"{g(val_('agronomy_walk'))} m", F["agronomy_walk"]), ("Walking speed", f"normal, mean {F['walking_speed']['mean']}, sd {F['walking_speed']['sd']} m/s", F["walking_speed"]), ("When students eat", "from 11:00 to 14:00, few later", F["lunch_window"]), ("Attendance", f"lecture {F['attendance']['L']:.2f}, tutorial {F['attendance']['TD']:.2f}, lab {F['attendance']['TP']:.2f}", F["attendance"]), ("Arrival before class", f"normal, mean {g(F['arrival_lead']['mean'])}, sd {g(F['arrival_lead']['sd'])} min", F["arrival_lead"]), ("Delay before leaving", f"exponential, mean {g(F['leave_lag']['mean'])} min", F["leave_lag"]),
     ("Going out to eat", f"probability {val_('lunch_out'):.2f}, later {val_('lunch_late'):.2f}", F["lunch_out"]), ("Time outside", f"normal, mean {g(F['lunch_trip']['mean'])}, sd {g(F['lunch_trip']['sd'])} min", F["lunch_trip"]), ("Going home in a long gap", f"probability {val_('leave_in_gap'):.2f}", F["leave_in_gap"]),
     ("Small library", f"{val_('library_seats')} places; probability {val_('library_visit'):.2f}, mean {g(F['library_stay']['mean'])} min", F["library_visit"]), ("Prayer", f"{val_('prayer_share') * 100:.0f}\\% of the free students, {g(val_('prayer_minutes'))} min", F["prayer_share"]),
     ("Kiosk", f"{val_('kiosk_sellers')} sellers, {val_('kiosk_share') * 100:.0f}\\% buy, mean {g(F['kiosk_service']['mean'])} min", F["kiosk_share"]), ("Seats", f"amphitheatre {seats['amphi']}, classroom {seats['classroom']}, lab {seats['computer_lab']}", F["seats"]), ("Volume", "amphitheatre 2400, other rooms 200 m$^3$", F["volume_m3"])]
why = {"Session times": "faculty timetables", "Services": "situation of this semester", "When students eat": "a free slot at 11:00 or 12:30, or at 14:00 after two classes", "Attendance": "tutorials and labs are compulsory, lectures are not", "Arrival before class": "a negative draw is a late student", "Delay before leaving": "time to walk out", "Going out to eat": "no lunch is sold in the building; varied", "Time outside": "nearest university restaurant: 570 m; varied", "Going home in a long gap": "gap of two slots or more; varied", "Kiosk": "unknown; all combinations tested", "Rooms marked Ex-Droit": "the faculty lacks rooms", "Walk to agronomy": "447 m in a straight line; varied", "Walking speed": "Weidmann (1993)", "Small library": "places reported, use assumed", "Prayer": "times computed for the date; varied", "Seats": "brief, except amphitheatres: some sections exceed 500 students", "Volume": "brief; 6 m$^3$ per seat in amphitheatres"}
table("inputs", "@{}l>{\\raggedright\\arraybackslash}p{4.9cm}l>{\\raggedright\\arraybackslash}p{5.4cm}@{}", ["Input", "Value", "Origin", "Reason"], [[n, v, d["source"], why[n]] for n, v, d in P])

bad = [k for k in N if not k.isalpha()]; assert not bad, bad
(ROOT / "report/numbers.tex").write_text("% written by scripts/make_tables.py, do not edit\n" + "".join(f"\\newcommand{{\\{'n' + k}}}{{{v}}}\n" for k, v in N.items()), encoding="utf-8")
print(len(N), "numbers and", len(list(OUT.glob("*.tex"))), "tables written")
