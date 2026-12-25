"""Offline dashboard: streamlit run app/app.py"""
import json, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]; sys.path.insert(0, str(ROOT / "src"))
import numpy as np, pandas as pd, plotly.graph_objects as go, streamlit as st, yaml
from faculty_sim import analysis as A, co2, model as M, queues, timetable as T
from faculty_sim.config import PARAMS

BLUE, ORANGE, AQUA, INK, SOFT, GRID = "#257de0", "#f47230", "#00b894", "#14283d", "#5b6f84", "#e3eaf1"
DAY = dict(Sun="Sunday", Mon="Monday", Tue="Tuesday", Wed="Wednesday", Thu="Thursday")
KIND = dict(amphi="Amphitheatre", classroom="Classroom", computer_lab="Computer lab", science_lab="Science lab")
KPI = {"moves10": ("Walks between places in the busiest 10 minutes", 1), "door10": ("People through the doors in the busiest 10 minutes", 1), "peak_present": ("Most students in the faculty at once", 1),
       "garden_peak": ("Most students in the garden at once", 1), "kiosk_wait": ("Mean wait at the kiosk (min)", 1)}
WHOLE = lambda q: q != "kiosk_wait"
SEED = 20262027
st.set_page_config("Simulating the Faculty", layout="wide")
st.markdown("""<style>.block-container{padding-top:3.6rem;max-width:1320px}h1{font-size:1.9rem!important;font-weight:600!important;padding:.2rem 0 .3rem!important}h2,h3{font-weight:600!important}p{max-width:78ch}</style>""", unsafe_allow_html=True)


@st.cache_data
def res(name): return json.loads((ROOT / f"results/{name}.json").read_text(encoding="utf-8"))


def chart(f, h=360, x="", y="", **k):
    f.update_layout(height=h, margin=dict(l=10, r=10, t=30, b=10), plot_bgcolor="#fff", paper_bgcolor="#fff", font=dict(color=INK, size=14, family="Bahnschrift, Segoe UI, DejaVu Sans, sans-serif"), legend=dict(orientation="h", y=1.12, x=0), hoverlabel=dict(bgcolor="#fff"), **k)
    f.update_xaxes(title=x, gridcolor=GRID, zeroline=False); f.update_yaxes(title=y, gridcolor=GRID, zeroline=False)
    st.plotly_chart(f, width="stretch", config=dict(displayModeBar=False))


def hours(f): f.update_xaxes(tickvals=list(range(480, 1081, 60)), ticktext=[f"{h}:00" for h in range(8, 19)])


@st.cache_data
def map_data():
    base, load = res("base"), T.room_load(T.build_groups(0)); F = PARAMS["faculty"]; rooms = []
    for r in sorted({k[0] for k in load}, key=lambda r: (len(r), r)):
        k = T.kind(r)
        if k not in KIND: continue
        ld = {d: [round(load.get((r, d, s), 0), 1) for s in range(1, 7)] for d in DAY}
        ppm = {n: {d: [int(v) for v in co2.day_profile(ld[d], q, V=F["volume_m3"][k])[1]] for d in DAY} for n, q in (("closed", PARAMS["co2"]["q_closed"]), ("open", PARAMS["co2"]["q_open"]))}
        rooms.append(dict(label=r, kind=k, seats=F["seats"][k], load=ld, **ppm))
    occ = {d: {p: [round(v) for v in x] for p, x in base[d]["occ"].items()} for d in DAY}
    return json.dumps(dict(rooms=rooms, occ=occ, present={d: [round(v) for v in base[d]["present"]] for d in DAY}, lunch={d: [round(v) for v in base[d]["lunch"]] for d in DAY}, plan=json.loads((ROOT / "data/faculty_outline.json").read_text(encoding="utf-8"))), separators=(",", ":"))


