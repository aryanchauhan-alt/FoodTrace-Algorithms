#!/usr/bin/env python3
"""
FoodTrace conceptual ER diagram (Chen notation) -> diagrams/foodtrace-er-diagram.svg

Derived from the implemented Supabase schema (diagrams/source/schema.json, produced by introspect.sql).
The script cross-checks every attribute, key and relationship it draws against that catalog dump and
fails loudly if the drawing and the database disagree.

Notation (Elmasri & Navathe): rectangle = entity, double rectangle = weak entity, diamond = relationship,
double diamond = identifying relationship, oval = attribute, underlined = key, dashed underline = partial key,
dashed oval = derived attribute, double line = total participation, 1 / N / M = cardinality ratio.
Implementation-support tables (profile, audit_log, inventory_movement) are not part of the conceptual model.
"""
import json, math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "foodtrace-er-diagram.svg")
W, H = 3600, 2546                      # A4 landscape ratio (297 x 210)
FONT = "'Times New Roman', Times, serif"

# ----------------------------------------------------------------- catalog
cat = json.load(open(os.path.join(HERE, "schema.json")))
COLS = {}
for c in cat:
    COLS.setdefault(c["table"], {})[c["column"]] = c

def col(table, column):
    if column not in COLS.get(table, {}):
        sys.exit(f"ER drift: {table}.{column} is not in the database")
    return COLS[table][column]

# ----------------------------------------------------------------- model + layout
T, M, B = 380, 1190, 2000
ENT = {  # key: (label, table, x, y, weak)
    "SUPPLIER": ("SUPPLIER", "supplier", 300, T, False),
    "FARM": ("FARM", "farm", 300, M, False),
    "INGREDIENT": ("INGREDIENT", "ingredient", 300, B, False),
    "INGREDIENT_LOT": ("INGREDIENT_LOT", "ingredient_lot", 960, M, False),
    "QUALITY_TEST": ("QUALITY_TEST", "quality_test", 1660, T, False),
    "PRODUCTION_BATCH": ("PRODUCTION_BATCH", "production_batch", 1660, M, False),
    "FACTORY": ("FACTORY", "factory", 1230, B, False),
    "PRODUCT": ("PRODUCT", "product", 1960, B, False),
    "FINISHED_LOT": ("FINISHED_LOT", "finished_lot", 2350, M, False),
    "RECALL": ("RECALL", "recall", 2420, T, False),
    "INVENTORY": ("INVENTORY", "inventory", 2580, B, False),
    "WAREHOUSE": ("WAREHOUSE", "warehouse", 3150, B, False),
    "SHIPMENT": ("SHIPMENT", "shipment", 3060, M, False),
    "RETAILER": ("RETAILER", "retailer", 3060, T, False),
    "TEMPERATURE_READING": ("TEMPERATURE\nREADING", "temperature_reading", 3420, 870, True),
}

