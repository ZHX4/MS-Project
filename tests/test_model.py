import numpy as np, pytest
from datetime import date
from faculty_sim import building as B, model as M
from faculty_sim.timetable import Group

def test_service_matches_a_hand_simulation():
    # 5 customers, 1 counter, service 2 min.  arrival 0 1 2 6 7 / start 0 2 4 6 8 / wait 0 1 2 0 1 / end 2 4 6 8 10
    r = M.run_service(arrivals=[0, 1, 2, 6, 7], services=[2] * 5, servers=1)
    assert [x[1] for x in r["log"]] == [0, 2, 4, 6, 8]
    assert r["waits"] == [0, 1, 2, 0, 1] and r["mean_queue"] * r["T"] == pytest.approx(4) and r["T"] == 10

def test_service_rejects_when_full():
    # capacity 2 (waiting + in service): the third arrival at t=0.2 is lost
    r = M.run_service(arrivals=[0, 0.1, 0.2, 5], services=[2] * 4, servers=1, capacity=2)
    assert r["rejected"] == 1 and r["served"] == 3

SURE = dict(attendance=dict(L=1, TD=1, TP=1), lead=(12, 0), lag=0, lunch=0, lunch_late=0, leave_gap=0, kiosk=0, prayer=0, library=0, trip=(60, 0), speed=(1.0, 0))
WALK = lambda a, b: B.route(B.place_of(a), B.place_of(b))[0] / 60                # minutes at 1 m/s
STREET, HALL = ("street", 0), ("hall", 0)

def one_group(slots, size=5, **over):
    g = [Group("X", "G1", size, {("Sun", s): ("TD", [room]) for s, room in slots.items()})]
    return M.simulate_day("Sun", seed=1, groups=g, over={**SURE, **over}, trace=True)

def times(r, what): return [e[0] for e in r["trace"] if e[2] == what]

def test_five_students_one_room_trace():
    # one group of 5, tutorial 08:00-09:30 in S01: at the door at 07:48, in class at 08:00, leaves at 09:30
    r = one_group({1: "S01"}); s = [e for e in r["trace"] if e[1] == "student 0"]
    way = B.route(STREET, HALL)[0] / 60; out = B.route(STREET, B.place_of("S01"))[0] / 60
    assert [(round(t, 3), w) for t, _, w in s] == [(round(468 - way, 3), "arrives"), (480, "classroom"), (round(570 + out, 3), "leaves")]
    assert r["occupancy"]["classroom"][M.minute(500)] == 5 and r["occupancy"]["classroom"][M.minute(571)] == 0
    assert r["entered"] == r["left"] == 5 and r["door"][M.minute(468)] == 5

@pytest.mark.parametrize("day", ["Sun", "Thu"])
def test_conservation_of_people_in_the_faculty_model(day):
    r = M.simulate_day(day, seed=3)
    assert r["entered"] == r["left"] and all((o >= 0).all() for o in r["occupancy"].values())
    for t in (490, 600, 765, 900): assert sum(r["occupancy"].values())[M.minute(t)] == r["present"][M.minute(t)]
    assert r["occupancy"]["library"].max() <= 20

def test_free_students_are_in_the_garden():
    r = one_group({1: "S01", 3: "S02"})                                        # free from 09:30 to 11:00
    assert r["occupancy"]["garden"][M.minute(600)] == 5 and r["present"][M.minute(600)] == 5

@pytest.mark.parametrize("slots, leaves", [({2: "S01", 4: "S02"}, 660), ({3: "S01", 5: "S02"}, 750), ({3: "S01", 4: "S01", 6: "S02"}, 840)])
def test_lunch_is_eaten_outside_at_the_reported_times(slots, leaves):
    r = one_group(slots, lunch=1); t = times(r, "goes out to eat")
    assert len(t) == 5 and all(leaves <= x <= leaves + 10 for x in t)
    assert r["present"][M.minute(leaves + 30)] == 0 and r["present"][M.minute(leaves + 86)] == 5       # they come back

def test_a_free_slot_in_the_morning_or_late_is_not_a_lunch_break():
    o = {**M.default_options(), "lunch": 1, "lunch_late": 0}
    assert M.lunch_start(570, 660, {1}, o) is None
    assert M.lunch_start(840, 930, {3}, o)[1] == 0 and M.lunch_start(840, 930, {3, 4}, o)[1] == 1

def test_moves_and_door_counts_on_a_small_case():
    r = one_group({1: "S01", 2: "S01", 3: "S02"})
    assert r["door"].sum() == 10                                               # 5 entries and 5 exits
    assert r["moves"].sum() == 5 * 3                                           # to S01, to S02, to the exit
    assert r["moves"][M.minute(570)] == 0 and r["moves"][M.minute(660)] == 5   # same room at 09:30, another one at 11:00

