#!/usr/bin/env python3
"""Builds normalization_3nf.html: the 5 largest FoodTrace tables in 3NF, one row of attribute boxes each."""
import html, json, os
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
cat = json.load(open(os.path.join(HERE, "..", "..", "diagrams", "source", "schema.json")))
cols = defaultdict(list)
for c in sorted(cat, key=lambda c: (c["table"], c["pos"])):
    cols[c["table"]].append(c)

TABLES = [
    ("ingredient_lot", "3NF — Ingredient, supplier, farm and factory details live in their own tables (no transitive dependency through the FKs)"),
    ("quality_test", "3NF — Lot details live in INGREDIENT_LOT / FINISHED_LOT; all fields depend solely on ID; TEST_CODE is a UNIQUE candidate key"),
    ("shipment", "3NF — Warehouse and retailer details live in WAREHOUSE and RETAILER; trip details depend only on ID"),
    ("recall", "3NF — Source lot, shipment and test are referenced by FK only; all fields depend solely on ID; RECALL_CODE is UNIQUE"),
    ("product", "3NF — Every attribute depends only on ID; SKU and NAME are UNIQUE candidate keys"),
]


def cell(c):
    name = html.escape(c["column"].upper()).replace("_", "_<wbr>")
    fk = '<span class="fk">(FK)</span>' if c["fk"] else ""
    cls = ' class="pk"' if c["pk"] else ""
    return f"<td{cls}><span class='n'>{name}</span>{fk}</td>"


blocks = "".join(
    f'<div class="rel"><div class="head"><b>{t.upper()}</b><i>{html.escape(note)}</i></div>'
    f'<table><tr>{"".join(cell(c) for c in cols[t])}</tr></table></div>'
    for t, note in TABLES)

doc = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>FoodTrace – 3NF (5 tables)</title>
<style>
@page {{ size: 876.96pt 619.92pt; margin: 0.45in; }}
* {{ box-sizing: border-box; }}
body {{ margin: 0; font-family: Helvetica, Arial, sans-serif; color: #000;
        height: calc(619.92pt - 0.9in); display: flex; flex-direction: column; justify-content: center; }}
.rel {{ margin: 0 0 16pt; }}
.head {{ display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 4pt; }}
.head b {{ font-size: 10.5pt; }}
.head i {{ font-size: 7.4pt; color: #444; }}
table {{ border-collapse: collapse; }}
td {{ border: 1px solid #000; padding: 4pt 5pt; font-size: 7.3pt; text-align: center; vertical-align: middle; }}
td.pk .n {{ font-weight: bold; text-decoration: underline; }}
.fk {{ font-size: 5.8pt; color: #666; }}
</style></head><body>{blocks}</body></html>"""
open(os.path.join(HERE, "normalization_3nf.html"), "w").write(doc)
print("wrote normalization_3nf.html")