# attributes: (column, kind, angle_deg, radius)   kind: key | partial | plain | derived
# derived attributes are not stored; each names the SQL that computes it.
ATTR = {
    "SUPPLIER": [("id", "key", 180, 215), ("supplier_code", "plain", 130, 225), ("name", "plain", 90, 150),
                 ("gstin", "plain", 232, 205), ("status", "plain", 28, 215), ("score", "derived", 345, 235)],
    "FARM": [("id", "key", 180, 225), ("farm_code", "plain", 138, 235), ("name", "plain", 90, 150),
             ("district", "plain", 215, 240), ("certification", "plain", 270, 150), ("area_hectares", "plain", 328, 265)],
    "INGREDIENT": [("id", "key", 180, 215), ("ingredient_code", "plain", 128, 250), ("name", "plain", 90, 150),
                   ("category", "plain", 225, 220), ("unit", "plain", 270, 150), ("is_allergen", "plain", 330, 235)],
    "INGREDIENT_LOT": [("id", "key", 112, 205), ("lot_code", "plain", 70, 215), ("status", "plain", 28, 215),
                       ("remaining_qty", "derived", 158, 250), ("received_date", "plain", 205, 255),
                       ("quantity_received", "plain", 262, 215), ("expiry_date", "plain", 326, 245)],
    "QUALITY_TEST": [("id", "key", 180, 235), ("test_code", "plain", 140, 235), ("test_type", "plain", 112, 225),
                     ("parameter", "plain", 70, 230), ("measured_value", "plain", 32, 270), ("result", "plain", 268, 150)],
    "PRODUCTION_BATCH": [("id", "key", 88, 165), ("batch_code", "plain", 140, 235), ("started_at", "plain", 52, 215),
                         ("planned_units", "plain", 208, 215), ("status", "plain", 266, 150), ("yield_pct", "derived", 328, 215)],
    "FACTORY": [("id", "key", 270, 150), ("factory_code", "plain", 222, 235), ("name", "plain", 180, 215),
                ("fssai_license", "plain", 318, 240), ("daily_capacity_units", "plain", 0, 300)],
    "PRODUCT": [("id", "key", 270, 150), ("sku", "plain", 222, 200), ("name", "plain", 180, 200),
                ("category", "plain", 318, 210), ("shelf_life_days", "plain", 0, 260)],
    "FINISHED_LOT": [("id", "key", 58, 215), ("lot_code", "plain", 155, 230), ("qr_token", "plain", 20, 255),
                     ("packaged_on", "plain", 208, 265), ("expiry_date", "plain", 236, 250), ("quantity_units", "plain", 262, 290),
                     ("status", "plain", 325, 215)],
    "RECALL": [("id", "key", 158, 250), ("recall_code", "plain", 60, 225), ("hazard_type", "plain", 22, 260),
               ("severity", "plain", 348, 250), ("status", "plain", 292, 195), ("opened_at", "plain", 205, 240)],
    "INVENTORY": [("id", "key", 270, 150), ("quantity_on_hand", "plain", 218, 255), ("status", "plain", 322, 200)],
    "WAREHOUSE": [("id", "key", 270, 150), ("warehouse_code", "plain", 218, 250), ("name", "plain", 322, 205),
                  ("storage_type", "plain", 0, 250), ("capacity_units", "plain", 38, 245)],
    "SHIPMENT": [("id", "key", 162, 220), ("shipment_code", "plain", 128, 255), ("status", "plain", 0, 215),
                 ("dispatched_at", "plain", 222, 265), ("delivered_at", "plain", 242, 235), ("is_refrigerated", "plain", 328, 255)],
    "RETAILER": [("id", "key", 180, 215), ("retailer_code", "plain", 140, 235), ("name", "plain", 30, 200),
                 ("retailer_type", "plain", 0, 255), ("city", "plain", 330, 200)],
    "TEMPERATURE_READING": [("recorded_at", "partial", 90, 130), ("temperature_c", "plain", 290, 150),
                            ("latitude", "plain", 132, 235)],
}
DERIVED_SQL = {("SUPPLIER", "score"): "supplier_scorecard()", ("INGREDIENT_LOT", "remaining_qty"): "ingredient_lot_remaining()",
               ("PRODUCTION_BATCH", "yield_pct"): "v_production_batch_history"}
ALIAS = {}

