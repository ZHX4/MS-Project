import numpy as np, pytest
from faculty_sim import model as M, queues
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

SURE = dict(attendance=dict(L=1, TD=1, TP=1), lead=(12, 0), lag=0, lunch=0, lunch_late=0, leave_gap=0, kiosk=0, trip=(60, 0))

def test_five_students_one_room_trace():
    # one group of 5, tutorial 08:00-09:30 in S01, then nothing: arrive 07:48, leave 09:30
    g = [Group("X", "G1", 5, {("Sun", 1): ("TD", ["S01"])})]
    r = M.simulate_day("Sun", seed=1, groups=g, over=SURE, trace=True)
    s = [e for e in r["trace"] if e[1].startswith("student")]
    assert [e for e in s if e[1] == "student 0"] == [(468, "student 0", "arrives"), (480, "student 0", "classroom"), (570, "student 0", "leaves")]
    assert r["occupancy"]["classroom"][M.minute(500)] == 5 and r["occupancy"]["classroom"][M.minute(571)] == 0
    assert r["entered"] == r["left"] == 5

@pytest.mark.parametrize("day", ["Sun", "Thu"])
def test_conservation_of_people_in_the_faculty_model(day):
    r = M.simulate_day(day, seed=3)
    assert r["entered"] == r["left"] and all((o >= 0).all() for o in r["occupancy"].values())
    assert sum(r["occupancy"].values())[M.minute(600)] == r["present"][M.minute(600)]

def one_group(slots, **over):
    g = [Group("X", "G1", 5, {("Sun", s): ("TD", [room]) for s, room in slots.items()})]
    return M.simulate_day("Sun", seed=1, groups=g, over={**SURE, **over}, trace=True)

def test_free_students_are_in_the_garden_and_not_in_a_library_or_cafeteria():
    r = one_group({1: "S01", 3: "S02"})                                        # free from 09:30 to 11:00
    assert r["occupancy"]["garden"][M.minute(600)] == 5 and r["present"][M.minute(600)] == 5
    assert set(r["occupancy"]) == {"amphi", "classroom", "computer_lab", "science_lab", "garden", "kiosk", "hall"}

@pytest.mark.parametrize("slots, leaves", [({2: "S01", 4: "S02"}, 660), ({3: "S01", 5: "S02"}, 750), ({3: "S01", 4: "S01", 6: "S02"}, 840)])
def test_lunch_is_eaten_outside_at_the_reported_times(slots, leaves):
    r = one_group(slots, lunch=1); t = [e[0] for e in r["trace"] if e[2] == "goes out to eat"]
    assert len(t) == 5 and all(leaves <= x <= leaves + 10 for x in t)
    assert r["present"][M.minute(leaves + 30)] == 0 and r["present"][M.minute(leaves + 80)] == 5       # they come back

def test_a_free_slot_in_the_morning_or_late_is_not_a_lunch_break():
    o = {**M.default_options(), "lunch": 1, "lunch_late": 0}
    assert M.lunch_start(570, 660, {1}, o) is None
    assert M.lunch_start(840, 930, {3}, o)[1] == 0 and M.lunch_start(840, 930, {3, 4}, o)[1] == 1

def test_moves_and_door_counts_on_a_small_case():
    r = one_group({1: "S01", 2: "S01", 3: "S02"})
    assert r["door"].sum() == 10                                               # 5 entries and 5 exits
    assert r["moves"].sum() == 5 * 3                                           # to S01, to S02, to the exit
    assert r["moves"][M.minute(570)] == 0 and r["moves"][M.minute(660)] == 5   # same room at 09:30, another one at 11:00

def test_classes_that_end_early_keep_the_number_of_walks():
    a, b = one_group({1: "S01", 2: "S02", 3: "S02"}), one_group({1: "S01", 2: "S02", 3: "S02"}, early=10)
    assert a["moves"].sum() == b["moves"].sum() == 5 * 3 and b["moves"][M.minute(560):M.minute(570)].sum() == 5
    assert b["occupancy"]["classroom"][M.minute(660)] == 5                     # same room: nobody leaves

def test_everybody_buys_once_when_the_share_is_one():
    r = one_group({1: "S01", 3: "S02"}, kiosk=1); assert r["kpi"]["kiosk_customers"] == 5

def test_queue_series_counts_the_people_waiting():
    q = M.queue_series([(480, 480, 485), (481, 485, 490), (482, 490, 495)])
    assert list(q[M.minute(480):M.minute(491)]) == [0, 1, 2, 2, 2, 1, 1, 1, 1, 1, 0]

def test_brief_model_arrivals_follow_lambda():
    n = [M.simulate_brief(seed=s)["entered"] for s in range(12)]
    assert np.mean(n) == pytest.approx(2160, abs=4 * np.sqrt(2160 / 12))
    r = M.simulate_brief(seed=0); assert r["entered"] == r["left"] + r["still_present"]

def test_same_seed_same_day():
    a, b = (M.simulate_day("Mon", seed=9)["kpi"] for _ in range(2)); assert a == b