def page_map():
    st.title("One day at the Faculty of Sciences")
    st.iframe((ROOT / "app/map.html").read_text(encoding="utf-8").replace("__DATA__", map_data()), height=900)
    st.caption("Average of 30 simulated days. Classes follow the official 2026–27 timetable, except L2 and L3 Systèmes Informatiques, whose timetables are not published and were reconstructed. "
               "Building outline: © OpenStreetMap contributors. The place of each room inside a block is only a drawing, and attendance, seats, lunch and kiosk habits are assumptions. Dots show net movements between places.")


@st.cache_data(show_spinner=False)
def one_day(day, k, over):
    r = M.simulate_day(day, SEED, k, over=dict(over)); return dict(kpi=r["kpi"], present=r["present"], moves=np.add.reduceat(r["moves"], np.arange(0, M.N_MIN, 5)))


def page_try():
    st.title("Change the faculty and simulate it")
    st.write("Both cases use the same random numbers, so the difference comes from your change and not from luck.")
    with st.form("f"):
        a, b, c = st.columns(3)
        day = a.selectbox("Day", list(DAY), format_func=DAY.get); scale = a.slider("Students (%)", 80, 130, 100, 5)
        shift = b.select_slider("Later start for half of the students (min)", [0, 15, 30, 45], value=15); lunch = b.slider("Students who go out to eat in a free lunch slot (%)", 20, 100, 60, 10)
        sellers = c.slider("Sellers at the kiosk", 1, 4, 2); share = c.slider("Students who buy at the kiosk (%)", 5, 25, 15, 5)
        a, b = st.columns([1, 3]); reps = a.number_input("Simulated days", 3, 20, 5); b.write(""); keep = b.checkbox("Reassign classrooms so that groups keep their room between two classes"); go_ = b.form_submit_button("Simulate", type="primary")
    if go_: st.session_state.run = (day, scale, shift, lunch, sellers, share, keep, int(reps))
    if "run" not in st.session_state: st.info("Move the sliders, then choose Simulate. Each simulated day takes about one second."); return
    day, scale, shift, lunch, sellers, share, keep, reps = st.session_state.run
    over = tuple(dict(scale=scale / 100, shift=shift, shifted=T.best_half() if shift else (), lunch=lunch / 100, sellers=sellers, kiosk=share / 100, keep_rooms=keep).items())
    bar, X, Y = st.progress(0.0, "Simulating"), [], []
    for k in range(reps):
        X.append(one_day(day, k, ())); bar.progress((2 * k + 1) / 2 / reps, f"Simulating day {k + 1} of {reps}"); Y.append(one_day(day, k, over)); bar.progress((k + 1) / reps, f"Simulating day {k + 1} of {reps}")
    bar.empty(); rows = []
    for q, (n, m) in KPI.items():
        d, h = A.ci([(y["kpi"][q] - x["kpi"][q]) * m for x, y in zip(X, Y)]); f = "{:,.0f}" if WHOLE(q) else "{:.1f}"
        rows.append({"Measure": n, "Today": f.format(np.mean([x["kpi"][q] for x in X]) * m), "With your change": f.format(np.mean([y["kpi"][q] for y in Y]) * m),
                     "Difference (95% CI)": ("{:+,.0f} ± {:,.0f}" if WHOLE(q) else "{:+.2f} ± {:.2f}").format(d, h), "Conclusion": "No clear effect" if abs(d) <= h or (d == 0 and h == 0) else "Higher" if d > 0 else "Lower"})
    st.subheader(DAY[day]); st.dataframe(pd.DataFrame(rows), hide_index=True, width="stretch"); st.caption("The kiosk wait depends on two guesses, the number of sellers and of customers. Do not read it as a prediction.")
    l, r = st.columns(2)
    for col, title, key, t in ((l, "Students in the faculty", "present", np.arange(M.N_MIN) + M.START), (r, "Walks between places, per 5 minutes", "moves", np.arange(M.START, M.END + 1, 5))):
        with col:
            st.markdown(f"**{title}**"); f = go.Figure()
            for n, Z, c in (("Today", X, "#9fb0c1"), ("With your change", Y, BLUE)): f.add_scatter(x=t, y=np.mean([z[key] for z in Z], 0), name=n, line=dict(color=c, width=2.5), hovertemplate="%{y:,.0f}")
            hours(f); chart(f, 300, hovermode="x unified")