# relationships: name, x, y, identifying, [(entity, card, total, via)], attrs[(col, angle, r)], source table
REL = [
    ("SUPPLIES", 630, 785, False, [("SUPPLIER", "1", False, None), ("INGREDIENT_LOT", "N", True, None)], [], ("ingredient_lot", "supplier_id", "supplier")),
    ("GROWS", 630, M, False, [("FARM", "1", False, None), ("INGREDIENT_LOT", "N", True, None)], [], ("ingredient_lot", "farm_id", "farm")),
    ("INSTANCE_OF", 630, 1595, False, [("INGREDIENT", "1", False, None), ("INGREDIENT_LOT", "N", True, None)], [], ("ingredient_lot", "ingredient_id", "ingredient")),
    ("RECEIVES", 1095, 1595, False, [("FACTORY", "1", False, None), ("INGREDIENT_LOT", "N", True, None)], [], ("ingredient_lot", "factory_id", "factory")),
    ("CONSUMES", 1310, M, False, [("INGREDIENT_LOT", "M", False, None), ("PRODUCTION_BATCH", "N", True, None)],
     [("quantity_used", 90, 120)], ("batch_input", "ingredient_lot_id", "ingredient_lot")),
    ("RUNS", 1445, 1595, False, [("FACTORY", "1", False, None), ("PRODUCTION_BATCH", "N", True, None)], [], ("production_batch", "factory_id", "factory")),
    ("MAKES", 1810, 1595, False, [("PRODUCT", "1", False, None), ("PRODUCTION_BATCH", "N", True, None)], [], ("production_batch", "product_id", "product")),
    ("YIELDS", 2005, M, False, [("PRODUCTION_BATCH", "1", False, None), ("FINISHED_LOT", "N", True, None)], [], ("finished_lot", "batch_id", "production_batch")),
    ("INSPECTS", 1310, 785, False, [("QUALITY_TEST", "N", False, None), ("INGREDIENT_LOT", "1", False, None)], [], ("quality_test", "ingredient_lot_id", "ingredient_lot")),
    ("EXAMINES", 1975, 785, False, [("QUALITY_TEST", "N", False, None), ("FINISHED_LOT", "1", False, None)], [], ("quality_test", "finished_lot_id", "finished_lot")),
    ("TRIGGERS", 2040, T, False, [("QUALITY_TEST", "1", False, None), ("RECALL", "N", False, None)], [], ("recall", "quality_test_id", "quality_test")),
    ("AFFECTS", 2420, 785, False, [("RECALL", "M", False, None), ("FINISHED_LOT", "N", False, None)],
     [("units_at_recall", 18, 215), ("units_recovered", 340, 215), ("action_status", 300, 170)], ("recall_lot", "recall_id", "recall")),
    ("CAUSED_BY", 2215, 785, False, [("RECALL", "N", False, None), ("FINISHED_LOT", "1", False, None)], [], ("recall", "source_finished_lot_id", "finished_lot")),
    ("RAISED_ON", 2830, 700, False, [("RECALL", "N", False, None), ("SHIPMENT", "1", False, None)], [], ("recall", "source_shipment_id", "shipment")),
    ("TRACED_TO", 960, 560, False, [("RECALL", "N", False, "route_top"), ("INGREDIENT_LOT", "1", False, None)], [], ("recall", "source_ingredient_lot_id", "ingredient_lot")),
    ("STOCKED_AS", 2465, 1595, False, [("FINISHED_LOT", "1", False, None), ("INVENTORY", "N", True, None)], [], ("inventory", "finished_lot_id", "finished_lot")),
    ("STORES", 2865, B, False, [("WAREHOUSE", "1", False, None), ("INVENTORY", "N", True, None)], [], ("inventory", "warehouse_id", "warehouse")),
    ("DISPATCHES", 3105, 1595, False, [("WAREHOUSE", "1", False, None), ("SHIPMENT", "N", True, None)], [], ("shipment", "origin_warehouse_id", "warehouse")),
    ("DELIVERED_TO", 3060, 785, False, [("RETAILER", "1", False, None), ("SHIPMENT", "N", True, None)], [], ("shipment", "retailer_id", "retailer")),
    ("CARRIES", 2705, M, False, [("FINISHED_LOT", "M", False, None), ("SHIPMENT", "N", True, None)],
     [("quantity_units", 90, 125)], ("shipment_item", "shipment_id", "shipment")),
    ("MONITORS", 3262, 1020, True, [("SHIPMENT", "1", False, None), ("TEMPERATURE_READING", "N", True, None)], [], ("temperature_reading", "shipment_id", "shipment")),
]
REL_ATTR_TABLE = {"CONSUMES": "batch_input", "AFFECTS": "recall_lot", "CARRIES": "shipment_item"}

# ----------------------------------------------------------------- verification against the catalog
for key, (_, table, *_r) in ENT.items():
    if table not in COLS: sys.exit(f"ER drift: table {table} missing")
    for a, kind, *_ in ATTR[key]:
        if kind == "derived":
            continue
        c = col(table, ALIAS.get((key, a), a))
        if kind in ("key", "partial") and not c["pk"]:
            sys.exit(f"ER drift: {table}.{a} drawn as key but is not part of the primary key")
