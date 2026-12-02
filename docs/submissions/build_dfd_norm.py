#!/usr/bin/env python3
"""Builds dfd.html and normalization.html for FoodTrace (drawn as inline SVG), to be printed to PDF with Chrome."""
import html, json, math, os
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
FONT = "'Avenir Next', 'Helvetica Neue', Arial, sans-serif"
esc = html.escape

# =================================================================================================
# DFD drawing helpers
# =================================================================================================


class Canvas:
    def __init__(self, w, h, color):
        self.w, self.h, self.color = w, h, color
        self.shapes, self.back, self.front = [], [], []

    # ---- shapes ---------------------------------------------------------------------------------
    def entity(self, cx, cy, label, w=170, h=58, fill=None):
        fill = fill or self.color
        x, y = cx - w / 2, cy - h / 2
        self.shapes.append(("rect", x, y, w, h))
        self.front.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="9" fill="{fill}"/>')
        self.front.append(self._lines(cx, cy, label, 14, "#fff", 700))

    def process(self, cx, cy, r, num, label):
        self.shapes.append(("circle", cx, cy, r))
        cy_line = cy - r * 0.52
        half = math.sqrt(r * r - (cy_line - cy) ** 2)
        self.front.append(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{self.color}"/>')
        self.front.append(f'<line x1="{cx - half}" y1="{cy_line}" x2="{cx + half}" y2="{cy_line}" stroke="#fff" stroke-width="1.4"/>')
        self.front.append(f'<text x="{cx}" y="{cy_line - 6}" text-anchor="middle" font-size="11" fill="#fff" font-weight="600">{num}</text>')
        self.front.append(self._lines(cx, cy + r * 0.2, label, 12.5 if r > 55 else 11.5, "#fff", 700))

    def store(self, x, y, w, sid, label, dup=False, h=34):
        self.shapes.append(("rect", x, y, w, h))
        c = "#222"
        s = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#fff"/>',
             f'<path d="M{x + w},{y} H{x} V{y + h} H{x + w}" fill="none" stroke="{c}" stroke-width="1.6"/>',
             f'<line x1="{x + 36}" y1="{y}" x2="{x + 36}" y2="{y + h}" stroke="{c}" stroke-width="1.6"/>',
             f'<text x="{x + 18}" y="{y + h / 2 + 4.5}" text-anchor="middle" font-size="12" font-weight="700">{sid}</text>',
             f'<text x="{x + 46}" y="{y + h / 2 + 4.5}" font-size="13">{esc(label)}</text>']
        if dup:
            s.append(f'<line x1="{x + 6}" y1="{y}" x2="{x + 6}" y2="{y + h}" stroke="{c}" stroke-width="1.6"/>')
        self.front.append("".join(s))

    # ---- flows ----------------------------------------------------------------------------------
    def _inside(self, p):
        for s in self.shapes:
            if s[0] == "rect" and s[1] <= p[0] <= s[1] + s[3] and s[2] <= p[1] <= s[2] + s[4]:
                return s
            if s[0] == "circle" and math.dist(p, (s[1], s[2])) <= s[3]:
                return s
        return None

    @staticmethod
    def _contains(s, p):
        if s[0] == "rect":
            return s[1] <= p[0] <= s[1] + s[3] and s[2] <= p[1] <= s[2] + s[4]
        return math.dist(p, (s[1], s[2])) <= s[3]

    def _clip(self, a, b, s):
        """a inside shape s, b outside: return the boundary point on segment a→b."""
        lo, hi = 0.0, 1.0
        for _ in range(40):
            mid = (lo + hi) / 2
            p = (a[0] + (b[0] - a[0]) * mid, a[1] + (b[1] - a[1]) * mid)
            lo, hi = (mid, hi) if self._contains(s, p) else (lo, mid)
        return (a[0] + (b[0] - a[0]) * hi, a[1] + (b[1] - a[1]) * hi)

    def flow(self, pts, label="", lab=None, size=11.5):
        pts = [tuple(p) for p in pts]
        s0, s1 = self._inside(pts[0]), self._inside(pts[-1])
        if s0:
            pts[0] = self._clip(pts[0], pts[1], s0)
        if s1:
            pts[-1] = self._clip(pts[-1], pts[-2], s1)
        d = "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in pts)
        self.back.append(f'<path d="{d}" fill="none" stroke="#1a1a1a" stroke-width="1.5" stroke-linejoin="round" marker-end="url(#ah)"/>')
        if not label:
            return
        segs = list(zip(pts, pts[1:]))
        a, b = max(segs, key=lambda s: math.dist(*s))
        mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        horiz = abs(a[1] - b[1]) < 1
        if lab is None:
            lab = "above" if horiz else "right"
        if isinstance(lab, tuple):
            x, y, anchor = lab
            self._label(x, y, label, anchor, size)
        elif lab == "above":
            self._label(mx, my - 6, label, "middle", size)
        elif lab == "below":
            self._label(mx, my + 14, label, "middle", size)
        elif lab == "right":
            self._label(mx + 6, my + 4, label, "start", size)
        elif lab == "left":
            self._label(mx - 6, my + 4, label, "end", size)
        elif lab in ("rotl", "rotr"):
            x = mx - 6 if lab == "rotl" else mx + 6 + size
            self.front.append(f'<text transform="translate({x:.1f},{my:.1f}) rotate(-90)" text-anchor="middle" font-size="{size}" '
                              f'class="halo">{esc(label)}</text>')

    def _label(self, x, y, text, anchor, size):
        lines = text.split("\n")
        for i, line in enumerate(lines):
            self.front.append(f'<text x="{x:.1f}" y="{y - (len(lines) - 1 - i) * (size + 2):.1f}" text-anchor="{anchor}" '
                              f'font-size="{size}" class="halo">{esc(line)}</text>')

    @staticmethod
    def _lines(cx, cy, label, size, fill, weight):
        lines = label.split("\n")
        y0 = cy - (len(lines) - 1) * (size + 2) / 2 + size * 0.36
        return "".join(f'<text x="{cx}" y="{y0 + i * (size + 2):.1f}" text-anchor="middle" font-size="{size}" fill="{fill}" '
                       f'font-weight="{weight}">{esc(l)}</text>' for i, l in enumerate(lines))

    def svg(self):
        return (f'<svg viewBox="0 0 {self.w} {self.h}" xmlns="http://www.w3.org/2000/svg" font-family="{FONT}">'
                '<defs><marker id="ah" viewBox="0 0 10 10" refX="9.5" refY="5" markerWidth="7" markerHeight="7" orient="auto">'
                '<path d="M0,0 L10,5 L0,10 z" fill="#1a1a1a"/></marker></defs>'
                '<style>.halo{paint-order:stroke;stroke:#fff;stroke-width:4px;stroke-linejoin:round}</style>'
                + "".join(self.back) + "".join(self.front) + "</svg>")


