#!/usr/bin/env python3
"""
FoodTrace relational schema diagram (Elmasri & Navathe Figure 3.7 style)
-> diagrams/foodtrace-relational-schema.svg

Every relation, attribute, primary key and foreign key is read from the implemented Supabase schema
(diagrams/source/schema.json, produced by introspect.sql). Nothing is hand-typed: if the database
changes, re-run introspect.sql and this script.

Notation: underlined attribute = primary key (several underlined = composite key);
arrow = foreign key, drawn from the referencing attribute to the referenced primary key.
"""
import json, os, sys
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "foodtrace-relational-schema.svg")
FONT = "Helvetica, Arial, sans-serif"
FS, NAME_FS = 19, 23            # attribute / relation-name font size
CELL_H, PAD = 44, 14

cat = json.load(open(os.path.join(HERE, "schema.json")))
cols = defaultdict(list)
for c in sorted(cat, key=lambda c: (c["table"], c["pos"])):
    cols[c["table"]].append(c)

# Order keeps referencing relations close to what they reference (supply chain flow, then support tables).
ORDER = ["farm", "supplier", "ingredient", "factory", "ingredient_lot", "product", "production_batch", "batch_input",
         "finished_lot", "quality_test", "warehouse", "inventory", "retailer", "shipment", "shipment_item",
         "temperature_reading", "inventory_movement", "recall", "recall_lot", "profile", "audit_log"]
assert sorted(ORDER) == sorted(cols), f"catalog/table list drift: {set(cols) ^ set(ORDER)}"
EXTERNAL = {"users": "AUTH.USERS  (Supabase Auth, managed schema)"}

def tw(s, size):     # Helvetica average advance
    return sum(0.6 if ch in "mwMW" else 0.28 if ch in "ilj.,'" else 0.5 if ch.islower() or ch == "_" else 0.67 for ch in s) * size

# ---------------------------------------------------------------- relation rows
LEFT, TOP = 70, 150
rows = []                                    # dicts: table, y (row top), cells [(col, x, w)]
y = TOP
GAP_BASE = 46                                # gap below a row before the next relation name
ext_rows = []

INCOMING = defaultdict(int)          # arrows arriving at each referenced key -> widen that cell so arrowheads fan out
for c in cat:
    if c["fk"]: INCOMING[(c["fk"]["table"], c["fk"]["column"])] += 1
ARROW_GAP = 16

def build_row(table, columns, y, label=None):
    x = LEFT
    cells = []
    for c in columns:
        w = max(tw(c["column"], FS) + 2 * PAD, INCOMING[(table, c["column"])] * ARROW_GAP + 24)
        cells.append({"col": c["column"], "x": x, "w": w, "pk": c["pk"], "fk": c.get("fk")})
        x += w
    return {"table": table, "label": label or table.upper(), "y": y, "cells": cells, "right": x}

# First pass: build rows to know geometry, routing decides the gap heights afterwards.
for t in ORDER:
    rows.append(build_row(t, cols[t], 0))
ext = build_row("users", [{"column": "id", "pk": True}], 0, EXTERNAL["users"])
rows.append(ext)
ROW = {r["table"]: r for r in rows}

def cell(table, column):
    return next(c for c in ROW[table]["cells"] if c["col"] == column)

# ---------------------------------------------------------------- foreign keys
fks = []
for t in ORDER:
    for c in cols[t]:
        if c["fk"]:
            target = c["fk"]["table"]
            if target not in ROW: sys.exit(f"unknown FK target {target}")
            fks.append({"src": t, "col": c["column"], "dst": target, "dcol": c["fk"]["column"]})
print(f"{len(ORDER)} relations, {sum(len(cols[t]) for t in ORDER)} attributes, {len(fks)} foreign keys")

# gap events: each FK uses the gap below its source row (exit) and below its target row (entry)
events = defaultdict(list)   # table -> [(x, fk_index, kind)]
dst_count = defaultdict(int)
for i, f in enumerate(fks):
    sc = cell(f["src"], f["col"])
    events[f["src"]].append([sc["x"] + sc["w"] / 2, i, "out"])
    key = (f["dst"], f["dcol"])
    dst_count[key] += 1
for key in dst_count: dst_count[key] = [0, dst_count[key]]
for i, f in enumerate(fks):
    dc = cell(f["dst"], f["dcol"])
    k = dst_count[(f["dst"], f["dcol"])]
    n, total = k[0], k[1]
    k[0] += 1
    spread = ARROW_GAP                                     # several arrows into one PK fan out
    x = dc["x"] + dc["w"] / 2 + (n - (total - 1) / 2) * spread
    f["dst_x"] = x
    events[f["dst"]].append([x, i, "in"])