for name, *_r, src in REL:
    t, fkcol, target = src
    c = col(t, fkcol)
    if not c["fk"] or c["fk"]["table"] != target:
        sys.exit(f"ER drift: relationship {name} expects {t}.{fkcol} -> {target}")
for rname, table in REL_ATTR_TABLE.items():
    for a, *_ in next(r for r in REL if r[0] == rname)[5]:
        col(table, a)
# weak entity: PK must be (owner FK + partial key)
tr_pk = sorted(k for k, v in COLS["temperature_reading"].items() if v["pk"])
assert tr_pk == ["recorded_at", "shipment_id"], tr_pk
print(f"verified: {len(ENT)} entities, {len(REL)} relationships, "
      f"{sum(len(v) for v in ATTR.values())} attributes against {len(COLS)} catalog tables")


# =============================================================================================
# Layout: fixed geometry (entities, relationships, connectors) first, then a collision-free
# solver places cardinality labels, notes and attribute ovals. A final checker re-validates.
# =============================================================================================
MARGIN = 8                       # minimum clear gap between any two drawn elements (px)
LEGEND = (40, 2262, W - 80, 250)

def tw(text, size):              # approximate rendered width for Times
    return sum(0.62 if ch in "mwMW_" else 0.5 if ch.islower() or ch == " " else 0.66 for ch in text) * size

def esc(s): return s.replace("&", "&amp;").replace("<", "&lt;")

def ent_box(key):
    label, _t, x, y, weak = ENT[key]
    rows = label.split("\n")
    return x, y, max(tw(r, 30) for r in rows) + 56, 78 if len(rows) == 1 else 104

IDENT = {r[0] for r in REL if r[3]}
def rel_size(name):
    return max(150, tw(name, 22) + (110 if name in IDENT else 70)), 104 if name in IDENT else 96

def clip_rect(cx, cy, w, h, tx, ty):
    dx, dy = tx - cx, ty - cy
    if dx == 0 and dy == 0: return cx, cy
    s = min((w / 2) / abs(dx) if dx else 1e9, (h / 2) / abs(dy) if dy else 1e9)
    return cx + dx * s, cy + dy * s

def clip_diamond(cx, cy, w, h, tx, ty):
    dx, dy = tx - cx, ty - cy
    s = 1 / (abs(dx) / (w / 2) + abs(dy) / (h / 2))
    return cx + dx * s, cy + dy * s

def clip_ellipse(cx, cy, rx, ry, tx, ty):
    dx, dy = tx - cx, ty - cy
    s = 1 / math.sqrt((dx / rx) ** 2 + (dy / ry) ** 2)
    return cx + dx * s, cy + dy * s

# ---------------------------------------------------------------- geometry primitives
def poly_of(kind, g, m=0.0):
    if kind == "ellipse":
        cx, cy, rx, ry = g
        return [(cx + (rx + m) * math.cos(t), cy + (ry + m) * math.sin(t)) for t in [i * math.pi / 24 for i in range(48)]]
    if kind == "rect":
        cx, cy, w, h = g
        return [(cx - w/2 - m, cy - h/2 - m), (cx + w/2 + m, cy - h/2 - m), (cx + w/2 + m, cy + h/2 + m), (cx - w/2 - m, cy + h/2 + m)]
    cx, cy, w, h = g             # diamond
    return [(cx, cy - h/2 - m), (cx + w/2 + m * 1.4, cy), (cx, cy + h/2 + m), (cx - w/2 - m * 1.4, cy)]

def inside(pt, poly):
    x, y = pt; c = False
    for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            c = not c
    return c

def seg_x(p1, p2, p3, p4):
    d = lambda a, b, c: (c[0] - a[0]) * (b[1] - a[1]) - (b[0] - a[0]) * (c[1] - a[1])
    d1, d2, d3, d4 = d(p3, p4, p1), d(p3, p4, p2), d(p1, p2, p3), d(p1, p2, p4)
    return ((d1 > 0) != (d2 > 0)) and ((d3 > 0) != (d4 > 0))

def poly_hit_seg(poly, a, b):
    if inside(a, poly) or inside(b, poly): return True
    return any(seg_x(a, b, p, q) for p, q in zip(poly, poly[1:] + poly[:1]))

