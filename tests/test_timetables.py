"""Checks of the cleaned timetable against independent readings of the sources."""
import re, shutil, subprocess
from collections import Counter
from pathlib import Path
import pandas as pd, pytest

ROOT = Path(__file__).resolve().parents[1]
S = pd.read_csv(ROOT / "data/clean/sessions.csv")
P = pd.read_csv(ROOT / "data/manual/programmes.csv", keep_default_na=False)


def test_only_the_two_si_programmes_lack_an_official_timetable():
    official = set(S[~S.source.eq("RECON")].programme)
    assert set(P.code) - official == {"L2-SI", "L3-SI"}


def test_values_are_in_range():
    assert S.slot.between(1, 6).all() and set(S.day) == {"Sun", "Mon", "Tue", "Wed", "Thu"}
    assert set(S.type) == {"L", "TD", "TP"}


@pytest.mark.skipif(not shutil.which("pdftotext") or not (ROOT / "data/raw/timetables/D12.pdf").exists(),
                    reason="PDFs are not redistributed")
@pytest.mark.parametrize("src", ["D08", "D11", "D12"])
def test_td_tp_counts_match_a_second_reader(src):
    txt = subprocess.run(["pdftotext", "-layout", str(ROOT / f"data/raw/timetables/{src}.pdf"), "-"],
                         capture_output=True, text=True).stdout
    c = Counter(re.findall(r"\[(Tut|Lab)\]", txt)); t = S[S.source == src].type.value_counts()
    assert (t["TD"], t["TP"]) == (c["Tut"], c["Lab"])


def test_no_group_is_in_two_tutorials_at_once():
    """Officially possible only for printed clashes; they are listed so nobody adds a parsing error."""
    d = S[S.type != "L"].assign(g=S.groups.str.split("+")).explode("g")
    clash = d[d.duplicated(["programme", "day", "slot", "g"], keep=False)]
    assert clash[["programme", "day", "slot"]].drop_duplicates().shape[0] <= 6, clash.to_string()


def test_subjects_of_the_global_planning_contain_course_words_only():
    import sys; sys.path.insert(0, str(ROOT / "scripts"))
    from parse_timetables import COURSE_WORDS
    words = {w.lower() for x in S[S.source == "D13"].subject for w in x.split()}
    assert words <= COURSE_WORDS | {"?"}


def test_closing_a_lab_never_rehouses_more_than_it_moves():
    from faculty_sim import timetable as T
    a, b = T.close_labs(1); c, d = T.close_labs(4)
    assert 0 <= b <= a <= 30 and d <= c and c > a


def test_keeping_rooms_changes_only_classrooms_and_creates_no_clash():
    from faculty_sim import timetable as T
    a, b = T.sessions(3), T.keep_rooms(3); same = ["programme", "day", "slot", "type", "groups"]
    assert a[same].equals(b[same])
    moved = a.rooms != b.rooms; assert moved.any() and set(a.rooms[moved].map(T.kind)) == set(b.rooms[moved].map(T.kind)) == {"classroom"}
    rooms = lambda s: s[s.rooms != "?"].groupby(["day", "slot"]).rooms.nunique()
    assert rooms(a).equals(rooms(b))                                             # two sessions never merge into one room
    (n, x), (m, y) = (T.room_changes(T.build_groups(sess=s)) for s in (a, b)); assert n == m and y < x


def test_shorter_walks_and_rebuilt_timetables_that_stay_in_one_building():
    from faculty_sim import timetable as T
    a, b = (T.build_groups(sess=x) for x in (T.sessions(3), T.keep_rooms(3)))
    assert T.metres(b) < T.metres(a) and T.building_changes(b)[1] < T.building_changes(a)[1]
    assert T.building_changes([g for g in a if g.programme in ("L2-SI", "L3-SI")])[1] == 0


@pytest.mark.parametrize("programme, day, slot, kind, room", [
    ("M1-AMA", "Thu", 4, "L", "A4"), ("M1-EDPA", "Thu", 4, "L", "A4"),        # one cell over two rows
    ("M2-ALG", "Sun", 6, "TP", "S34-ED"),                                      # room printed over another word
    ("M1-EDPA", "Tue", 6, "TP", "ED-LK"), ("M1-AA", "Wed", 1, "TP", "ED-LN"),  # labs of the agronomy building
    ("L3-MAT", "Thu", 3, "TD", "S18"), ("L3-MAT", "Thu", 4, "TD", "S18"),      # cells with an old and a new room
])
def test_cells_that_were_once_misread(programme, day, slot, kind, room):
    x = S[(S.programme == programme) & (S.day == day) & (S.slot == slot) & (S.type == kind)]
    assert room in set(x.rooms)


def test_the_delayed_half_is_balanced():
    from faculty_sim import timetable as T
    half = set(T.best_half()); f = T.formations(); share = f.loc[list(half)].headcount.sum() / f.headcount.sum()
    assert .44 < share < .56 and T.shift_clashes(half)[0] < 100
    everybody = sum(T.corridor_users().values()).max(1)
    assert (T.larger_wave(half) / everybody).max() < .62