for i, f in enumerate(fks):
    sc = cell(f["src"], f["col"])
    f["src_x"] = sc["x"] + sc["w"] / 2

TRACK = 13
# within a gap: leftmost endpoint gets the deepest track => vertical stubs never cross that gap's tracks
depth = {}
for t, evs in events.items():
    evs.sort(key=lambda e: e[0])
    n = len(evs)
    for rank, (x, i, kind) in enumerate(evs):
        depth[(i, kind)] = (n - rank) * TRACK + 10

# final vertical layout
y = TOP
for r in rows:
    r["y"] = y + 34                       # name line above the cells
    n = len(events.get(r["table"], []))
    y = r["y"] + CELL_H + max(GAP_BASE, n * TRACK + 40)
    if r["table"] == "audit_log": y += 30
HEIGHT_ROWS = y

# lanes to the right of the widest row: shorter vertical spans take inner lanes (fewer crossings)
RIGHT = max(r["right"] for r in rows) + 40
for i, f in enumerate(fks):
    f["y_out"] = ROW[f["src"]]["y"] + CELL_H + depth[(i, "out")]
    f["y_in"] = ROW[f["dst"]]["y"] + CELL_H + depth[(i, "in")]
LANE = 13

def route(order):
    for rank, i in enumerate(order):
        fks[i]["lane"] = RIGHT + rank * LANE
    sg = []
    for i, f in enumerate(fks):
        pts = [(f["src_x"], ROW[f["src"]]["y"] + CELL_H), (f["src_x"], f["y_out"]), (f["lane"], f["y_out"]),
               (f["lane"], f["y_in"]), (f["dst_x"], f["y_in"]), (f["dst_x"], ROW[f["dst"]]["y"] + CELL_H)]
        sg += [(i, a, b) for a, b in zip(pts, pts[1:])]
    return sum(1 for k, s1 in enumerate(sg) for s2 in sg[k + 1:] if cross_(s1, s2))

def cross_(s1, s2):
    (i, a, b), (j, c, d) = s1, s2
    if i == j: return False
    h1, h2 = a[1] == b[1], c[1] == d[1]
    if h1 == h2: return False
    hseg, vseg = ((a, b), (c, d)) if h1 else ((c, d), (a, b))
    (x1, yh), (x2, _) = hseg; (xv, y1), (_, y2) = vseg
    return min(x1, x2) < xv < max(x1, x2) and min(y1, y2) < yh < max(y1, y2)

span = lambda i: abs(fks[i]["y_out"] - fks[i]["y_in"])
top_ = lambda i: min(fks[i]["y_out"], fks[i]["y_in"])
candidates = {
    "shortest span innermost": sorted(range(len(fks)), key=span),
    "longest span innermost": sorted(range(len(fks)), key=lambda i: -span(i)),
    "by upper end": sorted(range(len(fks)), key=top_),
    "by upper end, reversed": sorted(range(len(fks)), key=lambda i: -top_(i)),
}
best = min(candidates, key=lambda k: route(candidates[k]))
# local improvement: swap neighbouring lanes while it reduces crossings
order = candidates[best][:]
cur = route(order)
improved = True
while improved:
    improved = False
    for k in range(len(order) - 1):
        order[k], order[k + 1] = order[k + 1], order[k]
        c = route(order)
        if c < cur: cur, improved = c, True
        else: order[k], order[k + 1] = order[k + 1], order[k]
route(order)
print(f"lane ordering: started from '{best}', {cur} crossings after local swaps")
W = int(RIGHT + len(fks) * LANE + 60)
H = int(HEIGHT_ROWS + 300)

# ---------------------------------------------------------------- crossing report (informational)
segs = []
for i, f in enumerate(fks):
    pts = [(f["src_x"], ROW[f["src"]]["y"] + CELL_H), (f["src_x"], f["y_out"]), (f["lane"], f["y_out"]),
           (f["lane"], f["y_in"]), (f["dst_x"], f["y_in"]), (f["dst_x"], ROW[f["dst"]]["y"] + CELL_H)]
    f["pts"] = pts
    for a, b in zip(pts, pts[1:]): segs.append((i, a, b))
def cross(s1, s2):
    (i, a, b), (j, c, d) = s1, s2
    if i == j: return False
    h1, h2 = a[1] == b[1], c[1] == d[1]
    if h1 == h2: return False
    hseg, vseg = ((a, b), (c, d)) if h1 else ((c, d), (a, b))
    (x1, yh), (x2, _) = hseg; (xv, y1), (_, y2) = vseg
    return min(x1, x2) < xv < max(x1, x2) and min(y1, y2) < yh < max(y1, y2)