def polys_overlap(A, B):
    return any(inside(p, B) for p in A) or any(inside(p, A) for p in B) or \
        any(seg_x(p, q, r, t) for p, q in zip(A, A[1:] + A[:1]) for r, t in zip(B, B[1:] + B[:1]))

def text_box(x, y, s_, size, m=0):
    w = tw(s_, size)
    return ("rect", (x, y, w + 2 * m, size + 2 * m))

def on_page(poly, keep_out_legend=True):
    lx, ly, lw, lh = LEGEND
    for x, y in poly:
        if x < 12 or y < 12 or x > W - 12 or y > H - 12: return False
    if keep_out_legend and polys_overlap(poly, poly_of("rect", (lx + lw / 2, ly + lh / 2, lw, lh), MARGIN)):
        return False
    return True

# ---------------------------------------------------------------- scene model
SHAPES = []      # (id, kind, geom)
SEGS = []        # (owners frozenset, a, b, double)
LABELS = []      # (id, x, y, text, size, weight, owners)

def add_seg(owners, a, b, double=False):
    SEGS.append((frozenset(owners), a, b, double))

for key in ENT:
    SHAPES.append((f"ent:{key}", "rect", ent_box(key)))
for name, rx, ry, ident, ends, rattrs, _src in REL:
    SHAPES.append((f"rel:{name}", "diamond", (rx, ry, *rel_size(name))))

CARD_SLOTS = []  # (owners, line a->b where b is at the entity border, card)
for name, rx, ry, ident, ends, rattrs, _src in REL:
    w, h = rel_size(name)
    for ent, card, total, via in ends:
        ex, ey, ew, eh = ent_box(ent)
        owners = {f"rel:{name}", f"ent:{ent}"}
        if via == "route_top":      # RECALL -> TRACED_TO, routed above the top row
            top = 92
            pts = [(ex - 100, ey - eh / 2), (ex - 100, top), (rx, top), (rx, ry - h / 2)]
            for a, b in zip(pts, pts[1:]): add_seg(owners, a, b, total)
            CARD_SLOTS.append((owners, (ex - 100, top), (ex - 100, ey - eh / 2), card))   # label beside RECALL
            continue
        a = clip_diamond(rx, ry, w, h, ex, ey)
        b = clip_rect(ex, ey, ew, eh, rx, ry)
        add_seg(owners, a, b, total)
        CARD_SLOTS.append((owners, a, b, card))

def blocked(poly, own=frozenset(), ignore_shapes=(), check_segs=True, seg_owner_skip=None):
    """True if the polygon collides with any shape (+margin), segment or label not excluded."""
    for sid, k, g in SHAPES:
        if sid in ignore_shapes: continue
        if polys_overlap(poly, poly_of(k, g, MARGIN)): return True
    if check_segs:
        for owners, a, b, _d in SEGS:
            if seg_owner_skip is not None and seg_owner_skip(owners): continue
            if poly_hit_seg(poly, a, b): return True
    for lid, x, y, s_, size, _w, _o in LABELS:
        if lid in ignore_shapes: continue
        if polys_overlap(poly, poly_of(*text_box(x, y, s_, size, MARGIN / 2))): return True
    return False

# --- cardinality labels: slide along the connector near the entity, either side ----------
for owners, a, b, card in CARD_SLOTS:
    L = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
    ux, uy = (a[0] - b[0]) / L, (a[1] - b[1]) / L          # from entity border toward the diamond
    nx, ny = -uy, ux
    placed = False
    for dist in range(30, 150, 6):
        for side in (1, -1):
            for off in (20, 28, 36):
                x, y = b[0] + ux * dist + nx * off * side, b[1] + uy * dist + ny * off * side
                box = poly_of(*text_box(x, y, card, 27, 3))
                if not on_page(box): continue
                if blocked(box, seg_owner_skip=lambda o: False): continue
                LABELS.append((f"card:{'/'.join(sorted(owners))}", x, y, card, 27, "bold", owners))
                placed = True; break
            if placed: break
        if placed: break
    if not placed: sys.exit(f"layout: no room for cardinality label {card} on {owners}")

