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

SURE = dict(attendance=dict(L=1, TD=1, TP=1), lead=(12, 0), lag=0, lunch=0, printing=0, leave_gap=0)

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

def test_queue_series_counts_the_people_waiting():
    q = M.queue_series([(480, 480, 485), (481, 485, 490), (482, 490, 495)])
    assert list(q[M.minute(480):M.minute(491)]) == [0, 1, 2, 2, 2, 1, 1, 1, 1, 1, 0]

def test_brief_model_arrivals_follow_lambda():
    n = [M.simulate_brief(seed=s)["entered"] for s in range(12)]
    assert np.mean(n) == pytest.approx(2160, abs=4 * np.sqrt(2160 / 12))
    r = M.simulate_brief(seed=0); assert r["entered"] == r["left"] + r["still_present"]

def test_same_seed_same_day():
    a, b = (M.simulate_day("Mon", seed=9)["kpi"] for _ in range(2)); assert a == b
