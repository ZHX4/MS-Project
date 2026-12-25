"""Build the ensemble of plausible timetables for the programmes that have no official one."""
import numpy as np, pandas as pd
from faculty_sim import timetable as T

MEMBERS = 30

if __name__ == "__main__":
    f, have = T.formations(), set(T.official().programme)
    out = []
    for m in range(MEMBERS):
        rng, taken = np.random.default_rng(1000 + m), set()
        for code in [c for c in f.index if c not in have]:
            r = f.loc[code]
            df, new = T.reconstruct(code, int(r.groups), int(r.lectures_excel), int(r.td), int(r.tp), rng, taken=taken)
            taken |= new; df.insert(0, "member", m); out.append(df)
    if out:
        pd.concat(out).to_csv(T.CLEAN / "reconstructed.csv", index=False, lineterminator="\n")
        print(f"{MEMBERS} members, {len(out[0]) + len(out[1]) if len(out) > 1 else len(out[0])} sessions each")
    else:
        print("nothing to reconstruct: every programme has an official timetable")
