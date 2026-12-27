# Who answers for which part

Each member presents one part and prepares it in depth. The brief lets the examiner ask anybody about anything, so everybody also reads the five sentences at the top of `how_it_works.md` and one other part.

| Order | Member | Part | Level | Time |
|---|---|---|---|---|
| 1 | Derguine Hachem | The faculty and the data | easiest | 3 min |
| 2 | Tali Abdelwadoud | The theory: Markov chain, queues, Petri net | hard | 3 min |
| 3 | Bachtouti Faouzi | The simulator, its proof, and the live demo | hardest | 5 min |
| 4 | Abed Zakaria Seif Alislem | Results, scenarios, air, recommendations | hard | 4 min |

## 1. Derguine Hachem: the faculty and the data

- **Read:** report sections 1 and 2; in `how_it_works.md`, *Data* and *Building*.
- **Explain:** the questions of the study; Model B (the brief) and Model D (the real faculty); what is official, reported or assumed; the two missing timetables.
- **Be ready for:** Why no cafeteria in Model D? How did you rebuild two timetables, and how do you know the method works? What was wrong in the tutorial column of the Excel file?

## 2. Tali Abdelwadoud: the theory

- **Read:** report sections 3 and 4; in `how_it_works.md`, *Markov chain*, *Queues* and *Petri net*.
- **Explain:** how a law is fitted and tested; the stationary distribution; M/M/3, M/M/1/10 and Erlang B; Little's law; what a token, a transition and an invariant mean in the lab net.
- **Be ready for:** Compute the use of a counter by hand. Why does the chain send more people to the library than it has seats? Why is the net bounded and live?

## 3. Bachtouti Faouzi: the simulator

- **Read:** report sections 5.1 to 5.5, 6 and 8.1; in `how_it_works.md`, *Random numbers*, *Variates*, *Simulator* and *3D website*; then `rng.py`, `variates.py` and `model.py` in `src/faculty_sim`.
- **Explain:** the generator and its tests; exponential by inversion and normal by Box-Muller; what an event is; the trace by hand; the warm-up; the comparison with theory and JMT. Runs the live demo.
- **Be ready for:** Why does the generator fail one test on a long stream? How do you know the program has no error? Is the website the same model as the Python one?

## 4. Abed Zakaria Seif Alislem: the results

- **Read:** report sections 5.6, 7, 8.2 and 9; in `how_it_works.md`, *Rooms*, *Air quality*, *Output analysis* and *Questions to expect*.
- **Explain:** confidence intervals and why the same random numbers are used in two scenarios; the busiest corridor; the 15-minute offset and its price; closing a lab; Euler and Runge-Kutta for the air; which assumptions matter.
- **Be ready for:** Why 30 replications? Is the offset practical? What would change if attendance were different? Why was nothing measured?