# ------------------------------------------------------------------------------------------------- level 0
def level0(noai=False):
    c = Canvas(1000, 470 if noai else 600, "#1e2b25")
    c.store(355, 24, 290, "D", "FoodTrace database (Supabase)")
    c.process(500, 300, 130, "0.0", "FoodTrace")
    left = [(205, "Supplier", "Lot delivery details", "Lot code and status"),
            (300, "Manufacturer", "Batch plan, lots used", "Trace report"),
            (395, "Quality\ninspector", "Lab results" if noai else "Lab results, report photo",
             "Test status, recall notice" if noai else "Risk ranking, recall notice")]
    right = [(205, "Warehouse\nmanager", "Receipts, dispatches", "Stock levels, expiry alerts"),
             (300, "Retailer", "Units returned", "Shipments, recall alerts"),
             (395, "Consumer", "QR code on the pack", "Product passport")]
    for y, name, fin, fout in left:
        c.entity(105, y, name)
        c.flow([(105, y - 10), (500, y - 10)], fin)
        c.flow([(500, y + 10), (105, y + 10)], fout, "below")
    for y, name, fin, fout in right:
        c.entity(895, y, name)
        c.flow([(895, y - 10), (500, y - 10)], fin)
        c.flow([(500, y + 10), (895, y + 10)], fout, "below")
    c.flow([(482, 300), (482, 40)], "Save records", "rotl")
    c.flow([(518, 40), (518, 300)], "Query results", "rotr")
    if noai:
        return c.svg()
    c.entity(500, 560, "Gemini AI", w=190, h=50)
    c.flow([(482, 300), (482, 560)], "Question, image", "rotl", 10.5)
    c.flow([(518, 560), (518, 300)], "Answer, fields", "rotr", 10.5)
    return c.svg()