def page_results():
    st.title("What reduces the crowding?")
    s = res("scenarios"); a, b = st.columns(2); day = a.radio("Day", list(DAY), format_func=DAY.get, horizontal=True); q = b.selectbox("Measure", list(KPI), format_func=lambda k: KPI[k][0])
    D = s["days"][day]; names = [n for n in D if n != "Base"][::-1]; v = np.array([D[n]["diff"][q] for n in names])
    f = go.Figure(go.Scatter(x=v[:, 0], y=names, mode="markers", marker=dict(size=11, color=BLUE), error_x=dict(array=v[:, 1], color=BLUE, thickness=2), hovertemplate="%{y}: %{x:+,.2f} ± %{error_x.array:,.2f}<extra></extra>")); f.add_vline(x=0, line=dict(color=INK, width=1))
    chart(f, 340, "Difference from today, 95% confidence interval, 20 paired days")
    with st.expander("Table of the scenarios"): st.dataframe(pd.DataFrame([{"Scenario": n, "Mean": round(D[n]["kpi"][q][0], 2), "± 95%": round(D[n]["kpi"][q][1], 2), "Difference": None if n == "Base" else round(D[n]["diff"][q][0], 2)} for n in D]), hide_index=True)
    st.subheader(f"Walks and doors during the day, {DAY[day]}"); f = go.Figure(); B = res("base")[day]; t = list(range(450, 1081, 5))
    for k, n, col in (("moves", "Walks between places", BLUE), ("door", "People through the doors", ORANGE)): f.add_scatter(x=t, y=B[k], name=n, line=dict(color=col, width=2.5), hovertemplate="%{y:,.0f}")
    hours(f); chart(f, 280, y="People per 5 minutes", hovermode="x unified"); st.caption("Average of 30 simulated days. The timetable has no break between two slots, so everybody moves at the same minute.")
    l, r = st.columns(2)
    with l:
        st.subheader("If computer labs close"); L = s["rooms"]["labs"]; n = list(L); f = go.Figure()
        f.add_bar(x=n, y=[L[i][1] for i in n], name="Moved to a free lab in the same slot", marker_color=BLUE); f.add_bar(x=n, y=[L[i][0] - L[i][1] for i in n], name="Without a lab", marker_color=ORANGE); chart(f, 330, "Labs closed, the busiest first", "Weekly sessions", barmode="stack")
    with r:
        st.subheader("Which assumptions matter? (Sunday)"); z = res("sensitivity"); b0 = z["base"][q]
        it = sorted(((n, x["0.8"][q] - b0, x["1.2"][q] - b0) for n, x in z.items() if n != "base"), key=lambda x: abs(x[1] - x[2])); f = go.Figure()
        for i, n, col in ((1, "Input −20%", AQUA), (2, "Input +20%", ORANGE)): f.add_bar(y=[x[0] for x in it], x=[x[i] for x in it], orientation="h", name=n, marker_color=col)
        f.add_vline(x=0, line=dict(color=INK, width=1)); chart(f, 330, "Change of the measure", barmode="overlay", bargap=.4)
    st.subheader("The kiosk: what we cannot know yet"); K = res("kiosk"); st.write("Mean wait in minutes on a Sunday, for each guess of the number of sellers and of the share of students who buy something (half a minute per sale).")
    st.dataframe(pd.DataFrame([{"Students who buy": f"{float(p):.0%}", **{f"{c} seller" + ("s" if c != "1" else ""): f"{x['kiosk_wait'][0]:.1f}" for c, x in v.items()}} for p, v in K.items()]), hide_index=True)


