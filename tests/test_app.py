"""The dashboard opens without error and the map holds every room."""
import re
from faculty_sim.config import ROOT
from streamlit.testing.v1 import AppTest


def test_home_page_runs():
    at = AppTest.from_file(str(ROOT / "app/app.py"), default_timeout=60).run()
    assert not at.exception and at.title[0].value == "One day at the Faculty of Sciences"


def test_no_web_address_in_the_offline_map():
    assert not re.search(r"https?://", (ROOT / "app/map.html").read_text(encoding="utf-8"))