# ------------------------------------------------------------------------------------------------- level 1
def level1(noai=False):
    SX, SW = 712, 270
    rows = [
        ("1.0", "Receive\ningredient lots", "Supplier", "Delivery details", "Lot code, status",
         [(-24, "D1", "Suppliers & farms", False, "in", "Supplier, farm"),
          (24, "D2", "Ingredient lots", False, "out", "New lot")]),
        ("2.0", "Record\nproduction", "Manufacturer", "Batch plan, lots used", "Batch and lot codes",
         [(-24, "D2", "Ingredient lots", True, "in", "Remaining stock"),
          (24, "D3", "Batches & finished lots", False, "out", "Batch, inputs, packs")]),
        ("3.0", "Test quality,\nrank risk", "Quality\ninspector", "Lab results", "Risk ranking",
         [(-32, "D4", "Quality tests", False, "both", ("Test result", "Past results")),
          (32, "D2", "Ingredient lots", True, "both", ("Hold / reject", "Delivery history"))]),
        ("4.0", "Store and\nship stock", "Warehouse\nmanager", "Receipts, dispatches", "Stock levels, expiry",
         [(-32, "D5", "Inventory & movements", False, "both", ("Stock change", "Stock on hand")),
          (32, "D6", "Shipments & temperatures", False, "out", "Shipment, readings")]),
        ("5.0", "Trace and\nrecall", "Retailer", "Units returned", "Recall alert",
         [(-44, "D3", "Batches & finished lots", True, "in", "Lot links"),
          (0, "D6", "Shipments & temperatures", True, "in", "Who received it"),
          (44, "D7", "Recalls", False, "out", "Recall, affected lots")]),
        ("6.0", "Ask AI\n(Copilot, Snap)", "Staff user", "Question, report photo", "Answer, recall notice", None),
        ("7.0", "Verify a pack\n(public)", "Consumer", "QR code", "Product passport",
         [(-22, "D3", "Batches & finished lots", True, "in", "Lot and product"),
          (22, "D4", "Quality tests", True, "in", "Test results")]),
    ]
    if noai:
        rows = [r for r in rows if r[0] != "6.0"]
        rows[2] = ("3.0", "Test\nquality", "Quality\ninspector", "Lab results", "Test status", rows[2][5])
        rows[-1] = ("6.0",) + rows[-1][1:]
    c = Canvas(1000, 90 + (len(rows) - 1) * 152 + 70, "#1f8a63")
    for i, (num, name, ent, fin, fout, stores) in enumerate(rows):
        cy = 90 + i * 152
        c.process(500, cy, 60, num, name)
        c.entity(105, cy, ent)
        c.flow([(105, cy - 10), (500, cy - 10)], fin)
        c.flow([(500, cy + 10), (105, cy + 10)], fout, "below")
        if stores is None:  # AI row: Gemini on the right plus read-only access to every store
            c.entity(SX + SW / 2, cy - 34, "Gemini AI", w=SW, h=40)
            c.flow([(500, cy - 41), (SX + 40, cy - 41)], "Prompt, image", (640, cy - 46, "middle"))
            c.flow([(SX + 40, cy - 27), (500, cy - 27)], "Answer, fields", (640, cy - 14, "middle"))
            c.store(SX, cy + 17, SW, "D", "All stores D1–D7 (read only)")
            c.flow([(SX + 40, cy + 34), (500, cy + 34)], "Matching records")
            continue
        for off, sid, sname, dup, d, lab in stores:
            y = cy + off
            c.store(SX, y - 17, SW, sid, sname, dup)
            if d == "both":
                c.flow([(500, y - 7), (SX + 40, y - 7)], lab[0], (640, y - 12, "middle"))
                c.flow([(SX + 40, y + 7), (500, y + 7)], lab[1], (640, y + 21, "middle"))
            elif d == "out":
                c.flow([(500, y), (SX + 40, y)], lab, (640, y - 5, "middle"))
            else:
                c.flow([(SX + 40, y), (500, y)], lab, (640, y - 5, "middle"))
    return c.svg()


# ------------------------------------------------------------------------------------------------- level 2
XS = [245, 410, 575, 740, 905]
R2 = 46


def chain(c, nums, names, links, entity, ent_in):
    c.entity(70, 200, entity, w=110, h=54)
    for x, n, name in zip(XS, nums, names):
        c.process(x, 200, R2, n, name)
    c.flow([(70, 200), (XS[0], 200)], ent_in)
    for a, b, lab in zip(XS, XS[1:], links):
        c.flow([(a, 200), (b, 200)], lab, size=10.5)


def store_above(c, x, sid, name, d, lab, dup=False, dx=0):
    c.store(x - 80, 50, 160, sid, name, dup)
    pts = [(x + dx, 200), (x + dx, 67)] if d == "out" else [(x + dx, 67), (x + dx, 200)]
    c.flow(pts, lab, "right", 10.5)


def store_below(c, x, sid, name, d, lab, dup=False, dx=0):
    c.store(x - 80, 300, 160, sid, name, dup)
    pts = [(x + dx, 200), (x + dx, 317)] if d == "out" else [(x + dx, 317), (x + dx, 200)]
    c.flow(pts, lab, "right", 10.5)


def level2_quality():
    c = Canvas(1000, 395, "#6b4fc8")
    chain(c, ["3.1", "3.2", "3.3", "3.4", "3.5"],
          ["Record\ntest", "Compare\nwith limits", "Hold the\nlot", "Learn from\npast tests", "Score and\nrank lots"],
          ["Values", "Failed", "Outcome", "Weights"], "Quality\ninspector", "Lab result")
    store_above(c, XS[0], "D4", "Quality tests", "out", "Save test")
    store_above(c, XS[2], "D2", "Ingredient lots", "out", "On hold", dup=True)
    store_above(c, XS[3], "D4", "Quality tests", "in", "Past results", dup=True)
    store_below(c, XS[3], "D2", "Ingredient lots", "in", "Supplier, delays", dup=True)
    store_above(c, XS[4], "D2", "Ingredient lots", "in", "Open lots", dup=True)
    c.flow([(XS[4], 200), (XS[4], 372), (70, 372), (70, 200)], "Risk ranking")
    return c.svg()


def level2_quality_plain():
    c = Canvas(1000, 395, "#6b4fc8")
    chain(c, ["3.1", "3.2", "3.3", "3.4"],
          ["Record\ntest", "Compare\nwith limits", "Hold the\nlot", "Update\nsupplier score"],
          ["Values", "Failed", "Outcome"], "Quality\ninspector", "Lab result")
    store_above(c, XS[0], "D4", "Quality tests", "out", "Save test")
    store_above(c, XS[2], "D2", "Ingredient lots", "out", "On hold", dup=True)
    store_above(c, XS[3], "D4", "Quality tests", "in", "Past results", dup=True)
    store_below(c, XS[3], "D1", "Suppliers & farms", "in", "Supplier", dup=True)
    c.flow([(XS[3], 200), (885, 200), (885, 372), (70, 372), (70, 200)], "Supplier scores")
    return c.svg()


