import numpy as np, pandas as pd, pytest
from faculty_sim import timetable as T

OFF = T.official()
REC = pd.read_csv(T.CLEAN / "reconstructed.csv")

@pytest.mark.parametrize("m", [0, 7, 29])
def test_reconstruction_respects_the_constraints(m):
    r = REC[REC.member == m]; f = T.formations()
    used = {(x, a.day, a.slot) for a in OFF.itertuples() for x in a.rooms.split("+")}
    mine = list(zip(r.rooms, r.day, r.slot))
    assert len(set(mine)) == len(mine) and not used & set(mine)               # no room is used twice
    for code, d in r.groupby("programme"):
        n = int(f.loc[code].groups)
        e = [(g, x.day, x.slot) for x in d.itertuples() for g in ([f"G{i+1}" for i in range(n)] if x.groups == "*" else [x.groups])]
        assert len(set(e)) == len(e)                                          # no group is in two places
        assert len(e) == n * (f.loc[code].lectures_excel + f.loc[code].td + f.loc[code].tp)

def test_every_student_is_in_exactly_one_group():
    g = T.build_groups(); assert sum(x.size for x in g) == 7379

def test_official_timetable_replaces_the_reconstruction(monkeypatch):
    fake = pd.concat([OFF, OFF.iloc[:1].assign(programme="L2-SI")])
    monkeypatch.setattr(T, "official", lambda: fake)
    assert "L2-SI" not in set(T.reconstructed(0).programme)
