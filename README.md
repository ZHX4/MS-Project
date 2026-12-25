# Simulating the Faculty

A simulation of the Faculty of Sciences, Université Ferhat Abbas Sétif 1, for one working day: 7,379 students follow the official 2026–27 timetables, rest in the garden, go out for lunch, walk from room to room, and fill 113 rooms whose CO₂ is computed. A second, small faculty with the default values of the project brief (cafeteria, library, printer, free computers) checks the program against theory.

Modeling and Simulation course project, supervised by Dr. Ghizlane Khababa.
Team: Abed Zakaria Seif Alislem, Bachtouti Faouzi, Derguine Hachem, Tali Abdelwadoud.

| Read | File |
|---|---|
| Report | `report/report.pdf` |
| Paper | `paper/paper.pdf` |
| Slides | `slides/slides.pdf` |
| Notes on every part of the code | `docs/how_it_works.md` |

## Run it

| | Windows | Linux, macOS |
|---|---|---|
| Install, once, with internet | `setup.bat` | `make setup` |
| Dashboard, offline | `run_demo.bat` | `make demo` |
| Tests | `reproduce.bat test` | `make test` |
| All results, figures and tables | `reproduce.bat` | `make all` |

Python 3.12 or newer. The dashboard uses the stored results in `results/`, so it opens at once. The full reproduction takes about six minutes on four cores. Seeds are fixed (`SEED = 20262027`), so the numbers are always the same.

The PDFs need a LaTeX distribution (MiKTeX or TeX Live): run `latexmk -pdf report.tex` in `report/`, and the same in `paper/` and `slides/`.

## Where each result comes from

| In the report | Data | Script |
|---|---|---|
| Presence, occupation, walks, doors, base table | `results/base.json`, `brief.json` | `scripts/run_all.py` |
| Scenarios, rooms, closed labs, sensitivity, kiosk, early ends | `results/scenarios.json`, `sensitivity.json`, `kiosk.json`, `early.json` | `scripts/run_all.py` |
| Fits, random number tests | `results/inputs.json` | `scripts/run_all.py` |
| Queues, Markov chain, Petri net | `results/analytical.json` | `scripts/run_all.py` |
| Validation, warm-up | `results/validation.json`, `welch.json` | `scripts/run_all.py` |
| Reconstruction test | `results/reconstruction.json` | `scripts/run_all.py` |
| CO₂ | `results/co2.json` | `scripts/run_all.py` |
| JMT comparison | `results/jmt.json` | `jmt/run_jmt.py JMT.jar` (needs Java and [JMT](https://jmt.sourceforge.net)) |
| Every figure | all of the above | `scripts/make_figures.py` |
| Every table, and every number in the text | all of the above | `scripts/make_tables.py` |

## Structure

```
data/params.yaml     every input, with its origin: official, default (brief), reported by the team, or assumed
data/faculty_outline.json  outline of the building (© OpenStreetMap contributors, ODbL) and garden
data/raw, manual     official Excel file, links to the timetables, transcriptions
data/clean           sessions, rooms, programmes, reconstructed timetables
data/measurements    empty sheets for real measurements
src/faculty_sim      rng, variates, markov, queues, petri, co2, timetable, model, analysis
scripts              read the data, run the experiments, draw figures and tables
app                  dashboard
jmt                  the same queues for JMT
tests                automatic tests
```

## What is not official

- Nothing was measured on campus. Attendance, lunch and kiosk habits and room sizes are assumptions, listed in `data/params.yaml`. The services that exist this semester are reported by the team: the library is closed and there is no cafeteria.
- The timetables of L2 and L3 Systèmes Informatiques were not published. They are replaced by 30 random timetables. To use the real ones, add their sessions to `data/clean/sessions.csv` with the codes `L2-SI` and `L3-SI`; they replace the reconstruction.
- The timetable PDFs contain teachers' names and are not in this repository. `data/raw/timetable_sources.csv` has the links.

## AI tools

Claude Code (Anthropic) was used to write the code and to draft the documents. See the last appendix of the report.