crossings = sum(1 for k, s in enumerate(segs) for t in segs[k + 1:] if cross(s, t))
# arrows must never pass through a relation's cells
through = []
for i, f in enumerate(fks):
    for a, b in zip(f["pts"], f["pts"][1:]):
        for r in rows:
            top, bot = r["y"], r["y"] + CELL_H
            if a[0] == b[0] and r["cells"][0]["x"] <= a[0] <= r["right"] and min(a[1], b[1]) < bot - 1 and max(a[1], b[1]) > top + 1:
                if not ((r["table"] == f["src"] and a[1] == bot) or (r["table"] == f["dst"] and b[1] == bot)):
                    through.append((f["src"], f["col"], r["table"]))
            if a[1] == b[1] and top < a[1] < bot: through.append((f["src"], f["col"], r["table"]))
print(f"routing: {crossings} line crossings (unavoidable in channel routing), {len(through)} arrows through relations")
if through: sys.exit(f"arrows pass through relations: {through[:5]}")

# ---------------------------------------------------------------- render
out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
       f'<rect width="{W}" height="{H}" fill="#fff"/>',
       '<defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse">'
       '<path d="M0,0 L10,5 L0,10 z" fill="#111"/></marker></defs>']
def T(x, y, s, size, weight="normal", anchor="start"):
    out.append(f'<text x="{x:.1f}" y="{y:.1f}" font-family="{FONT}" font-size="{size}" font-weight="{weight}" '
               f'text-anchor="{anchor}" dominant-baseline="central" fill="#111">{s}</text>')

T(LEFT, 52, "FoodTrace — Relational Schema with Referential Integrity Constraints", 36, "bold")
T(LEFT, 96, f"Generated from the implemented Supabase PostgreSQL catalog · {len(ORDER)} relations · "
            f"{sum(len(cols[t]) for t in ORDER)} attributes · {len(fks)} foreign keys", 22)

for f in fks:   # arrows under the boxes
    p = " ".join(f"{x:.1f},{y:.1f}" for x, y in f["pts"])
    out.append(f'<polyline points="{p}" fill="none" stroke="#111" stroke-width="1.8" marker-end="url(#arr)"/>')

for r in rows:
    external = r["table"] in EXTERNAL
    T(LEFT, r["y"] - 18, r["label"], NAME_FS, "bold")
    for c in r["cells"]:
        dash = ' stroke-dasharray="6 4"' if external else ""
        out.append(f'<rect x="{c["x"]:.1f}" y="{r["y"]}" width="{c["w"]:.1f}" height="{CELL_H}" fill="#f3f3f3" stroke="#111" stroke-width="1.6"{dash}/>')
        cx = c["x"] + c["w"] / 2
        T(cx, r["y"] + CELL_H / 2, c["col"], FS, anchor="middle")
        if c["pk"]:
            w = tw(c["col"], FS)
            out.append(f'<line x1="{cx - w/2:.1f}" y1="{r["y"] + CELL_H/2 + 12}" x2="{cx + w/2:.1f}" y2="{r["y"] + CELL_H/2 + 12}" stroke="#111" stroke-width="1.6"/>')

# legend
ly = H - 230
out.append(f'<rect x="{LEFT}" y="{ly}" width="{W - 2*LEFT}" height="190" fill="#fff" stroke="#111" stroke-width="1.6"/>')
T(LEFT + 24, ly + 36, "Notation", 24, "bold")
out.append(f'<rect x="{LEFT+24}" y="{ly+64}" width="120" height="36" fill="#f3f3f3" stroke="#111" stroke-width="1.4"/>')
T(LEFT + 84, ly + 82, "attribute", 18, anchor="middle")
out.append(f'<line x1="{LEFT+56}" y1="{ly+93}" x2="{LEFT+112}" y2="{ly+93}" stroke="#111" stroke-width="1.4"/>')
T(LEFT + 160, ly + 82, "Underlined = primary key (two underlined attributes = composite primary key)", 20)
out.append(f'<line x1="{LEFT+24}" y1="{ly+140}" x2="{LEFT+144}" y2="{ly+140}" stroke="#111" stroke-width="1.8" marker-end="url(#arr)"/>')
T(LEFT + 160, ly + 140, "Foreign key: arrow from the referencing attribute to the primary key it references", 20)
T(LEFT + 1250, ly + 82, "Junction relations: BATCH_INPUT, SHIPMENT_ITEM, RECALL_LOT · Weak entity: TEMPERATURE_READING (shipment_id, recorded_at)", 20)
T(LEFT + 1250, ly + 140, "Dashed relation: AUTH.USERS is managed by Supabase Auth; PROFILE.id references it (1:1)", 20)

out.append("</svg>")
open(OUT, "w").write("\n".join(out))
print(f"wrote {os.path.relpath(OUT)}  ({W}x{H})")