def page_air():
    st.title("Is the air good enough?")
    l, r = st.columns([1, 2])
    with l: n = st.slider("Students in the room", 5, 120, 40); q = st.slider("Ventilation (m³ per hour)", 50, 4000, 500, 50); v = st.slider("Room volume (m³)", 100, 3000, 200, 50); need = co2.min_ventilation(n, V=v); st.markdown(f"**{need:,.0f} m³/h** keeps this room at or below 1000 ppm for a 90-minute class.")
    with r:
        h = np.linspace(0, 1.5, 91); y = co2.exact(n, q, h, V=v); f = go.Figure(go.Scatter(x=h * 60, y=y, line=dict(color=BLUE, width=3), hovertemplate="%{x:.0f} min: %{y:,.0f} ppm<extra></extra>")); f.add_hline(y=1000, line=dict(color=INK, dash="dash", width=1), annotation_text="1000 ppm"); f.update_yaxes(range=[400, max(1200, y.max() * 1.08)]); chart(f, 330, "Minutes since the class started", "CO₂ (ppm)")
    st.subheader("Every room of the week"); a, b = st.columns(2); k = a.selectbox("Rooms", list(KIND), index=1, format_func=lambda x: KIND[x] + "s"); w = b.radio("Windows", ["closed", "open"], format_func=dict(closed="Closed (100 m³/h)", open="Ventilated (1500 m³/h)").get, horizontal=True)
    d = pd.DataFrame(res("co2")["rooms"]); d = d[d.kind == k]; p = d.pivot_table(index="room", columns=["day", "slot"], values=w).reindex(columns=pd.MultiIndex.from_product([DAY, range(1, 7)])); p = p.loc[sorted(p.index, key=lambda x: (len(x), x))]
    x = [f"{DAY[a]} {M.SLOTS[s][0] // 60}:{M.SLOTS[s][0] % 60:02d}" for a, s in p.columns]
    f = go.Figure(go.Heatmap(z=p.values, x=x, y=p.index, xgap=2, ygap=2, zmin=420, zmax=4000, colorscale=[[0, "#eef7f2"], [.16, "#cfe6d9"], [.162, "#fddec8"], [1, "#cc4814"]], colorbar=dict(title="ppm", tickvals=[1000, 2000, 3000, 4000]), hovertemplate="%{y}, %{x}: %{z:,.0f} ppm<extra></extra>", hoverongaps=False)); f.update_yaxes(type="category", autorange="reversed"); f.update_xaxes(tickangle=-60)
    chart(f, max(330, 17 * len(p) + 150)); st.caption("CO₂ at the end of each class that starts with fresh air. Volumes are assumed: 200 m³, 2400 m³ for an amphitheatre. An empty cell is a free room.")


