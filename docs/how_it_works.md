# How it works

Notes for the oral questions. Each part says what the code does, why, and what an examiner may ask.
Every student must be able to explain every part.

## The study in five sentences

1. The same simulator runs a small default faculty (**Model B**, from the brief) and the real faculty (**Model D**, from the timetables).
2. Model B with constant rates is compared with exact formulas, so we know the program is correct.
3. Model D follows 7,379 students through their real timetable, so we can answer the administration's questions.
4. Model D has only what exists this semester: garden, kiosk, prayer rooms, a small library, and 25 rooms borrowed in the agronomy building. The large library is closed, there is no cafeteria, and lunch is eaten outside.
5. The timetable has no break, so thousands of students walk at the same minute, and up to 1,358 take the corridor from the hall to blocks B and C within ten minutes. Starting half of the classes 15 minutes later cuts this by 24 to 40%, depending on the day.

## Data: `scripts/parse_timetables.py`, `check_data.py`, `reconstruct_si.py`

- The 13 PDFs have different layouts. Each has its own reader, which finds the day, slot, room and groups from the position of the words. D03, D05, D07 and D10 (and the lectures of D06) were transcribed into `data/manual/transcribed.txt`.
- **How do you know the reading is right?** `check_timetables.py` reads the six grid documents a second time from the position of the room names only: 1,103 of 1,103 agree. The other seven were compared with the page images line by line. The printed timetables book 20 rooms twice; the list is in `reports/data_check.md`.
- A session is one line: programme, day, slot, type (L, TD, TP), groups, rooms.
- **Why rebuild two timetables?** L2-SI and L3-SI are 12.5% of the students. Leaving them out would lower every result.
- **How?** Sessions are placed at random in free rooms, never two at once for a group, more often in slots that are popular in the real timetables. If one cannot be placed, everything starts again.
- **How do you know it works?** Eight known programmes were hidden and rebuilt. The error on the whole faculty is 2 to 5%. The rebuilt weeks also look like real ones: same number of sessions a day, same free slots (`rhythm`, table in the report).

## Building: `data/building.json`, `building.py`

- The building is a graph. Nodes are the blocks (hall, B and C, A, J, K, D and E, F, garden, agronomy). Edges are corridors and stairs with their length in metres, measured on the OpenStreetMap outline.
- `place_of(room)` gives the block and floor of a room from its name and type. `route(a, b)` gives the shortest way.
- **What do we know, and what did we estimate?** Blocks, floors and services: reported by the team. Outline: OpenStreetMap. Estimates: the walk to agronomy (447 m in a straight line, 600 m on foot), 15 m between two rooms of a floor, 15 m for a floor of stairs.
- **Walking speed?** Normal, mean 1.34 m/s, standard deviation 0.26 (Weidmann 1993). It does not drop in a crowd, because we do not know the width of the corridors.
- **Which door?** The front has three glazed doors. Everybody uses the middle one, in the model and in the 3D view.
- **Is one door enough?** Sunday brings about 2,300 people in ten minutes, 3.8 per second. At 1.23 people per second and metre (Weidmann) this needs about 3.1 m of clear width. We have not measured the door. The model has no queue there.
- **Prayer times?** Computed from the height of the sun in Sétif for the simulated date.

## Random numbers: `rng.py`

- `X(i+1) = 16807 X(i) mod (2^31 - 1)`, then divide by the modulus. The seed must not be 0.
- **Period?** 2^31 − 2, because 16807 is a primitive root of the prime modulus. With 3 and 31 we check a full period of 30.
- **Streams?** Replication *k* starts very far from the others: `X(j) = a^j X(0) mod m`, computed directly.
- **One K–S test rejects. Is the generator bad?** One rejection at 5% can be chance. Over 200 streams about 5% are rejected, which is what a good generator does.
- **Runs test?** It counts rises and falls. For *n* numbers we expect (2n−1)/3 runs with variance (16n−29)/90. It checks independence, which χ² and K–S do not.

## Variates: `variates.py`

- Exponential: `-mean ln U`, because F⁻¹(u) = −mean ln(1−u) and 1−U has the same law as U.
- Normal: Box–Muller, `sqrt(-2 ln U1) cos(2π U2)`.
- Discrete: the first class whose cumulative probability exceeds U.

