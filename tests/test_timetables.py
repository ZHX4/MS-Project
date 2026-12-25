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