# --- XOR notes ---------------------------------------------------------------------------
for hint, note in [((1655, 640), "XOR: exactly one"), ((2650, 560), "XOR: exactly one source")]:
    for r in range(0, 300, 10):
        done = False
        for t in range(0, 360, 20):
            x, y = hint[0] + r * math.cos(math.radians(t)), hint[1] + r * math.sin(math.radians(t))
            box = poly_of(*text_box(x, y, note, 22, 4))
            if on_page(box) and not blocked(box):
                LABELS.append((f"note:{note}", x, y, note, 22, "normal", set())); done = True; break
        if done: break
    else:
        sys.exit(f"layout: no room for note {note}")

# --- attribute ovals: search outward from the preferred angle/radius ----------------------
ATTR_PLACED = []   # (owner_id, label, kind, cx, cy, rx, ry, conn_a, conn_b)

def owner_geom(owner_id):
    return next((k, g) for sid, k, g in SHAPES if sid == owner_id)

def place_attr(owner_id, label, kind, ang0, r0):
    ok, og = owner_geom(owner_id)
    ox, oy = og[0], og[1]
    rx, ry = max(62, tw(label, 25) / 2 + 26), 32
    aid = f"attr:{owner_id}:{label}"
    tried = []
    for dr in range(-40, 281, 20):
        for da in range(-180, 181, 6):
            r, ang = r0 + dr, ang0 + da
            if r < 120: continue
            tried.append((abs(da) * 3 + abs(dr) * (1 if dr > 0 else 2), r, ang))
    for _score, r, ang in sorted(tried):
        cx, cy = ox + r * math.cos(math.radians(ang)), oy - r * math.sin(math.radians(ang))
        oval = poly_of("ellipse", (cx, cy, rx, ry), MARGIN / 2)
        if not on_page(oval): continue
        if blocked(oval): continue
        a = clip_ellipse(cx, cy, rx, ry, ox, oy)
        b = clip_rect(ox, oy, og[2], og[3], cx, cy) if ok == "rect" else clip_diamond(ox, oy, og[2], og[3], cx, cy)
        # the connector may touch only its own oval and its owner
        hit = False
        for sid, k, g in SHAPES:
            if sid == owner_id: continue
            if poly_hit_seg(poly_of(k, g, 3), a, b): hit = True; break
        if not hit:
            for owners, p, q, _d in SEGS:
                if owner_id in owners and (p == b or q == b): continue
                if seg_x(a, b, p, q): hit = True; break
        if not hit:
            for lid, x, y, s_, size, _w, _o in LABELS:
                if poly_hit_seg(poly_of(*text_box(x, y, s_, size, 2)), a, b): hit = True; break
        if hit: continue
        SHAPES.append((aid, "ellipse", (cx, cy, rx, ry)))
        add_seg({owner_id, aid}, a, b)
        ATTR_PLACED.append((owner_id, label, kind, cx, cy, rx, ry))
        return
    sys.exit(f"layout: no collision-free spot for attribute {label} of {owner_id}")

for key in ENT:
    for a, kind, ang, r in ATTR[key]:
        place_attr(f"ent:{key}", a, kind, ang, r)
for name, rx, ry, ident, ends, rattrs, _src in REL:
    for a, ang, r in rattrs:
        place_attr(f"rel:{name}", a, "plain", ang, r)

# ---------------------------------------------------------------- independent final check
def final_check():
    issues = []
    for i, (ida, ka, ga) in enumerate(SHAPES):
        pa = poly_of(ka, ga, MARGIN / 2)
        if not on_page(pa): issues.append(f"off-page or on legend: {ida}")
        for idb, kb, gb in SHAPES[i + 1:]:
            if polys_overlap(pa, poly_of(kb, gb, MARGIN / 2)): issues.append(f"shape overlap: {ida} <> {idb}")
    for owners, a, b, _d in SEGS:
        for sid, k, g in SHAPES:
            if sid in owners: continue
            if poly_hit_seg(poly_of(k, g, 1), a, b): issues.append(f"line {'/'.join(sorted(owners))} crosses {sid}")
    for lid, x, y, s_, size, _w, owners in LABELS:
        box = poly_of(*text_box(x, y, s_, size))
        for sid, k, g in SHAPES:
            if polys_overlap(box, poly_of(k, g, 1)): issues.append(f"label {lid} touches {sid}")
        for o2, a, b, _d in SEGS:
            if poly_hit_seg(box, a, b): issues.append(f"label {lid} sits on line {'/'.join(sorted(o2))}")
    crossings = sum(1 for i, (oa, a1, a2, _) in enumerate(SEGS) for ob, b1, b2, _2 in SEGS[i + 1:]
                    if not (oa & ob) and seg_x(a1, a2, b1, b2))
    return sorted(set(issues)), crossings