## Markov chain: `markov.py`

- π(t) = π(0) Pᵗ. The stationary distribution solves πP = π with Σπ = 1.
- **Irreducible?** All entries are positive. **Aperiodic?** The diagonal is positive.
- **Why 136 students for 80 seats?** The chain does not know the number of seats.

## Queues: `queues.py`

- M/M/c: ρ = λ/(cμ) must be below 1. P(wait) is the Erlang C formula, Lq = P(wait) ρ/(1−ρ), Wq = Lq/λ (Little).
- M/M/1/K: the queue is finite, so it is always stable. Throughput is λ(1−π_K), and Little uses this accepted rate, not λ.
- M/M/c/c: Erlang B, computed by recursion because factorials overflow.
- **Operational laws?** U = XS and N = XR hold for any observed period. They need no exponential law.

## Petri net: `petri.py`

- *Pre* and *Post* give the tokens taken and put. C = Post − Pre. A marking changes by one column of C.
- **P-invariant?** Weights y with yC = 0, so y·M never changes. Ours: one phase at a time; computers conserved; one technician.
- **Bounded** because all places are covered by positive invariants. **Live** because the graph is strongly connected and has every transition. **No deadlock** because each marking has a successor.
- **SPN to CTMC?** Each marking is a state, each arc a rate. Solve πQ = 0. *leave* is multiplied by the number of users, since each may leave.

## Simulator: `model.py`

- SimPy, process interaction: `yield env.timeout(t)` lets time pass and `yield request` waits for a counter.
- `Service` is a queue with counters, optional capacity (printer) and patience (students leave when class starts).
- `simulate_brief` is Model B: arrivals with rate λ(t), then a Markov move every 30 minutes.
- `simulate_day` is Model D: `student` follows the group's plan. In a free slot the student goes home (long gap), goes out to eat (11:00 to 14:00), or rests in the garden, and may pray, visit the small library or buy at the kiosk.
- **Why 64 random numbers per student, drawn in advance?** Each decision always uses the same number. When a scenario changes one input, the other decisions stay the same, so the comparison is precise.
- **What is a walk?** Each time a student goes from one place to another. Two classes in the same room give no walk. `busiest` finds the ten minutes with the most walks.
- **Busiest corridor?** Each walk leaves a time in every corridor and staircase it passes. We take the corridor with the most people in ten minutes.
- **Late between two classes?** The student reaches the second room more than 5 minutes after its start. It happens mostly between the faculty and agronomy.
- **Why no Markov chain in Model D?** The chain of the brief has a large library and a cafeteria. The real faculty has neither this semester. The chain is used in Model B.
- **Why no free computers and no printer in Model D?** We do not know the rules, so we do not guess.
- **`early`?** Classes may end some minutes before time. We use it to check that the result does not need punctual teachers.
- **What changes the cafeteria and the labs most (Model B)?** The service time: 20% more brings the wait at noon from 1.2 to 4.0 minutes, because three counters are then almost always busy. For the labs, the time students stay. A fourth counter brings the wait to 0.2 minutes; closing one lab raises the students who find the labs full from 39% to 58%.
- **Why do the students of the Markov chain not queue at the cafeteria?** The default values contradict each other: at noon the chain sends about 4.9 students a minute there, the table says 2, and three counters serve 2.5 at most. We follow the table, so the queue can be compared with M/M/3.
- **Why are up to 1,209 students present when 1,200 are enrolled?** The default arrival rates bring 2,160 entries a day and each stays about 5 hours. We kept the brief's values.
- **Non-homogeneous Poisson?** The rate is constant on each piece, and the exponential has no memory, so we restart at each boundary.
- **Conservation?** entered = left + present, checked by the tests.

## Rooms: `timetable.py`

- `keep_rooms` changes classrooms only, never the hour. For each slot it solves an assignment problem: which session goes to which room so that the students walk the fewest metres from the previous room and to the next one (`linear_sum_assignment`, the Hungarian method).
- **Is the new room big enough?** A room only receives a session no larger than the largest one it already hosts in the official week.
- **What does it give?** 33% fewer metres between consecutive classes.
- **Why does the busiest corridor hardly change?** Most people in it go to the garden, an amphitheatre, a lab or the exit, not from classroom to classroom.
- `close_labs` closes the busiest computer labs and counts how many sessions find another free lab in the same slot.
- `best_half` chooses which programmes start later: about half of the students, few room conflicts, and two waves of similar size in the corridor to blocks B and C every day (`larger_wave`). Without the last condition one wave can keep two thirds of the people of a day, and the gain on that day is small.

