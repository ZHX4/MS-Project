"""Second reading of the six grid timetables (D01, D02, D08, D11, D12, D13), independent of parse_timetables.py.

parse_timetables.py reads the cells of the tables.  This script ignores the cells: it takes every room name printed on a page,
finds its day and slot from its position, and looks for it in sessions.csv.  A name is printed once for a session of two slots,
so sessions.csv may hold more (room, day, slot) triples than the pages, never fewer.  Needs the PDFs in data/raw/timetables.
"""
import re, sys
from collections import defaultdict
import pandas as pd, pdfplumber
from parse_timetables import CLEAN, DAYS, RAW, ROOM, norm_room


def second_reading(src):
    got = set()
    with pdfplumber.open(RAW / f"{src}.pdf") as pdf:
        for pg in pdf.pages:
            if src == "D01": pg = pg.dedupe_chars(tolerance=1)
            words = pg.extract_words(x_tolerance=1.5); table = max(pg.find_tables(), key=lambda t: len(t.rows)); end = table.bbox[3]
            hour = next(w for w in words if re.match(r"\[?0?8[h:]00", w["text"]))
            header = next(r for r in table.rows if any(c and c[0] <= hour["x0"] + 1 and c[2] >= hour["x1"] - 1 and c[1] <= hour["top"] + 1 and c[3] >= hour["bottom"] - 1 for c in r.cells))
            cols = [c for c in header.cells if c][-6:]; top = max(c[3] for c in cols)
            labels = [r.cells[0] for r in table.rows if r.cells and r.cells[0] and r.cells[0][1] >= top - 1]
            labels = [c for c in labels if c[3] - c[1] > (end - top) / 8]
            def day(y):
                if src == "D13": return next(d for d, n in zip(DAYS, ("sunday", "monday", "tuesday", "wednesday", "thursday")) if n in pg.extract_text()[:900].lower())
                if len(labels) == 5: return next((DAYS[i] for i, c in enumerate(labels) if c[1] <= y <= c[3]), None)
                return DAYS[min(4, int((y - top) / ((end - top) / 5)))]
            for slot, c in enumerate(cols, 1):
                lines = defaultdict(list)
                for w in words:
                    if c[0] <= (w["x0"] + w["x1"]) / 2 < c[2] and w["top"] > top - 1 and w["bottom"] <= end + 1:
                        lines[next((y for y in lines if abs(y - w["top"]) < 2.5), w["top"])].append(w)
                for y, ws in lines.items():
                    text = re.sub(r"\[?A2CS\]?|G\d+", "", " ".join(w["text"] for w in sorted(ws, key=lambda w: w["x0"])))
                    got |= {(day(y + 4), slot, norm_room(m[1])) for m in ROOM.finditer(text)}
    return got


def main():
    s = pd.read_csv(CLEAN / "sessions.csv"); total = missing = 0
    for src in ("D01", "D02", "D08", "D11", "D12", "D13"):
        ours = {(x.day, x.slot, r) for x in s[s.source == src].itertuples() for r in x.rooms.split("+") if r != "?"}
        got = second_reading(src); total += len(got); missing += len(got - ours)
        print(f"{src}: {len(got)} rooms read by position, {len(got - ours)} not in sessions.csv; {len(ours - got)} more in sessions.csv (second half of a double session)", *sorted(got - ours, key=str))
    print(f"{total - missing} of {total} agree"); sys.exit(missing > 0)


if __name__ == "__main__":
    main()