ISSUES, CROSSINGS = final_check()
print(f"layout check: {len(ISSUES)} overlap issue(s), {CROSSINGS} connector crossing(s)")
for i in ISSUES: print("  -", i)
if ISSUES: sys.exit("layout check failed")

# =============================================================================================
# Rendering
# =============================================================================================
lines_layer, shapes_layer, text_layer = [], [], []

def svg_text(x, y, s, size, weight="normal", underline=None, anchor="middle"):
    text_layer.append(f'<text x="{x:.1f}" y="{y:.1f}" font-family="{FONT}" font-size="{size}" font-weight="{weight}" '
                      f'text-anchor="{anchor}" dominant-baseline="central" fill="#111">{esc(s)}</text>')
    if underline:
        w = tw(s, size)
        dash = ' stroke-dasharray="7 5"' if underline == "dashed" else ""
        text_layer.append(f'<line x1="{x - w/2:.1f}" y1="{y + size*0.55:.1f}" x2="{x + w/2:.1f}" y2="{y + size*0.55:.1f}" stroke="#111" stroke-width="2"{dash}/>')

for owners, (x1, y1), (x2, y2), double in SEGS:
    if double:
        L = math.hypot(x2 - x1, y2 - y1) or 1
        ox, oy = -(y2 - y1) / L * 4.5, (x2 - x1) / L * 4.5
        for k in (1, -1):
            lines_layer.append(f'<line x1="{x1+k*ox:.1f}" y1="{y1+k*oy:.1f}" x2="{x2+k*ox:.1f}" y2="{y2+k*oy:.1f}" stroke="#111" stroke-width="2.4"/>')
    else:
        lines_layer.append(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="#111" stroke-width="2.4"/>')

for key, (label, table, x, y, weak) in ENT.items():
    cx, cy, w, h = ent_box(key)
    shapes_layer.append(f'<rect x="{cx-w/2:.1f}" y="{cy-h/2:.1f}" width="{w:.1f}" height="{h}" fill="#fff" stroke="#111" stroke-width="2.6"/>')
    if weak:
        shapes_layer.append(f'<rect x="{cx-w/2+8:.1f}" y="{cy-h/2+8:.1f}" width="{w-16:.1f}" height="{h-16}" fill="none" stroke="#111" stroke-width="2.2"/>')
    rows = label.split("\n")
    for i, r in enumerate(rows):
        svg_text(cx, cy + (i - (len(rows) - 1) / 2) * 34, r, 30, "bold")

for name, rx, ry, ident, ends, rattrs, _src in REL:
    w, h = rel_size(name)
    shapes_layer.append(f'<polygon points="{rx},{ry-h/2} {rx+w/2},{ry} {rx},{ry+h/2} {rx-w/2},{ry}" fill="#fff" stroke="#111" stroke-width="2.4"/>')
    if ident:
        shapes_layer.append(f'<polygon points="{rx},{ry-h/2+10} {rx+w/2-18},{ry} {rx},{ry+h/2-10} {rx-w/2+18},{ry}" fill="none" stroke="#111" stroke-width="2"/>')
    svg_text(rx, ry, name, 21, "bold")

for owner_id, label, kind, cx, cy, rx, ry in ATTR_PLACED:
    dash = ' stroke-dasharray="9 6"' if kind == "derived" else ""
    shapes_layer.append(f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="{rx:.1f}" ry="{ry}" fill="#fff" stroke="#111" stroke-width="2.2"{dash}/>')
    svg_text(cx, cy, label, 25, underline={"key": "solid", "partial": "dashed"}.get(kind))

for lid, x, y, s_, size, weight, _o in LABELS:
    svg_text(x, y, s_, size, weight)

# ---------------------------------------------------------------- title + legend
LX, LY, LW, LH = LEGEND
shapes_layer.append(f'<rect x="{LX}" y="{LY}" width="{LW}" height="{LH}" fill="#fff" stroke="#111" stroke-width="2"/>')
svg_text(LX + 30, LY + 42, "FoodTrace — Conceptual ER Diagram (Chen notation)", 34, "bold", anchor="start")
svg_text(LX + 30, LY + 88, "Derived from the implemented Supabase PostgreSQL schema · 14 entities + 1 weak entity · 21 relationships · principal attributes shown", 24, anchor="start")
svg_text(LX + 30, LY + 124, "M:N relationships CONSUMES, CARRIES, AFFECTS are implemented as BATCH_INPUT, SHIPMENT_ITEM, RECALL_LOT.", 24, anchor="start")
svg_text(LX + 30, LY + 160, "Derived: score = supplier_scorecard(), remaining_qty = ingredient_lot_remaining(), yield_pct = v_production_batch_history.", 24, anchor="start")
svg_text(LX + 30, LY + 196, "Cardinality is printed next to each participating entity (1, N or M). Every column is listed in the relational schema.", 24, anchor="start")
legend = [
    ("rect", "Entity"), ("wrect", "Weak entity"), ("diamond", "Relationship"), ("ddiamond", "Identifying relationship"),
    ("oval", "Attribute"), ("key", "Key attribute"), ("partial", "Partial key"), ("derived", "Derived attribute"),
    ("total", "Total participation"), ("partialp", "Partial participation"),
]
gx, gy = LX + 1840, LY + 62
for i, (kind, label) in enumerate(legend):
    col_i, row_i = divmod(i, 5)
    x, y = gx + col_i * 860, gy + row_i * 40
    if kind in ("rect", "wrect"):
        shapes_layer.append(f'<rect x="{x}" y="{y-14}" width="70" height="28" fill="#fff" stroke="#111" stroke-width="2"/>')
        if kind == "wrect":
            shapes_layer.append(f'<rect x="{x+5}" y="{y-9}" width="60" height="18" fill="none" stroke="#111" stroke-width="1.6"/>')
    elif kind in ("diamond", "ddiamond"):
        shapes_layer.append(f'<polygon points="{x+35},{y-17} {x+70},{y} {x+35},{y+17} {x},{y}" fill="#fff" stroke="#111" stroke-width="2"/>')
        if kind == "ddiamond":
            shapes_layer.append(f'<polygon points="{x+35},{y-11} {x+60},{y} {x+35},{y+11} {x+10},{y}" fill="none" stroke="#111" stroke-width="1.6"/>')
    elif kind in ("oval", "key", "partial", "derived"):
        dash = ' stroke-dasharray="6 4"' if kind == "derived" else ""
        shapes_layer.append(f'<ellipse cx="{x+35}" cy="{y}" rx="35" ry="16" fill="#fff" stroke="#111" stroke-width="2"{dash}/>')
        if kind in ("key", "partial"):
            dash2 = ' stroke-dasharray="5 4"' if kind == "partial" else ""
            shapes_layer.append(f'<line x1="{x+18}" y1="{y+7}" x2="{x+52}" y2="{y+7}" stroke="#111" stroke-width="2"{dash2}/>')
    elif kind == "total":
        shapes_layer.append(f'<line x1="{x}" y1="{y-4}" x2="{x+70}" y2="{y-4}" stroke="#111" stroke-width="2.2"/><line x1="{x}" y1="{y+4}" x2="{x+70}" y2="{y+4}" stroke="#111" stroke-width="2.2"/>')
    elif kind == "partialp":
        shapes_layer.append(f'<line x1="{x}" y1="{y}" x2="{x+70}" y2="{y}" stroke="#111" stroke-width="2.2"/>')
    svg_text(x + 88, y, label, 23, anchor="start")

svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
       f'<rect width="{W}" height="{H}" fill="#fff"/>', *lines_layer, *shapes_layer, *text_layer, "</svg>"]
open(OUT, "w").write("\n".join(svg))
print("wrote", os.path.relpath(OUT))
