# How it works

Notes for the oral questions. Each part says what the code does, why, and what an examiner may ask.
Every student must be able to explain every part.

## The study in five sentences

1. The same simulator runs a small default faculty (**Model B**, from the brief) and the real faculty (**Model D**, from the timetables).
2. Model B with constant rates is compared with exact formulas, so we know the program is correct.
3. Model D follows 7,379 students through their real timetable, so we can answer the administration's questions.
4. Capacities and habits are assumed, so we trust differences between scenarios more than absolute minutes.
5. The Thursday queue is the longest although Thursday has the fewest customers, because many classes end together at 12:30.

## Data: `scripts/parse_timetables.py`, `check_data.py`, `reconstruct_si.py`

- The 13 PDFs have different layouts. Each has its own reader, which finds the day, slot, room and groups from the position of the words. D03, D05, D07 and D10 (and the lectures of D06) were transcribed into `data/manual/transcribed.txt`.
- A session is one line: programme, day, slot, type (L, TD, TP), groups, rooms.
- **Why rebuild two timetables?** L2-SI and L3-SI are 12.5% of the students. Leaving them out would lower every result.
- **How?** Sessions are placed at random in free rooms, never two at once for a group, more often in slots that are popular in the real timetables. If one cannot be placed, everything starts again.
- **How do you know it works?** Eight known programmes were hidden and rebuilt. The error on the whole faculty is 2 to 5%.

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
- `simulate_day` is Model D: `student` follows the group's plan, and `free_time` moves between free PCs, library and outdoors.
- **Why is the cafeteria removed from the chain in Model D?** Meals happen once, at lunch time, with a probability. Keeping F in the chain would make students eat at 9:30.
- **Non-homogeneous Poisson?** The rate is constant on each piece, and the exponential has no memory, so we restart at each boundary.
- **Conservation?** entered = left + present, checked by the tests.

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

## Questions to expect

- *You measured nothing. Why should we believe you?* The timetable part is official data. The rest is assumed, tested by ±20%, and we say which values to measure first. We compare scenarios and do not promise minutes.
- *Why 18 counters?* The brief has 3 for 1200 students; the same ratio gives 18. With 12 counters the offset still helps.
- *Is the Thursday peak real?* The number of classes that end at 12:30 is official. That students queue within 30 minutes is our assumption; if they take 20% longer, the wait falls from 2.8 to 1.4 minutes.
- *Is the offset practical?* It creates 58 room conflicts out of 2,343 bookings. We did not check the teachers.
- *Did an AI write this?* Yes, with Claude Code, and the report says so. Then show that you understand it.