def page_theory():
    st.title("Does the simulator agree with theory?")
    st.write("This page uses the default faculty of the project brief, which has a cafeteria and a printer. The real faculty has neither in the model.")
    v = res("validation"); N = {"mm3.Wq": "Cafeteria: mean wait (min)", "mm3.p_wait": "Cafeteria: probability of waiting", "mm3.rho": "Cafeteria: utilisation", "mm3.Lq": "Cafeteria: people in the queue", "mm1k.loss": "Printer: share of jobs refused", "mm1k.Wq": "Printer: mean wait (min)", "mm1k.util": "Printer: utilisation", "mm1k.X": "Printer: jobs per minute", "erlang.loss": "30 computers: share of students refused"}
    st.write(f"{sum(x['inside'] for x in v.values())} of {len(v)} exact values lie inside the simulated 95% confidence interval (30 replications).")
    st.dataframe(pd.DataFrame([{"Measure": N[k], "Theory": f"{x['theory']:.4f}", "Simulation": f"{x['mean']:.4f} ± {x['hw']:.4f}", "Agree": "Yes" if x["inside"] else "No"} for k, x in v.items()]), hide_index=True, width="stretch")
    if (ROOT / "results/jmt.json").exists():
        with st.expander("Third opinion: the same queues in JMT, the simulator of Politecnico di Milano"):
            names = dict(cafeteria="Cafeteria", printer="Printer", computers_30="30 computers"); unit = {"Queue Time": "mean wait (min)", "Utilization": "utilisation", "Throughput": "customers per minute", "Number of Customers": "people waiting or served", "Drop Rate": "refused per minute"}
            st.dataframe(pd.DataFrame([{"Measure": f"{names[n]}: {unit[k]}", "Theory": f"{x['theory']:.4f}", "JMT, 95% interval": f"{x['lower']:.4f} to {x['upper']:.4f}"} for n, r in res("jmt").items() for k, x in r.items()]), hide_index=True, width="stretch")
    a, b, c = st.columns(3)
    with a:
        st.subheader("Cafeteria, M/M/c"); lam = st.slider("Customers per minute", .5, 4.0, 2.0, .1); s = st.slider("Counters", 1, 8, 3)
        if lam * 1.2 >= s: st.warning("The queue grows without limit. Add a counter.")
        else: z = queues.mmc(lam, 1 / 1.2, s); st.metric("Mean wait", f"{z['Wq']:.2f} min"); st.metric("Counters busy", f"{z['rho']:.0%}")
    with b: st.subheader("Printer, M/M/1/K"); lam = st.slider("Jobs per minute", .1, .9, .4, .05); K = st.slider("Places K", 1, 30, 10); z = queues.mm1k(lam, .5, K); st.metric("Jobs refused", f"{z['p_loss']:.2%}"); st.metric("Mean wait", f"{z['Wq']:.2f} min")
    with c: st.subheader("Computers, Erlang B"); e = st.slider("Offered load (erlangs)", 5.0, 80.0, 22.5, .5); n = st.slider("Computers", 5, 120, 30); st.metric("Students refused", f"{queues.erlang_b(e, n):.2%}")


def page_inputs():
    st.title("Where every number comes from")
    st.write("Default values come from the project brief, official ones from the faculty's documents. Reported facts come from the team, who study there. Assumed values are ours, with the reason given. Nothing was measured on campus.")
    rows = []
    def walk(node, path, src, why):
        if isinstance(node, dict):
            src, why = node.get("source", src), node.get("why", why); rest = {k: v for k, v in node.items() if k not in ("source", "why")}
            for k, v in rest.items(): walk(v, path if k == "value" else path + [str(k)], src, why)
        else: rows.append({"Input": " / ".join(path).replace("_", " "), "Value": json.dumps(node) if isinstance(node, list) else str(node), "Origin": src or "default", "Reason": why or ""})
    for k in PARAMS: walk(PARAMS[k], [k], None, None)
    d = pd.DataFrame(rows); o = st.multiselect("Origin", sorted(d.Origin.unique()), default=sorted(d.Origin.unique())); st.dataframe(d[d.Origin.isin(o)], hide_index=True, width="stretch", height=420)
    st.subheader("Reconstructed timetables"); st.write("To test the reconstruction, we hid eight known timetables one at a time and rebuilt them from the same information.")
    st.dataframe(pd.DataFrame([{"Hidden programme": x["code"], "Students": x["students"], "Error on this programme": f"{x['mae_slot']:.0%}", "Error on the whole faculty": f"{x['faculty_err']:.1%}"} for x in res("reconstruction")["leave_one_out"]]), hide_index=True)


P = lambda f, t, u: st.Page(f, title=t, url_path=u)
st.navigation([st.Page(page_map, title="Faculty map", default=True), P(page_try, "Try a change", "try"), P(page_results, "Results", "results"), P(page_air, "Air quality", "air"), P(page_theory, "Theory", "theory"), P(page_inputs, "Inputs", "inputs")], position="top").run()
