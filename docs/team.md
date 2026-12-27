# Team and responsibilities

Each member is responsible for one part of the study and presents it. The hours are in the logbook, Appendix A of the [report](../report/report.pdf).

| Member | Responsible for | Report sections | Main files | Slides |
|---|---|---|---|---|
| Derguine Hachem | Headcounts and timetables, building, state machines, assumptions, missing timetables | 1, 2 | `scripts/parse_timetables.py`, `scripts/check_data.py`, `scripts/reconstruct_si.py`, `data/` | 1–5 |
| Tali Abdelwadoud | Fitted laws, arrival rate, Markov chain, queues, operational laws, Petri net | 3, 4 | `markov.py`, `queues.py`, `petri.py` | 6–8 |
| Bachtouti Faouzi | Random numbers, simulator, verification, validation, JMT, 3D website, live demonstration | 5.1–5.5, 6, 8.1 | `rng.py`, `variates.py`, `model.py`, `jmt/`, `web/` | 9–11 |
| Abed Zakaria Seif Alislem (coordinator) | CO₂ model, replications, scenarios, sensitivity, recommendations; report, paper and slides | 5.6, 7, 8.2, 9 | `co2.py`, `analysis.py`, `timetable.py`, `scripts/run_all.py` | 12–17 |

The Python modules are in `src/faculty_sim/`. The notes on each of them are in [how_it_works.md](how_it_works.md).

An AI assistant wrote the code and the first drafts; see Appendix C of the report.
