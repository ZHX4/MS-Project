# Simulating the Faculty

[![tests](https://github.com/ZHX4/MS-Project/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/ZHX4/MS-Project/actions/workflows/tests.yml)
![Python 3.12+](https://img.shields.io/badge/Python-3.12%2B-3776ab)
![TypeScript](https://img.shields.io/badge/TypeScript-three.js-3178c6)

**One working day at the Faculty of Sciences, Université Ferhat Abbas Sétif 1.** 7,379 students follow the official 2026–27 timetables through the real building. The study shows where it gets crowded, how the air changes in 113 rooms, and what a small change of the timetable would improve.

![The 3D faculty at the start of a class](report/figures/site_entrance.jpg)

[**Open the 3D simulation**](https://zhx4.github.io/MS-Project/) | [**Report**](report/report.pdf) | [**Paper**](paper/paper.pdf) | [**Slides**](slides/slides.pdf) | [**How it works**](docs/how_it_works.md) | [**Team**](docs/team.md)

## Main results

The timetable has six slots and no break between them, so the whole faculty moves at the same minute.

| Question | Answer |
|---|---|
| How many students are present? | Up to 4,950, on Tuesday |
| Where is it crowded? | 1,358 people take the corridor from the hall to blocks B and C within ten minutes on Sunday |
| What helps most? | Starting half of the classes 15 minutes later: 24 to 40% fewer people in that corridor, depending on the day |
| What does it cost? | 3.9% of the weekly room bookings must move to another room |
| Is the air acceptable? | Not with closed windows: 99% of the sessions end above 1,000 ppm of CO₂ |
| Is the program correct? | 9 of 9 exact values from queueing theory are inside its 95% confidence intervals |

![Change from the base case in each scenario](report/figures/scenarios.png)

Nothing was measured on campus. Attendance and habits are assumptions, and attendance is the one that matters most. See [Data and limits](#data-and-limits).

## Quick start

**See the simulation.** [Open it in the browser](https://zhx4.github.io/MS-Project/), on a computer rather than a phone. To use it offline, download the repository (*Code*, then *Download ZIP*), extract it, and open `site/index.html` in a recent Chrome, Edge or Firefox. On Windows, double-click `run_demo.bat`. It needs no installation and no internet.

**Run the study.** Python 3.12 or newer.

| | Windows | Linux, macOS |
|---|---|---|
| Install, once | `setup.bat` | `make setup` |
| Run the tests | `reproduce.bat test` | `make test` |
| Recompute all results, figures and tables | `reproduce.bat` | `make data results figures` |
| Open the 3D website | `run_demo.bat` | `make demo` |
| Rebuild the website (Node.js 22) | | `make site` |
| Rebuild the PDFs (LaTeX) | | `make docs` |

The full computation takes 15 to 20 minutes on four cores. The seeds are fixed, so the numbers are always the same. `make test` also runs the website tests, after `npm ci` in `web/`.

## How it is built

One simulator runs two faculties:

- **Model B** is the small default faculty of the project brief, with a cafeteria, a library, a printer and free computers. It is compared with exact formulas and with a second tool, [JMT](https://jmt.sourceforge.net).
- **Model D** is the real faculty. Each student follows the timetable of a group, walks through corridors and stairs, rests in the garden, prays, or goes out for lunch.

| Method | Module in `src/faculty_sim` |
|---|---|
| Random numbers (own generator, three tests) and variates | `rng.py`, `variates.py` |
| Markov chain, queues, Petri net | `markov.py`, `queues.py`, `petri.py` |
| Discrete-event simulation with SimPy | `model.py`, `building.py`, `timetable.py` |
| CO₂ in each room (exact, Euler, Runge–Kutta) | `co2.py` |
| Confidence intervals, warm-up, goodness of fit | `analysis.py` |

The 3D website runs the same simulator, rewritten in TypeScript. Automatic tests check that both programs give the same numbers.

![Garden level at a change of class](report/figures/site_floor.jpg)

## Repository

```
├── data/        official headcounts, cleaned timetables, building, parameters with their origin
├── src/         the simulator (Python package faculty_sim)
├── scripts/     reads the data, runs the experiments, draws figures and tables
├── results/     every result, written before any figure is drawn
├── tests/       tests of the simulator
├── jmt/         the same queues for JMT
├── web/         source of the 3D website and its tests
├── site/        the website, built into one file
├── docs/        notes on the code, data check, team
├── report/      report (LaTeX and PDF), figures and tables
├── paper/       research paper
└── slides/      presentation
```

<details>
<summary><b>Where each result comes from</b></summary>

| In the report | Data | Script |
|---|---|---|
| Presence, occupation, walks, doors, base table | `results/base.json`, `brief.json` | `scripts/run_all.py` |
| Scenarios, rooms, closed labs, sensitivity, kiosk, early ends | `results/scenarios.json`, `sensitivity.json`, `kiosk.json`, `early.json` | `scripts/run_all.py` |
| Scenarios and sensitivity of the brief's faculty | `results/brief_study.json` | `scripts/run_all.py` |
| Fits, random number tests | `results/inputs.json` | `scripts/run_all.py` |
| Queues, Markov chain, Petri net | `results/analytical.json` | `scripts/run_all.py` |
| Validation, warm-up | `results/validation.json`, `welch.json` | `scripts/run_all.py` |
| Reconstruction test | `results/reconstruction.json` | `scripts/run_all.py` |
| CO₂ | `results/co2.json` | `scripts/run_all.py` |
| JMT comparison | `results/jmt.json` | `jmt/run_jmt.py JMT.jar` (needs Java and JMT) |
| Second reading of six timetables | printed | `scripts/check_timetables.py` (needs the PDFs) |
| Every figure | all of the above | `scripts/make_figures.py` |
| Every table, and the computed numbers in the text | all of the above | `scripts/make_tables.py` |

</details>

## Data and limits

Every input is in [`data/params.yaml`](data/params.yaml) with its origin: official, default value of the brief, reported by the team, published, estimated or assumed.

- **Official:** the headcounts (57 programmes, 217 groups) and 13 timetable documents, with 2,050 weekly sessions. The timetable PDFs contain teachers' names, so they are not in this repository; [`timetable_sources.csv`](data/raw/timetable_sources.csv) has the links.
- **Rebuilt:** the timetables of L2 and L3 Systèmes Informatiques were not published (12.5% of the students). They are replaced by 30 random timetables that respect the known rules. Tested on eight known programmes, the error on the whole faculty is 1.9 to 5.0%. To use the real ones, add their sessions to `data/clean/sessions.csv` with the codes `L2-SI` and `L3-SI`.
- **Assumed:** attendance, lunch, prayer and kiosk habits, room sizes. Empty sheets for real measurements are in [`data/measurements`](data/measurements).
- **3D model:** the outline, the blocks and the floors are real. The places of rooms, stairs and doors follow drawings by the team; heights, furniture and trees are drawn by eye. The people are invented.

## Team

Abed Zakaria Seif Alislem ([@ZHX4](https://github.com/ZHX4)), Bachtouti Faouzi, Derguine Hachem ([@hachederguin](https://github.com/hachederguin)), Tali Abdelwadoud ([@Wadiou](https://github.com/Wadiou)).
Supervisor: Dr. Ghizlane Khababa.

Modeling and Simulation course project, Department of Computer Science, Université Ferhat Abbas Sétif 1, 2026–2027. [Who is responsible for what](docs/team.md).

## Credits

- Building outline: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL.
- Bodies and most clothes of the 3D people: [MakeHuman](http://www.makehumancommunity.org), public domain (CC0). Details in [`scripts/people`](scripts/people).
- Libraries: SimPy, NumPy, SciPy, pandas, Matplotlib, pdfplumber, three.js.
- AI tools: Claude Code (Anthropic) wrote the code and the first drafts of the documents. The declaration is in Appendix C of the report.