## Air quality: `co2.py`

- The balance is production by people minus renewal by ventilation. The exact solution goes exponentially to `Cout + nG·10⁶/Q`.
- Euler has order 1: half the step, half the error. RK4 has order 4: 16 times less.
- **Q_min?** The concentration rises during class, so only the last value matters; bisection finds the flow. The steady-state formula would give a slightly larger value (1,241 is already almost equal to it).

## Output analysis: `analysis.py`

- **Terminating or steady state?** One day is terminating. Only the noon queue with constant rates is steady state.
- **Interval**: mean ± t(0.975, n−1) s/√n.
- **Replications needed**: the first n with t s/√n below 5% of the mean.
- **Welch**: average many replications customer by customer, smooth, and see where the curve becomes flat (210 customers; we drop 1000).
- **Why paired differences?** The two cases share the random numbers, so chance cancels and the interval is shorter.
- **K–S with estimated parameters?** The usual table is wrong in that case, so the p-value is simulated (Lilliefors).

## 3D website: `web/`, built into `site/index.html`

- One file, opened by a double click, with no internet and no installation. Written in TypeScript with three.js.
- `web/src/sim` is the same simulator as `model.py`. `web/test/parity.test.ts` checks that both give the same numbers for the same seed. **Why write it twice?** Python does not run in a page, and the visitor must be able to change an input and see the new day at once.
- `web/src/three` draws the building: walls, floors, furniture and garden from code, no photographs. The students are copies of eight invented persons (teachers have two more) with different colours, sizes and postures, drawn with instancing and simpler in the distance. Bodies, faces and most clothes come from the public-domain (CC0) MakeHuman data; the hijabs, bags, postures and the walk are made by `scripts/people/bake.py`. The graphics card bends the 21 bones of each person. On a slow computer the page leaves out the soft shadows and lowers the resolution by itself.
- **What is exact?** Outline, blocks, floors, services, number of rooms. **What comes from the team's drawings?** The places of rooms, stairs, doors, toilets, offices and gates. **What is drawn by eye?** Sizes inside the walls, heights, furniture, trees and people. The results do not depend on them. Teachers, kiosk sellers and clerks are drawn, not simulated and not counted. People pass a door one after another in the picture and walk to their seat; the simulator counts them as present from the start of the stay. The time for this is taken from the stay in the drawing only.
- **Where is the agronomy building (ED)?** At the end of the road south of the main entrance. Whoever has a class in the faculty first goes down the main stairs, over the road and along the edge of the Faculty of Economics. Whoever starts the day at ED comes through the green gate and over the crossing, and does not pass our entrance. The team drew both ways; roads and buildings there come from OpenStreetMap. We assume that students who go home from ED also use the green gate. The simulator counts 600 m, an estimate; the drawn way is about 500 m to the door. The drawing does not change the results.
- To rebuild it: `make site` (needs Node.js).

## Questions to expect

- *You measured nothing. Why should we believe you?* We agreed with the supervisor to build on existing data. The timetable, the groups and the headcounts are official, and the crowding comes from them. We changed lunch, prayer, kiosk and arrival habits by ±20% and the busiest corridor moved by less than 2%. Attendance does matter, so it is the first thing to measure.
- *Where are the library and the cafeteria?* In Model B, because the brief asks for them. In the real faculty the large library is closed and there is no cafeteria, so Model D has only the small library.
- *Is the position of each room on the map real?* The outline, the blocks and the floors are real. The team marked the places of the rooms of blocks B, C, A and F on the aerial photograph and on the model. In blocks D and E the place of each room is only a drawing.
- *Can you say where people get stuck?* We can say which corridor is the busiest. We cannot say whether people get stuck, because we do not know the width of the corridors.
- *Is the offset practical?* It creates 91 room conflicts out of 2,347 bookings. We did not check the teachers.
- *Did an AI write this?* Yes, with Claude Code, and the report says so. Then show that you understand it.
