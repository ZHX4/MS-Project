"""Build the JMT models of the three services, run them with JMT's simulator and compare with theory and SimPy.

python jmt/run_jmt.py path/to/JMT.jar     (JMT is free: https://jmt.sourceforge.net, needs Java)
The .jsimg files open directly in JSIMgraph.
"""
import json, subprocess, sys, tempfile
import xml.etree.ElementTree as ET
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from faculty_sim import queues
from faculty_sim.config import PARAMS, ROOT

S, HERE, SEED = PARAMS["services"], ROOT / "jmt", 23
NS = "jmt.engine.NetStrategies."
MODELS = {"cafeteria": dict(lam=S["cafeteria"]["rate_peak"], mean=S["cafeteria"]["mean_service"], c=S["cafeteria"]["counters"], size=-1),
          "printer": dict(lam=S["printer"]["rate"], mean=S["printer"]["mean_service"], c=1, size=S["printer"]["K"]),
          "computers_30": dict(lam=S["free_labs"]["rate"], mean=S["free_labs"]["mean_session"], c=30, size=30)}


def expo(rate):
    return f'''<parameter array="true" classPath="{NS}ServiceStrategy" name="ServiceStrategy"><refClass>Students</refClass>
<subParameter classPath="{NS}ServiceStrategies.ServiceTimeStrategy" name="ServiceTimeStrategy"><subParameter classPath="jmt.engine.random.Exponential" name="Exponential"/>
<subParameter classPath="jmt.engine.random.ExponentialPar" name="distrPar"><subParameter classPath="java.lang.Double" name="lambda"><value>{rate!r}</value></subParameter></subParameter></subParameter></parameter>'''


ROUTER = f'''<section className="Router"><parameter array="true" classPath="{NS}RoutingStrategy" name="RoutingStrategy"><refClass>Students</refClass>
<subParameter classPath="{NS}RoutingStrategies.RandomStrategy" name="Random"/></parameter></section>'''


def model(name, lam, mean, c, size):
    measures = {"Queue Time": "", "Utilization": "", "Throughput": "", "Number of Customers": ""} | ({"Drop Rate": ""} if size > 0 else {})
    ms = "\n".join(f'<measure alpha="0.05" name="{name}_Students_{m}" nodeType="station" precision="0.02" referenceNode="{name}" referenceUserClass="Students" type="{m}" verbose="false"/>' for m in measures)
    pos = "".join(f'<station name="{n}"><position rotate="false" x="{x}" y="120.0"/></station>' for n, x in (("Entrance", 80.0), (name, 260.0), ("Exit", 440.0)))
    return f'''<?xml version="1.0" encoding="ISO-8859-1" standalone="no"?>
<archive xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" name="{name}.jsimg" timestamp="" xsi:noNamespaceSchemaLocation="Archive.xsd">
<sim disableStatisticStop="false" logDecimalSeparator="." logDelimiter="," logPath="" logReplaceMode="0" maxSamples="5000000" name="{name}.jsimg" polling="1.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="SIMmodeldefinition.xsd">
<userClass name="Students" priority="0" referenceSource="Entrance" type="open"/>
<node name="Entrance"><section className="RandomSource">{expo(lam)}</section><section className="ServiceTunnel"/>{ROUTER}</node>
<node name="{name}"><section className="Queue"><parameter classPath="java.lang.Integer" name="size"><value>{size}</value></parameter>
<parameter array="true" classPath="java.lang.String" name="dropStrategies"><refClass>Students</refClass><subParameter classPath="java.lang.String" name="dropStrategy"><value>drop</value></subParameter></parameter>
<parameter classPath="{NS}QueueGetStrategies.FCFSstrategy" name="FCFSstrategy"/>
<parameter array="true" classPath="{NS}QueuePutStrategy" name="QueuePutStrategy"><refClass>Students</refClass><subParameter classPath="{NS}QueuePutStrategies.TailStrategy" name="TailStrategy"/></parameter></section>
<section className="Server"><parameter classPath="java.lang.Integer" name="maxJobs"><value>{c}</value></parameter>
<parameter array="true" classPath="java.lang.Integer" name="numberOfVisits"><refClass>Students</refClass><subParameter classPath="java.lang.Integer" name="numberOfVisits"><value>1</value></subParameter></parameter>
{expo(1 / mean)}</section>{ROUTER}</node>
<node name="Exit"><section className="JobSink"/></node>
{ms}
<connection source="Entrance" target="{name}"/><connection source="{name}" target="Exit"/>
</sim>
<jmodel xsi:noNamespaceSchemaLocation="JModelGUI.xsd"><userClass color="#FF257DE0" name="Students"/>{pos}</jmodel>
</archive>
'''


def run(jar, path):
    p = subprocess.run(["java", "-Djava.awt.headless=true", "-cp", str(jar), "jmt.commandline.Jmt", "sim", str(path), "-seed", str(SEED), "-maxtime", "120"], capture_output=True, text=True)
    out = Path(str(path) + "-result.jsim")
    if not out.exists(): sys.exit(f"JMT produced no result for {path.name}:\n{p.stdout}\n{p.stderr}")
    return {m.get("type"): dict(mean=float(m.get("meanValue")), lower=float(m.get("lowerLimit")), upper=float(m.get("upperLimit")), samples=int(m.get("analyzedSamples")), ok=m.get("successful") == "true") for m in ET.parse(out).getroot().iter("measure")}


def theory(name, lam, mean, c, size):
    if name == "cafeteria": z = queues.mmc(lam, 1 / mean, c); return {"Queue Time": z["Wq"], "Utilization": z["rho"], "Throughput": lam, "Number of Customers": z["L"]}
    if name == "printer": z = queues.mm1k(lam, 1 / mean, size); return {"Queue Time": z["Wq"], "Utilization": z["utilisation"], "Throughput": z["throughput"], "Number of Customers": z["L"], "Drop Rate": lam * z["p_loss"]}
    b = queues.erlang_b(lam * mean, c); x = lam * (1 - b); return {"Queue Time": 0.0, "Utilization": x * mean / c, "Throughput": x, "Number of Customers": x * mean, "Drop Rate": lam * b}


if __name__ == "__main__":
    from concurrent.futures import ThreadPoolExecutor
    for n, m in MODELS.items(): (HERE / f"{n}.jsimg").write_text(model(n, **m), encoding="latin-1")
    if len(sys.argv) < 2: sys.exit("Models written. Give the path of JMT.jar to run them.")
    jar = Path(sys.argv[1]).resolve()
    with tempfile.TemporaryDirectory() as d, ThreadPoolExecutor() as ex:
        for n in MODELS: (Path(d) / f"{n}.jsimg").write_text((HERE / f"{n}.jsimg").read_text(encoding="latin-1"), encoding="latin-1")
        R = dict(zip(MODELS, ex.map(lambda n: run(jar, Path(d) / f"{n}.jsimg"), MODELS)))
    out = {n: {k: dict(v, theory=theory(n, **MODELS[n]).get(k)) for k, v in r.items()} for n, r in R.items()}
    (ROOT / "results/jmt.json").write_text(json.dumps(out, indent=1) + "\n")
    for n, r in out.items():
        for k, v in r.items(): print(f"{n:13} {k:20} theory {v['theory']:.4f}  JMT {v['mean']:.4f} [{v['lower']:.4f}, {v['upper']:.4f}]  n={v['samples']}")