def level2_stock():
    c = Canvas(1000, 395, "#6b4fc8")
    chain(c, ["4.1", "4.2", "4.3", "4.4", "4.5"],
          ["Receive\npacked lots", "Pick stock\n(FEFO)", "Dispatch\nshipment", "Track the\ntrip", "Confirm\ndelivery"],
          ["Stock", "Picked lots", "On the road", "Arrived"], "Warehouse\nmanager", "Packed lots")
    store_above(c, XS[0], "D5", "Inventory", "out", "Receipt")
    store_above(c, XS[1], "D3", "Batches & packs", "in", "Expiry dates", dup=True)
    store_below(c, XS[1], "D5", "Inventory", "in", "Stock on hand", dup=True)
    store_above(c, XS[2], "D6", "Shipments", "out", "Shipment")
    store_below(c, XS[2], "D5", "Inventory", "out", "Dispatch", dup=True)
    store_above(c, XS[3], "D6", "Shipments", "out", "Status, readings", dup=True)
    c.entity(XS[4], 335, "Retailer", w=120, h=50)
    c.flow([(XS[4] - 12, 200), (XS[4] - 12, 335)], "Delivery note", "left", 10.5)
    c.flow([(XS[4] + 12, 335), (XS[4] + 12, 200)], "Received", "right", 10.5)
    return c.svg()


def level2_recall():
    c = Canvas(1000, 395, "#6b4fc8")
    chain(c, ["5.1", "5.2", "5.3", "5.4", "5.5"],
          ["Find the\nsource lot", "Trace\nforward", "Measure\nimpact", "Confirm\nrecall", "Alert\nretailers"],
          ["Source lot", "Affected", "Impact", "Recalled"], "Quality\ninspector", "Lot code")
    store_above(c, XS[0], "D2", "Ingredient lots", "in", "Lot", dup=True)
    store_above(c, XS[1], "D3", "Batches & packs", "in", "Batch inputs", dup=True)
    store_above(c, XS[2], "D6", "Shipments", "in", "Shipments", dup=True)
    store_below(c, XS[2], "D5", "Inventory", "in", "Stock on hand", dup=True)
    store_above(c, XS[3], "D7", "Recalls", "out", "Recall + lots")
    store_below(c, XS[3], "D5", "Inventory", "out", "Quarantine", dup=True)
    c.entity(XS[4], 335, "Retailer", w=120, h=50)
    c.flow([(XS[4] - 12, 200), (XS[4] - 12, 335)], "Recall alert", "left", 10.5)
    c.flow([(XS[4] + 12, 335), (XS[4] + 12, 200)], "Returns", "right", 10.5)
    return c.svg()


def level2_snap():
    c = Canvas(1000, 395, "#6b4fc8")
    chain(c, ["6.1", "6.2", "6.3", "6.4", "6.5"],
          ["Read report\nwith AI", "Check\nlimits", "Find lot,\nimpact", "Draft\nnotice", "Save as\ntest"],
          ["Values", "Verdict", "Impact", "Confirm"], "Quality\ninspector", "Report photo")
    for x in (XS[0], XS[3]):
        c.entity(x, 62, "Gemini AI", w=150, h=40)
    c.flow([(XS[0] - 10, 200), (XS[0] - 10, 62)], "Image", "left", 10.5)
    c.flow([(XS[0] + 10, 62), (XS[0] + 10, 200)], "Fields", "right", 10.5)
    c.flow([(XS[3] - 10, 200), (XS[3] - 10, 62)], "Facts", "left", 10.5)
    c.flow([(XS[3] + 10, 62), (XS[3] + 10, 200)], "EN + HI text", "right", 10.5)
    store_above(c, XS[2], "D2", "Ingredient lots", "in", "Lot", dup=True)
    store_below(c, XS[2], "D6", "Shipments", "in", "Retailers", dup=True)
    store_below(c, XS[4], "D4", "Quality tests", "out", "Test record", dup=True)
    c.flow([(XS[3], 200), (XS[3], 372), (70, 372), (70, 200)], "Recall notice (English + Hindi)")
    return c.svg()


def legend():
    c = Canvas(1000, 70, "#1f8a63")
    c.entity(80, 35, "Entity", w=120, h=40, fill="#555")
    c.front.append(f'<text x="150" y="40" font-size="12">External entity</text>')
    c.front.append('<circle cx="330" cy="35" r="26" fill="#555"/><text x="330" y="40" text-anchor="middle" font-size="11" fill="#fff" font-weight="700">1.0</text>')
    c.front.append('<text x="366" y="40" font-size="12">Process</text>')
    c.store(460, 18, 150, "D1", "Data store")
    c.store(660, 18, 150, "D1", "Same store again", dup=True)
    c.flow([(850, 35), (960, 35)], "")
    c.front.append('<text x="905" y="58" text-anchor="middle" font-size="12">Data flow</text>')
    return c.svg()


def banner(title):
    leaf = ('<svg viewBox="0 0 40 40" width="34" height="34"><path d="M8 32 C8 14 20 6 34 6 C34 22 26 34 8 32 Z" fill="none" '
            'stroke="#fff" stroke-width="2.6"/><path d="M8 32 L24 16" stroke="#fff" stroke-width="2.6"/></svg>')
    return f'<div class="banner">{leaf}<span>{title}</span>{leaf}</div>'


