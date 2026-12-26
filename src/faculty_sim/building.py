"""Where things are: blocks, floors, routes between them, and prayer times.

data/building.json holds the plan (metres, same axes as data/faculty_outline.json).  A place is a pair
(node, floor).  Routes are shortest paths in the graph of corridors; a flight of stairs counts as `stair_m` metres.
"""
import heapq, json
from datetime import date
from functools import lru_cache
from math import acos, asin, atan, atan2, cos, degrees, hypot, radians, sin, tan
from .config import ROOT

B = json.loads((ROOT / "data/building.json").read_text(encoding="utf-8"))
NODES, LINKS, ROOMS = B["nodes"], B["links"], B["rooms"]
DOOR = "plaza-hall"                                       # crossing this link is entering or leaving the building


def _graph():
    g = {}
    def add(a, b, name, d): g.setdefault(a, []).append((b, name, d)); g.setdefault(b, []).append((a, name, d))
    for l in LINKS:
        p = [NODES[l["from"]], *l.get("via", []), NODES[l["to"]]]
        d = l.get("metres") or sum(hypot(x2 - x1, y2 - y1) for (x1, y1), (x2, y2) in zip(p, p[1:]))
        add((l["from"], 0), (l["to"], 0), f"{l['from']}-{l['to']}", d)
    for n in B["stairs"]:
        for f in (1, -1): add((n, 0), (n, f), f"{n} {'upstairs' if f > 0 else 'downstairs'}", B["stair_m"])
    return g

GRAPH = _graph()


def place_of(room, typ="TD"):
    """(node, floor) of a room.  Sessions without a printed room are put on the science side."""
    if room in ROOMS: return tuple(ROOMS[room][:2])
    return ("de", 1 if typ == "TP" else 0)


@lru_cache(None)
def route(a, b):
    """Shortest way from place a to place b: (metres, ((link, metres), ...)).  The garden is never crossed."""
    if a == b: return 0.0, ()
    heap, seen = [(0.0, a, ())], set()
    while heap:
        d, n, path = heapq.heappop(heap)
        if n == b: return d, path
        if n in seen or (n[0] == "garden" and n != a): continue
        seen.add(n)
        for m, name, w in GRAPH[n]:
            if m not in seen: heapq.heappush(heap, (d + w, m, path + ((name, w),)))
    raise ValueError(f"no way from {a} to {b}")


def distance(r1, r2, t1="TD", t2="TD"):
    """Metres walked between two rooms."""
    if r1 == r2 != "?": return 0.0
    a, b = place_of(r1, t1), place_of(r2, t2)
    return route(a, b)[0] if a != b else B["same_floor_m"]


def away(room): return place_of(room)[0] == "agronomy"


def prayer_times(day: date, lat=36.1995, lon=5.3605, tz=1.0):
    """Dhuhr, Asr and Maghrib in minutes after midnight (solar position; Asr when the shadow grows by one height)."""
    n = day.toordinal() - date(2000, 1, 1).toordinal()
    m = radians((357.529 + .98560028 * n) % 360); q = (280.459 + .98564736 * n) % 360
    l = radians(q + 1.915 * sin(m) + .020 * sin(2 * m)); e = radians(23.439 - .00000036 * n)
    ra = degrees(atan2(cos(e) * sin(l), cos(l))) % 360 / 15; dec = asin(sin(e) * sin(l))
    eot = (q / 15 - ra + 12) % 24 - 12; noon = 12 + tz - lon / 15 - eot; f = radians(lat)
    hour = lambda alt: degrees(acos((sin(alt) - sin(f) * sin(dec)) / (cos(f) * cos(dec)))) / 15
    asr = noon + hour(atan(1 / (1 + tan(abs(f - dec))))); return tuple(round(60 * t, 1) for t in (noon, asr, noon + hour(radians(-.833))))
