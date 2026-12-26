"""Write web/src/data/*.json: the inputs of the browser simulator, the stored results and the reference days of its tests."""
import json, sys
import numpy as np
from faculty_sim import co2, model as M, timetable as T
from faculty_sim.building import B, prayer_times
from faculty_sim.config import PARAMS, ROOT

OUT = ROOT / "web/src/data"; OUT.mkdir(parents=True, exist_ok=True); MEMBERS, SEED = 5, 20262027
def save(name, d): (OUT / f"{name}.json").write_text(json.dumps(d, separators=(",", ":"), ensure_ascii=False, default=float) + "\n", encoding="utf-8")
def rounded(x, n=2):
    if isinstance(x, dict): return {k: rounded(v, n) for k, v in x.items()}
    if isinstance(x, (list, tuple)): return [rounded(v, n) for v in x]
    return round(x, n) if isinstance(x, float) else x


def plans(sess, rooms):
    """One text per group: day, slot, type, room index for each session."""
    return {f"{g.programme}|{g.name}": [[T.DAYS.index(d), s, "L TD TP".split().index(t), rooms.index(r[0])] for (d, s), (t, r) in g.plan.items()] for g in T.build_groups(sess=sess)}


def main():
    f, F = T.formations(), PARAMS["faculty"]; s = T.official()
    rooms = sorted({r for x in s.rooms for r in x.split("+")}); every = plans(T.sessions(0), rooms); lost = ("L2-SI", "L3-SI")
    diff = lambda a, b: {k: v for k, v in b.items() if v != a[k]}
    members = [diff(every, plans(T.sessions(m), rooms)) for m in range(MEMBERS)]; closer = [diff(every, plans(T.keep_rooms(m), rooms)) for m in range(MEMBERS)]
    subject = {}
    for x in s.itertuples():
        for r in x.rooms.split("+"): subject.setdefault(f"{T.DAYS.index(x.day)}-{x.slot}-{rooms.index(r)}", [x.programme, x.type, x.subject if x.subject != "?" else ""])
    save("faculty", dict(programmes=[[c, int(r.headcount), int(r.groups)] for c, r in f.iterrows()], rooms=[[r, T.kind(r)] for r in rooms], plans=every, members=members, closer=closer, half=T.best_half(), lost=lost, subject=subject,
                         options=M.default_options(), lunch={k: F["lunch_window"][k] for k in ("start", "late")}, slots=F["sessions"]["value"], building=B, outline=json.loads((ROOT / "data/faculty_outline.json").read_text(encoding="utf-8")),
                         seats={k: v for k, v in F["seats"].items() if isinstance(v, int)}, volume={k: v for k, v in F["volume_m3"].items() if isinstance(v, float)}, co2=PARAMS["co2"], seed=SEED))
    if "--no-results" not in sys.argv:
        R = lambda n: json.loads((ROOT / f"results/{n}.json").read_text(encoding="utf-8")); base = R("base"); c = R("co2")
        air = {k: dict(n=len(x), closed=float(np.mean([y["closed"] > 1000 for y in x])), open=float(np.mean([y["open"] > 1000 for y in x])), q90=float(np.percentile([y["q_min"] for y in x], 90))) for k in ("amphi", "classroom", "computer_lab", "science_lab") for x in [[y for y in c["rooms"] if y["kind"] == k]]}
        save("results", rounded(dict(base={d: {k: base[d][k] for k in ("kpi", "present", "occ", "door", "moves", "lunch", "agronomy", "links")} for d in base}, scenarios=R("scenarios"), sensitivity=R("sensitivity"), early=R("early"), kiosk=R("kiosk"), validation=R("validation"), jmt=R("jmt"),
                                     brief={k: R("brief")[k] for k in ("kpi", "present", "queue", "occ")} | dict(study=R("brief_study")), reconstruction=R("reconstruction"), air=air), 4))
        rows = []
        def walk(node, path, src, why):
            if isinstance(node, dict):
                src, why = node.get("source", src), node.get("why", why)
                for k, v in node.items():
                    if k not in ("source", "why"): walk(v, path if k == "value" else path + [str(k)], src, why)
            else: rows.append([" / ".join(path).replace("_", " "), json.dumps(node) if isinstance(node, list) else str(node), src or "default", why or ""])
        for k in PARAMS: walk(PARAMS[k], [k], None, None)
        save("inputs", rows)
    half = T.best_half(); cases = [("Sun", 0, {}), ("Thu", 1, {}), ("Mon", 0, dict(shift=15, shifted=half)), ("Tue", 2, dict(keep_rooms=True)), ("Wed", 0, dict(scale=1.2, early=10.0, date="2026-12-20")), ("Sun", 3, dict(sellers=1, kiosk=.25, agronomy=900))]
    save("reference", [dict(day=d, k=k, over=o, kpi=r["kpi"], present=r["present"][::15].tolist(), garden=r["occupancy"]["garden"][::15].tolist(), links={n: float(x.sum()) for n, x in r["links"].items()}) for d, k, o in cases for r in [M.simulate_day(d, SEED, k, over=o)]])
    print({p.name: f"{p.stat().st_size / 1000:.0f} kB" for p in OUT.glob("*.json")})


if __name__ == "__main__": main()