DFD_CSS = f"""
@page {{ size: Letter; margin: 0.45in 0.5in; }}
* {{ box-sizing: border-box; }}
body {{ margin: 0; font-family: {FONT}; color: #111; }}
.page {{ break-after: page; }}
.page:last-child {{ break-after: auto; }}
.banner {{ background: #8fd16a; color: #fff; display: flex; align-items: center; justify-content: center; gap: 28px;
          height: 62px; font-size: 28px; font-weight: 800; letter-spacing: .3px; margin-bottom: 14px; }}
h2 {{ text-align: center; font-size: 30px; font-weight: 500; text-decoration: underline; text-underline-offset: 6px;
      margin: 14px 0 6px; }}
h3 {{ font-size: 14px; margin: 8px 0 0; }}
p.cap {{ font-size: 11.5px; color: #333; margin: 2px 0 8px; text-align: center; }}
svg {{ display: block; width: 100%; height: auto; }}
.banner svg {{ width: 34px; height: 34px; flex: none; }}
"""


def dfd_html():
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>FoodTrace – Data Flow Diagram</title>
<style>{DFD_CSS}</style></head><body>
<section class="page">{banner("Data Flow Diagram")}
<h2>Level 0</h2>
<p class="cap">Context diagram: the whole of FoodTrace as one process, and the people and services it exchanges data with.</p>
{level0()}
<h3 style="margin-top:26px">Symbols used</h3>
{legend()}
</section>
<section class="page">{banner("Data Flow Diagram")}
<h2 style="margin-top:4px">Level 1</h2>
{level1()}
</section>
<section class="page">{banner("Data Flow Diagram")}
<h2 style="margin-top:2px">Level 2</h2>
<h3>3.0 Test quality, rank risk</h3>{level2_quality()}
<h3 style="margin-top:34px">4.0 Store and ship stock</h3>{level2_stock()}
</section>
<section class="page">{banner("Data Flow Diagram")}
<h2 style="margin-top:2px">Level 2 (continued)</h2>
<h3>5.0 Trace and recall</h3>{level2_recall()}
<h3 style="margin-top:34px">6.0 Snap-to-Recall (part of Ask AI)</h3>{level2_snap()}
</section>
</body></html>"""


# =================================================================================================
# Normalisation
# =================================================================================================
cat = json.load(open(os.path.join(HERE, "..", "..", "diagrams", "source", "schema.json")))
COLS = defaultdict(list)
for col in sorted(cat, key=lambda c: (c["table"], c["pos"])):
    COLS[col["table"]].append(col["column"])
PK = defaultdict(list)
for col in cat:
    if col["pk"]:
        PK[col["table"]].append(col["column"])
for t in PK:
    PK[t].sort(key=lambda c: COLS[t].index(c))

ALT = {  # business key shown as FD2 (other candidate keys listed in the note)
    "farm": ["farm_code"], "supplier": ["supplier_code"], "ingredient": ["ingredient_code"], "factory": ["factory_code"],
    "ingredient_lot": ["lot_code"], "product": ["sku"], "production_batch": ["batch_code"], "finished_lot": ["lot_code"],
    "quality_test": ["test_code"], "warehouse": ["warehouse_code"], "inventory": ["warehouse_id", "finished_lot_id"],
    "retailer": ["retailer_code"], "shipment": ["shipment_code"], "recall": ["recall_code"],
}
KEYS = {
    "farm": "id, farm_code", "supplier": "id, supplier_code, name, gstin", "ingredient": "id, ingredient_code, name",
    "factory": "id, factory_code, name, fssai_license", "ingredient_lot": "id, lot_code", "product": "id, sku, name",
    "production_batch": "id, batch_code", "batch_input": "(batch_id, ingredient_lot_id)",
    "finished_lot": "id, lot_code, qr_token", "quality_test": "id, test_code", "warehouse": "id, warehouse_code, name",
    "inventory": "id, (warehouse_id, finished_lot_id)", "retailer": "id, retailer_code, name", "shipment": "id, shipment_code",
    "shipment_item": "(shipment_id, finished_lot_id)", "temperature_reading": "(shipment_id, recorded_at)",
    "inventory_movement": "id", "recall": "id, recall_code", "recall_lot": "(recall_id, finished_lot_id)",
    "profile": "id", "audit_log": "id",
}
WHY = {
    "farm": "Village does not decide district (village names repeat), so no transitive dependency.",
    "supplier": "Every column depends only on a key; city and contact are facts about this supplier.",
    "ingredient": "allergen_note is only filled when is_allergen is true (a CHECK), not a dependency.",
    "factory": "All four candidate keys identify the factory; nothing else decides another column.",
    "ingredient_lot": "Supplier, farm, ingredient and factory are stored as foreign keys, not copied.",
    "product": "Shelf life, storage and stock level depend on the product only.",
    "production_batch": "Product and factory are foreign keys; line and supervisor belong to the run.",
    "batch_input": "quantity_used needs both the batch and the lot, so no partial dependency.",
    "finished_lot": "expiry_date defaults from shelf life but can be changed, so it is not derived.",
    "quality_test": "Unit is saved per test (labs use ppm or mg/kg), so parameter does not fix unit.",
    "warehouse": "Temperature range is set per site, not by storage_type.",
    "inventory": "Balance is a controlled copy of the movement ledger, kept equal by a trigger.",
    "retailer": "Type, city and contacts depend only on the retailer.",
    "shipment": "Warehouse and retailer are foreign keys; timings belong to the trip.",
    "shipment_item": "quantity_units needs both the shipment and the lot.",
    "temperature_reading": "Weak entity: a reading is known only by shipment and time together.",
    "inventory_movement": "Each ledger row is one stock change; no stock or shipment details repeated.",
    "recall": "Source lot, shipment and test are foreign keys; only one source is allowed (CHECK).",
    "recall_lot": "Units and action status depend on the recall and lot pair.",
    "profile": "Organisation links are foreign keys and must match the role (CHECK).",
    "audit_log": "old_data / new_data are whole-row snapshots kept as one value and never edited.*",
}
ORDER = ["farm", "supplier", "ingredient", "factory", "ingredient_lot", "product", "production_batch", "batch_input",
         "finished_lot", "quality_test", "warehouse", "inventory", "retailer", "shipment", "shipment_item",
         "temperature_reading", "inventory_movement", "recall", "recall_lot", "profile", "audit_log"]
PALETTE = ["#f59f9f", "#f2a3d8", "#a7b5f6", "#9fd69a", "#fbc275", "#93d6ee", "#d2b2f3", "#f7d36b"]


def wrap_name(name, limit=13):
    if len(name) <= limit:
        return [name]
    parts, lines, cur = name.split("_"), [], ""
    for i, p in enumerate(parts):
        tok = p + ("_" if i < len(parts) - 1 else "")
        if cur and len(cur) + len(tok) > limit:
            lines.append(cur); cur = tok
        else:
            cur += tok
    lines.append(cur)
    return lines[:2] if len(lines) <= 2 else [lines[0], "".join(lines[1:])]


def relation(x, y, name, cols, pk, fds, color, note="", ch=34, step=19):
    """fds: list of (det, dep, label, red). Returns (svg, width, height)."""
    out, cx, w = [], {}, 0
    fs = 10.5
    for col in cols:
        lines = wrap_name(col)
        cw = max(60, min(104, max(len(l) for l in lines) * 6.1 + 14))
        cx[col] = x + w + cw / 2
        out.append(f'<rect x="{x + w}" y="{y}" width="{cw}" height="{ch}" fill="{color}" stroke="#fff" stroke-width="1.2"/>')
        y0 = y + ch / 2 + 3.6 - (len(lines) - 1) * 5.8
        deco = ' text-decoration="underline"' if col in pk else ""
        for i, l in enumerate(lines):
            out.append(f'<text x="{x + w + cw / 2:.1f}" y="{y0 + i * 11.6:.1f}" text-anchor="middle" font-size="{fs}" '
                       f'fill="#fff" font-weight="600"{deco}>{esc(l)}</text>')
        w += cw
    out.insert(0, f'<text x="{x}" y="{y - 9}" font-size="17" font-weight="800">{esc(name)}</text>'
                  + (f'<text x="{x + len(name) * 12.6 + 16}" y="{y - 9}" font-size="11.5" fill="#444">{esc(note)}</text>' if note else ""))
    n = len(fds)
    for i, (det, dep, label, red) in enumerate(fds):
        col_ = "#d62828" if red else "#111"
        off = (i - (n - 1) / 2) * 12
        yd = y + ch + 12 + i * step
        xs_det = [cx[c] + off for c in det]
        xs_dep = [cx[c] + off for c in dep]
        lo, hi = min(xs_det + xs_dep), max(xs_det + xs_dep)
        for xd in xs_det:
            out.append(f'<line x1="{xd:.1f}" y1="{y + ch}" x2="{xd:.1f}" y2="{yd}" stroke="{col_}" stroke-width="1.5"/>')
        out.append(f'<line x1="{lo:.1f}" y1="{yd}" x2="{hi:.1f}" y2="{yd}" stroke="{col_}" stroke-width="1.5"/>')
        mk = "ahr" if red else "ahn"
        for xd in xs_dep:
            out.append(f'<line x1="{xd:.1f}" y1="{yd}" x2="{xd:.1f}" y2="{y + ch}" stroke="{col_}" stroke-width="1.5" marker-end="url(#{mk})"/>')
        out.append(f'<text x="{lo - 5:.1f}" y="{yd + 4}" text-anchor="end" font-size="11" font-weight="700" fill="{col_}">{label}</text>')
    return "".join(out), w, ch + 12 + max(n - 1, 0) * step + 8


def table_fds(t):
    cols, pk = COLS[t], PK[t]
    fds = [(pk, [c for c in cols if c not in pk], "FD1", False)]
    if t in ALT:
        fds.append((ALT[t], [c for c in cols if c not in ALT[t]], "FD2", False))
    return fds


NORM_DEFS = ('<defs><marker id="ahn" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto">'
             '<path d="M0,0 L10,5 L0,10 z" fill="#111"/></marker>'
             '<marker id="ahr" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto">'
             '<path d="M0,0 L10,5 L0,10 z" fill="#d62828"/></marker>'
             '<marker id="big" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto">'
             '<path d="M0,0 L10,5 L0,10 z" fill="#8fd16a"/></marker></defs>')


def norm_page(body, h=810):
    return (f'<section class="page"><svg viewBox="0 0 1440 {h}" xmlns="http://www.w3.org/2000/svg" font-family="{FONT}">'
            + NORM_DEFS + norm_banner() + body + "</svg></section>")


def norm_banner(sub=""):
    leaf = ('<g transform="translate({x},38)"><path d="M0 26 C0 10 10 2 22 2 C22 16 16 26 0 26 Z" fill="none" stroke="#fff" '
            'stroke-width="2.4"/><path d="M0 26 L13 13" stroke="#fff" stroke-width="2.4"/></g>')
    return ('<rect x="370" y="28" width="700" height="56" fill="#8fd16a"/>'
            '<text x="720" y="65" text-anchor="middle" font-size="27" font-weight="800" fill="#fff">Normalization (1NF, 2NF, 3NF, BCNF)</text>'
            + leaf.format(x=392) + leaf.format(x=1024))


def fd_pages():
    pages, cur, y, idx = [], [], 130, 0
    for t in ORDER:
        fds = table_fds(t)
        need = 34 + 12 + (len(fds) - 1) * 19 + 8 + 40
        if y + need > 790:
            pages.append(cur); cur, y = [], 130
        svg, w, hgt = relation(60, y, t.upper(), COLS[t], PK[t], fds, PALETTE[idx % len(PALETTE)], f"Candidate keys: {KEYS[t]}")
        cur.append(svg)
        y += hgt + 40
        idx += 1
    pages.append(cur)
    return [norm_page("".join(p)) for p in pages]


def matrix_page():
    tick = ('<g transform="translate({x},{y})"><circle r="13" fill="#22b14c"/><path d="M-6 0 L-2 5 L7 -5" fill="none" stroke="#fff" '
            'stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g>')
    x0, y0, rh = 60, 110, 27
    cols = [("Table", 210), ("1NF", 70), ("2NF", 70), ("3NF", 70), ("BCNF", 70), ("Why it holds", 830)]
    out, x = [], x0
    for name, w in cols:
        out.append(f'<rect x="{x}" y="{y0}" width="{w}" height="34" fill="#9fb0f7" stroke="#fff"/>'
                   f'<text x="{x + (12 if name in ("Table", "Why it holds") else w / 2)}" y="{y0 + 22}" font-size="14" font-weight="800" '
                   f'text-anchor="{"start" if name in ("Table", "Why it holds") else "middle"}">{name}</text>')
        x += w
    for i, t in enumerate(ORDER):
        y = y0 + 34 + i * rh
        x = x0
        fill = "#e8ecfd" if i % 2 == 0 else "#f4f6fe"
        for j, (name, w) in enumerate(cols):
            out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{rh}" fill="{fill}" stroke="#fff"/>')
            if j == 0:
                out.append(f'<text x="{x + 12}" y="{y + 18}" font-size="12.5" font-weight="700">{t.upper()}</text>')
            elif j < 5:
                out.append(tick.replace("r=\"13\"", "r=\"11\"").format(x=x + w / 2, y=y + rh / 2))
            else:
                out.append(f'<text x="{x + 12}" y="{y + 19}" font-size="12.5">{esc(WHY[t])}</text>')
            x += w
    yb = y0 + 34 + len(ORDER) * rh + 22
    notes = [
        "How we checked: 1NF – every column holds one value (ingredients of a batch are rows in BATCH_INPUT, not a list). "
        "2NF – only the composite-key tables can fail it,",
        "and in each one the other columns need the whole key. 3NF and BCNF – the only determinants in each table are its candidate keys.",
        "* AUDIT_LOG keeps each row snapshot as a single jsonb value. It is written once by a trigger and never split or updated, "
        "so we treat it as one atomic value.",
    ]
    for i, n in enumerate(notes):
        out.append(f'<text x="{x0}" y="{yb + i * 19}" font-size="13" fill="#333">{esc(n)}</text>')
    return norm_page("".join(out))


def decomposition_page():
    out = []

    def arrow(x1, y1, x2, y2):
        out.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="#8fd16a" stroke-width="9" marker-end="url(#big)"/>')

    def title(y, text, sub):
        out.append(f'<text x="60" y="{y}" font-size="15" font-weight="800" fill="#1f8a63">{esc(text)}</text>'
                   f'<text x="60" y="{y + 18}" font-size="12" fill="#444">{esc(sub)}</text>')

    def results(x, y, rels, gap=56):
        for name, cs, pk, col in rels:
            s, w2, _ = relation(x, y, name, cs, pk, [(pk, [c for c in cs if c not in pk], "FD1", False)], col, ch=30)
            out.append(s)
            x += w2 + gap

    def split_note(x, y, text):
        arrow(x, y, x + 80, y)
        out.append(f'<text x="{x + 100}" y="{y - 4}" font-size="13" font-weight="700">Split into</text>'
                   f'<text x="{x + 100}" y="{y + 14}" font-size="13">{esc(text)}</text>')

    # A: transitive dependencies (3NF)
    title(110, "A.  All delivery details in one sheet  →  not in 3NF",
          "lot_code decides supplier_code, and supplier_code decides the supplier's name, GSTIN and city (transitive). Same for farm and ingredient.")
    cols = ["lot_code", "ingredient_name", "category", "supplier_code", "supplier_name", "gstin", "supplier_city",
            "farm_code", "farm_name", "district", "qty_received", "received_date"]
    s, w, _ = relation(60, 160, "DELIVERY_SHEET", cols, ["lot_code"],
                       [(["lot_code"], [c for c in cols if c != "lot_code"], "FD1", False),
                        (["supplier_code"], ["supplier_name", "gstin", "supplier_city"], "FD2", True),
                        (["farm_code"], ["farm_name", "district"], "FD3", True),
                        (["ingredient_name"], ["category"], "FD4", True)], "#f59f9f", ch=30, step=14)
    out.append(s)
    split_note(60 + w + 30, 176, "INGREDIENT_LOT, SUPPLIER, FARM, INGREDIENT")
    results(60, 282, [("INGREDIENT_LOT", ["lot_code", "ingredient_id", "supplier_id", "farm_id", "qty_received", "received_date"], ["lot_code"], "#f59f9f"),
                      ("SUPPLIER", ["supplier_code", "name", "gstin", "city"], ["supplier_code"], "#a7b5f6"),
                      ("FARM", ["farm_code", "name", "district"], ["farm_code"], "#9fd69a"),
                      ("INGREDIENT", ["name", "category"], ["name"], "#fbc275")])

    # B: repeating group (1NF)
    title(374, "B.  Ingredients of a batch kept as a list  →  not in 1NF",
          "lots_used holds many lot codes in one cell, so it cannot be searched or joined. Each lot becomes its own row in BATCH_INPUT.")
    s, w, _ = relation(60, 424, "BATCH_SHEET", ["batch_code", "product", "factory", "planned_units", "lots_used"],
                       ["batch_code"], [(["batch_code"], ["product", "factory", "planned_units"], "FD1", False)], "#d2b2f3", ch=30)
    out.append(s)
    out.append(f'<rect x="{60 + w - 74}" y="424" width="74" height="30" fill="none" stroke="#d62828" stroke-width="2.5"/>'
               f'<text x="{60 + w - 74}" y="476" font-size="11.5" fill="#d62828">= {{IL-2026-0144, IL-2026-0159, …}}</text>')
    arrow(60 + w + 40, 440, 60 + w + 120, 440)
    results(60 + w + 150, 424, [("PRODUCTION_BATCH", ["batch_code", "product_id", "factory_id", "planned_units"], ["batch_code"], "#d2b2f3"),
                                ("BATCH_INPUT", ["batch_id", "ingredient_lot_id", "quantity_used"], ["batch_id", "ingredient_lot_id"], "#93d6ee")])

    # C: partial dependencies (2NF)
    title(530, "C.  One row per shipment line  →  not in 2NF",
          "The key is (shipment_code, lot_code), but carrier and retailer depend on shipment_code alone, and product and expiry on lot_code alone.")
    cols = ["shipment_code", "lot_code", "quantity_units", "retailer", "carrier", "vehicle_no", "product_name", "expiry_date"]
    s, w, _ = relation(60, 580, "SHIPMENT_LINE", cols, ["shipment_code", "lot_code"],
                       [(["shipment_code", "lot_code"], ["quantity_units"], "FD1", False),
                        (["shipment_code"], ["retailer", "carrier", "vehicle_no"], "FD2", True),
                        (["lot_code"], ["product_name", "expiry_date"], "FD3", True)], "#93d6ee", ch=30, step=14)
    out.append(s)
    split_note(60 + w + 30, 596, "SHIPMENT, SHIPMENT_ITEM, FINISHED_LOT")
    results(60, 696, [("SHIPMENT", ["shipment_code", "retailer_id", "carrier", "vehicle_no"], ["shipment_code"], "#93d6ee"),
                      ("SHIPMENT_ITEM", ["shipment_id", "finished_lot_id", "quantity_units"], ["shipment_id", "finished_lot_id"], "#9fd69a"),
                      ("FINISHED_LOT", ["lot_code", "batch_id", "expiry_date"], ["lot_code"], "#f2a3d8")])
    out.append('<text x="60" y="790" font-size="12" fill="#555">Red = the dependency that breaks the normal form. '
               'The split tables are the ones in our final schema (some columns left out here to keep it readable).</text>')
    return norm_page("".join(out))


NORM_CSS = """
@page { size: 20in 11.25in; margin: 0; }
body { margin: 0; }
.page { width: 20in; height: 11.25in; break-after: page; overflow: hidden; }
.page:last-child { break-after: auto; }
svg { display: block; width: 100%; height: 100%; }
"""


def norm_html():
    pages = fd_pages() + [matrix_page(), decomposition_page()]
    return (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>FoodTrace – Normalization</title>'
            f'<style>{NORM_CSS}</style></head><body>{"".join(pages)}</body></html>')


if __name__ == "__main__":
    open(os.path.join(HERE, "dfd.html"), "w").write(dfd_html())
    open(os.path.join(HERE, "normalization.html"), "w").write(norm_html())
    print("wrote dfd.html, normalization.html")
