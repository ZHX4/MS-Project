"""Turn the official timetable PDFs into data/clean/sessions.csv and rooms.csv.

Regular grids (D01, D02, D04, D08, D11, D12, D13) and the regular text blocks of D06/D09 are read
automatically; merged-cell pages come from data/manual/transcribed.txt.  Teacher names never reach
the output.  One output row = one session of one 1h30 slot; its groups and rooms are '+'-separated.
"""
import csv, re, sys
from collections import defaultdict
from multiprocessing import Pool
from pathlib import Path
import pdfplumber

ROOT = Path(__file__).resolve().parents[1]
RAW, CLEAN = ROOT / "data/raw/timetables", ROOT / "data/clean"
DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu"]
DAY_OF = {**{k: d for d in DAYS for k in [d.lower()]}, "dim": "Sun", "lun": "Mon", "mar": "Tue",
          "mer": "Wed", "jeu": "Thu"}
STARTUP = r"(?:R|S)?[ :.]*Startup"
ROOM = re.compile(r"(ED-A ?\d|ED-Lab ?[A-Z]|S\d+-ED|S-Sout|Salle ?\d+|LabPh ?\d+|LabCh ?\d+|"
                  r"(?:lab|INF) ?\d+|\bL ?\d+|\bR ?\d{1,2}|\bS ?\d+|\bA ?\d(?![\dC])|\b(?:R|S)[ :]*Startup)", re.I)


def norm_room(r):
    r = r.strip()
    if re.search("startup", r, re.I): return "S-Startup"
    if m := re.fullmatch(r"ED-A ?(\d)", r): return f"ED-A{m[1]}"
    if m := re.fullmatch(r"ED-Lab ?([A-Z])", r): return f"ED-L{m[1]}"
    if m := re.fullmatch(r"LabPh ?(\d+)", r, re.I): return f"LabPh{int(m[1]):02d}"
    if m := re.fullmatch(r"LabCh ?(\d+)", r, re.I): return f"LC{int(m[1]):02d}"
    if m := re.fullmatch(r"(?:lab|L|INF) ?(\d+)", r, re.I): return f"L{int(m[1]):02d}"
    if m := re.fullmatch(r"(?:Salle|R|S) ?(\d+)", r, re.I): return f"S{int(m[1]):02d}"
    if m := re.fullmatch(r"A ?(\d)", r): return f"A{m[1]}"
    return r


def room_kind(r):
    if re.fullmatch(r"(ED-)?A\d", r): return "amphi"
    if re.fullmatch(r"(L\d+|ED-L[A-Z]|L-Droit)", r): return "computer_lab"
    if re.fullmatch(r"(LabPh|LC)\d+", r): return "science_lab"
    if r == "?": return "unknown"
    return "classroom"


def rooms_in(text):
    if text.startswith("["): text = text.split("\n", 1)[-1]        # course codes such as "A2CS" are not rooms
    out = []
    for m in ROOM.finditer(text):
        r = norm_room(m[1])
        if r not in out: out.append(r)
    return out


def rec(src, prog, day, slot, typ, groups, rooms, subject):
    subject = re.sub(r"\s+", " ", subject).strip(" -/[]:.") or "?"
    return dict(source=src, programme=prog, day=day, slot=slot, type=typ, groups="+".join(groups),
                rooms="+".join(rooms) or "?", subject=subject)


# ---------------------------------------------------------------- regular grids
SECTIONS_D13 = [("ING1", "INFO", range(1, 8)), ("ING1", "IA", range(8, 11)), ("L1-MI", "A", range(11, 20)),
                ("L1-MI", "B", range(20, 31)), ("L1-MI", "Math", range(31, 44)),
                ("L1-MI", "MIAGE", range(44, 47)), ("L1-MI", "MBD", range(47, 49))]
CODES = {"D08": ["M1-RSD", "M1-CS", "M1-SD", None, None], "D11": [None] * 5, "D12": [None] * 6}


def page_code(title):
    m = re.search(r"SECTION\s+(\S+)", title)
    c = m[1]
    return {"ISITN": "M1-ISITN", "ING-2": "ING2"}.get(c, c)


COURSE_WORDS = set("""algebra algebr analysis analys ads asd iap ihar ios ms stat phy physics prog db ds pst eco hsse history
    open sources gen general elect electricity linear li alg math uw ethics 1""".split())