def test_walking_between_two_blocks_takes_the_time_of_the_corridors():
    r = one_group({1: "S01", 2: "A5"}); d = B.route(B.place_of("S01"), B.place_of("A5"))[0]
    assert r["kpi"]["late_mean"] == pytest.approx(d / 60) and r["links"]["hall-bc"].sum() == 5 * 2 + 0 and r["links"]["f-hall"].sum() == 5 * 2

def test_a_class_in_the_agronomy_building_is_outside_the_faculty():
    r = one_group({1: "S01", 2: "S30-ED", 3: "S30-ED"})
    assert r["entered"] == r["left"] == 5 and r["present"][M.minute(620)] == 0 and r["agronomy"][M.minute(620)] == 5
    assert r["kpi"]["late5"] == 5                                              # no break between two slots and more than 600 m
    assert one_group({1: "S30-ED"})["door"].sum() == 0                         # goes there directly

def test_prayer_after_the_call_and_only_when_free():
    r = one_group({1: "S01", 5: "S02"}, prayer=1); t = times(r, "prays"); call = r["prayers"][0]
    assert len(t) == 5 and all(call <= x <= call + 10 for x in t) and r["occupancy"]["prayer"].max() == 5
    assert not times(one_group({3: "S01", 4: "S02", 5: "S01"}, prayer=1), "prays")
    a, b, c = B.prayer_times(date(2026, 12, 21)); assert a == pytest.approx(757, abs=3) and 900 < b < 925 and c == pytest.approx(1047, abs=4)

def test_the_small_library_refuses_the_twenty_first_reader():
    r = one_group({1: "S01", 3: "S02"}, size=30, library=1, library_stay=1000)
    assert r["occupancy"]["library"].max() == 20 and r["kpi"]["library_full"] == pytest.approx(1 / 3)

def test_classes_that_end_early_keep_the_number_of_walks():
    a, b = one_group({1: "S01", 2: "S02", 3: "S02"}), one_group({1: "S01", 2: "S02", 3: "S02"}, early=10)
    assert a["moves"].sum() == b["moves"].sum() == 5 * 3 and b["moves"][M.minute(560):M.minute(570)].sum() == 5
    assert b["occupancy"]["classroom"][M.minute(660)] == 5                     # same room: nobody leaves

def test_everybody_buys_once_when_the_share_is_one():
    r = one_group({1: "S01", 3: "S02"}, kiosk=1); assert r["kpi"]["kiosk_customers"] == 5

def test_a_scenario_does_not_change_the_luck_of_a_student():
    a, b = M.simulate_day("Mon", seed=5), M.simulate_day("Mon", seed=5, over=dict(sellers=4, prayer=.1)); assert a["kpi"]["students"] == b["kpi"]["students"]

def test_routes_are_symmetric_and_do_not_cross_the_garden():
    p = [("hall", 0), ("bc", -1), ("bc", 1), ("a", 0), ("de", 1), ("f", 0), ("agronomy", 0)]
    for a in p:
        for b in p: assert B.route(a, b)[0] == pytest.approx(B.route(b, a)[0]) and not any("garden" in n for n, _ in B.route(a, b)[1])

def test_queue_series_counts_the_people_waiting():
    q = M.queue_series([(480, 480, 485), (481, 485, 490), (482, 490, 495)])
    assert list(q[M.minute(480):M.minute(491)]) == [0, 1, 2, 2, 2, 1, 1, 1, 1, 1, 0]

def test_brief_model_arrivals_follow_lambda():
    n = [M.simulate_brief(seed=s)["entered"] for s in range(12)]
    assert np.mean(n) == pytest.approx(2160, abs=4 * np.sqrt(2160 / 12))
    r = M.simulate_brief(seed=0); assert r["entered"] == r["left"] + r["still_present"]

def test_same_seed_same_day():
    a, b = (M.simulate_day("Mon", seed=9)["kpi"] for _ in range(2)); assert a == b


def test_brief_faculty_reacts_in_the_expected_direction():
    mean = lambda key, **o: np.mean([M.simulate_brief(5, k, **o)["kpi"][key] for k in range(20)])
    assert mean("caf_wait", counters=4) < mean("caf_wait") < mean("caf_wait", vary={"caf_service": 1.2})
    assert mean("lab_full", labs=2) > mean("lab_full") > mean("lab_full", vary={"stay": .8})
    assert M.simulate_brief(5, 0)["kpi"] == M.simulate_brief(5, 0, vary={"caf_rate": 1.0})["kpi"]