def course_only(text):
    """D13 prints the teacher next to the course: keep course words only, so no name can pass."""
    words = [w for w in re.findall(r"[A-Za-z]+|\b1\b", ROOM.sub(" ", text)) if w.lower() in COURSE_WORDS]
    return " ".join(words) or "?"


def split_tp(text):
    """Type and text of a group-specific cell, or ('L', text) for a lecture."""
    t = text.strip()
    if re.match(r"\[?(Lab|TP|PW)\b", t, re.I): return "TP", t
    if re.match(r"\[?(Tut?|TD|TUT)\b", t, re.I): return "TD", t
    return "L", t


def clean_subject(t):
    t = re.sub(r"^\[?(Lecture|Lab|Tut|TUT|TP|TD|PW)\]?\s*", "", t)
    t = t.split("\n")[0]
    m = ROOM.search(t)
    if m and m.start() > 2: t = t[:m.start()]
    return re.sub(r"[(\-–:/ ]+$", "", t)


def grid_page(args):
    src, k = args
    with pdfplumber.open(RAW / f"{src}.pdf") as pdf:
        pg = pdf.pages[k]
        if src == "D01": pg = pg.dedupe_chars(tolerance=1)     # this file prints bold text twice
        title = (pg.extract_text() or "")[:600]
        table = max(pg.find_tables(), key=lambda t: len(t.rows))
        data = table.extract()
        # slot edges: from the header row that holds the hours
        h = next(i for i, r in enumerate(data) if any(c and re.search(r"0?8[h:]00", c) for c in r))
        first = next(j for j, c in enumerate(data[h]) if c and re.search(r"0?8[h:]00", c))
        edges = [table.rows[h].cells[first + s] for s in range(6)]
        rows = [i for i in range(h + 1, len(data)) if table.rows[i].cells]
        meta, day = [], None                      # (row, day, group, top, bottom)
        for i in rows:
            lab = (data[i][0] or "").replace("\n", "")
            for cand in (lab.lower(), lab.lower()[::-1]):
                if cand[:3] in DAY_OF: day = DAY_OF[cand[:3]]; break
            g = data[i][first - 1] if first == 2 else "ALL"
            if g and not re.fullmatch(r"[A-G]\d+", g): g = "ALL"          # single-group masters print a label
            box = next((c for c in table.rows[i].cells[1:] if c), None)
            meta.append([i, day, g, box])
        if src == "D13":
            d = next(x for x in ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"] if x in title)
            for m in meta: m[1] = d[:3]
        elif src in ("D01", "D02"):               # five equal blocks of groups, in order
            n = len(meta) // 5
            for j, m in enumerate(meta): m[1] = DAYS[j // n]
        out = []
        for r_idx, (i, day, g, _) in enumerate(meta):
            for j, (c, txt) in enumerate(zip(table.rows[i].cells, data[i])):
                if j < first or not c or not txt or not txt.strip(): continue
                slots = [s + 1 for s, e in enumerate(edges)
                         if min(c[2], e[2]) - max(c[0], e[0]) > 0.5 * (e[2] - e[0])]
                groups = [m[2] for m in meta if m[1] == day and m[2] and m[3]
                          and min(c[3], m[3][3]) - max(c[1], m[3][1]) > 0.5 * (m[3][3] - m[3][1])] or [g]
                out.append((src, k, day, slots, groups, r_idx, txt.strip()))
        groups_of_page = sorted({m[2] for m in meta if m[2]}, key=lambda x: (x[0], int(re.sub(r"\D", "", x) or 0)))
    return src, k, title, groups_of_page, out


def assemble(page):
    src, k, title, all_groups, cells = page
    out = []
    if src == "D04":
        code = ["L2-MBD", "L3-MBD", "L2-MIAGE", "L3-MIAGE"][k]
        if not re.search(["MBD-2", "MBD-3", "MIAGE-2", "MIAGE-3"][k], title): sys.exit("D04 page order changed")
        for _, _, day, slots, _, _, txt in cells:
            lines = txt.split("\n"); subj = lines[0]
            for ln in lines:
                if m := re.match(r"(Cours|TD|TP) - (?:(G\d+)|\S+?)?(?: - )?([^-].*|ED-.*|S-Sout)?$", ln):
                    typ = {"Cours": "L"}.get(m[1], m[1]); g = re.search(r"\bG\d+\b", ln)
                    for s in slots: out.append(rec(src, code, day, s, typ, [g[0]] if g else ["*"], rooms_in(ln.split(" - ", 1)[1]) , subj))
                elif re.fullmatch(r"[A-Z][\w-]{1,8}", ln): subj = ln
        return out
    if src == "D01": secs = [("L1-QC", "1", all_groups)]
    elif src == "D02": secs = [("L1-SM", "ABC"[k], all_groups)]
    elif src == "D13": secs = [(p, s, [f"G{n}" for n in r]) for p, s, r in SECTIONS_D13]
    else: secs = [(page_code(title), "1", all_groups)]
    single = all_groups == ["ALL"]
    for prog, sec, gs in secs:
        lect = defaultdict(list); own = defaultdict(set)
        for _, _, day, slots, groups, r, txt in cells:
            groups = [g for g in groups if g in gs]
            if not groups: continue
            typ, t = split_tp(txt)
            if typ == "L":
                for s in slots: lect[day, s].append((r, t, groups))
            else:
                parts = re.split(r"\n(?=\[(?:Lab|Tut)\])", t)
                for p in parts:
                    typ, _ = split_tp(p)
                    for s in slots:
                        out.append(rec(src, prog, day, s, typ, ["*"] if single else groups, rooms_in(p), clean_subject(p)))
                        own[day, s].update(groups)
        for (day, s), items in lect.items():
            txt = "\n".join(t for _, t, _ in sorted(items))
            rest = [g for g in gs if g not in own[day, s]]
            whole = single or not own[day, s]
            out.append(rec(src, prog, day, s, "L", ["*"] if single or (whole and len(secs) == 1 and src != "D02") else rest,
                           rooms_in(txt), clean_subject(txt)))
    return out


# ---------------------------------------------------------------- D06 / D09 text blocks
def words_page(args):
    src, k = args
    out = []
    with pdfplumber.open(RAW / f"{src}.pdf") as pdf:
        pg = pdf.pages[k]
        words = pg.extract_words(x_tolerance=1.5)
        cells = sorted({tuple(round(v, 1) for v in c) for t in pg.find_tables() for c in t.cells})
        days = [((w["top"] + w["bottom"]) / 2, w["text"][:3]) for w in words if w["text"] in
                ("Sunday", "Monday", "Tuesday", "Wednesday", "Thursday")]
        heads = [w for w in words if re.match(r"\d\dh\d\d", w["text"]) and w["top"] < 125]
        heads.sort(key=lambda w: w["x0"]); starts = [w["x0"] for w in heads[::2]]
        right = max(w["x1"] for w in heads) + 20
        width = (starts[1] - starts[0]); lo = starts[0] - (width - (heads[1]["x1"] - heads[0]["x0"])) / 2
        slot = lambda x: int((x - lo) // width) + 1
        lines = defaultdict(list)
        for w in sorted(words, key=lambda w: w["top"]):               # words of one line differ by a fraction of a point
            if w["x0"] > lo - 2 and w["top"] > heads[0]["bottom"]:
                s = slot((w["x0"] + w["x1"]) / 2)
                lines[s, next((y for (q, y) in lines if q == s and abs(y - w["top"]) < 2.5), w["top"])].append(w)
        items = sorted((s, y, " ".join(w["text"] for w in sorted(ws, key=lambda w: w["x0"]))) for (s, y), ws in lines.items())
        if src == "D06":
            code = ["L2-MAT", "L3-MAT"][k]
            for n, (s, y, t) in enumerate(items):
                day = min(days, key=lambda d: abs(d[0] - y))[1]
                if m := re.match(r"(TP )?(.+?) ?/(G\d) ?/ ?(Lab ?\d+|S\.?\d+)(?:/S\.?(\d+))?", t):   # "S20/S.18": S20 is taken at that hour, the second room is the new one
                    typ = "TP" if m[1] or m[4].startswith("Lab") else "TD"
                    out.append(rec(src, code, day, s, typ, [m[3]], [f"S{int(m[5]):02d}" if m[5] else norm_room(m[4])], m[2]))
                elif m := re.match(r"TP / Lab (\d+) / ([G\d+]+)", t):
                    out.append(rec(src, code, day, s, "TP", m[2].split("+"), [f"L{int(m[1]):02d}"], items[n + 1][2].split("/")[0]))
        else:
            level = ["M1", "M2"][k]
            code = {"MAA": "AMA", "PDEA": "EDPA", "AA": "AA", "ALG-GEO": "ALG", "OPT-CON": "OPT"}
            rows = [((w["top"] + w["bottom"]) / 2, code[w["text"]]) for w in words if w["text"] in code and w["x0"] < 145]
            items = [(s, y, t.replace("TSDD3 /4 /", "SD34 /")) for s, y, t in items]        # "TD" is printed over "SD34" in one cell
            for n, (s, y, t) in enumerate(items):
                if m := re.match(r"Amphi (\d) \(Fac\. Sci\)", t):             # one cell over the rows MAA and PDEA
                    day = min(days, key=lambda d: abs(d[0] - y))[1]
                    out += [rec(src, f"{level}-{q}", day, s, "L", ["*"], [f"A{m[1]}"], items[n + 1][2]) for q in ("AMA", "EDPA")]; continue
                m = re.match(r"(S ?D ?\d+|Lab \w+|[^/]{1,8}/? ?\d*) ?/ (.+)", t)
                if not m or t.startswith(("Cours", "TD /", "TP /", "Anal.")): continue
                nxt = items[n + 1][2] if n + 1 < len(items) and items[n + 1][0] == s else ""
                ty = re.search(r"\b(Cours|TD|TP)\b", nxt)
                yy = y + 8
                day = min(days, key=lambda d: abs(d[0] - yy))[1]; pr = min(rows, key=lambda r: abs(r[0] - yy))[1]
                room = f"S{re.sub(chr(92)+'D','',m[1])}-ED" if re.match(r"S ?D ?\d", m[1]) else f"ED-L{m[1][-1]}" if re.match(r"Lab [A-Z]$", m[1]) else "?"   # (Fac. Agro)
                out.append(rec(src, f"{level}-{pr}", day, s, {"Cours": "L"}.get(ty[1], ty[1]) if ty else "L", ["*"], [room], m[2]))
    return out


def manual():
    out, src, prog = [], None, None
    for ln in (ROOT / "data/manual/transcribed.txt").read_text().splitlines():
        if not ln or ln[0] == "#": continue
        if ln[0] == "@": _, src, prog = ln.split(); continue
        day, sl, typ, gr, rm, subj = ln.split(" ", 5)
        a, *b = sl.split("-")
        for s in range(int(a), int(b[0] if b else a) + 1):
            out.append(rec(src, prog, day, s, typ, gr.split(","), rm.split("+"), subj))
    return out


def main():
    grid = [("D01", 0)] + [("D02", i) for i in range(3)] + [("D04", i) for i in range(4)] + \
           [(d, i) for d in ("D08", "D11", "D13") for i in range(5)] + [("D12", i) for i in range(6)]
    with Pool() as p:
        pages = p.map(grid_page, grid, chunksize=1)
        text = p.map(words_page, [(d, i) for d in ("D06", "D09") for i in range(2)])
    rows = [r for pg in pages for r in assemble(pg)] + [r for t in text for r in t] + manual()
    for r in rows:
        if r["source"] == "D13": r["subject"] = course_only(r["subject"])
    seen, uniq = set(), []
    for r in rows:
        key = tuple(r[k] for k in ("programme", "day", "slot", "type", "groups", "rooms"))
        if key not in seen: seen.add(key); uniq.append(r)
    uniq.sort(key=lambda r: (r["programme"], DAYS.index(r["day"]), r["slot"], r["type"], r["groups"]))
    CLEAN.mkdir(parents=True, exist_ok=True)
    with open(CLEAN / "sessions.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["source", "programme", "day", "slot", "type", "groups", "rooms", "subject"], lineterminator="\n")
        w.writeheader(); w.writerows(uniq)
    use = defaultdict(set)
    for r in uniq:
        for x in r["rooms"].split("+"): use[x].add((r["day"], r["slot"]))
    with open(CLEAN / "rooms.csv", "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n"); w.writerow(["room", "kind", "building", "slots_used_per_week"])
        for x in sorted(use):
            if x != "?": w.writerow([x, room_kind(x), "Ex-Droit" if "ED" in x or "Droit" in x else "Main", len(use[x])])
    print(len(uniq), "sessions;", len(use) - ("?" in use), "rooms")


if __name__ == "__main__":
    main()
