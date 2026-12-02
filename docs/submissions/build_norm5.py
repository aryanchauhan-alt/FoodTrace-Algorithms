#!/usr/bin/env python3
"""Builds normalization5.html: step-by-step normalization of 5 FoodTrace tables, relations only (no arrows)."""
import html, os

HERE = os.path.dirname(os.path.abspath(__file__))
esc = html.escape

# Each relation: (NAME, [attributes]); key attributes start with "*"; a repeating group is a nested list.
TABLES = [
    ("INGREDIENT_LOT", [
        ("Unnormalized form", "One supplier record holds many deliveries (repeating group).",
         [("SUPPLIER_DELIVERY", ["*supplier_code", "supplier_name",
                                 ["lot_code", "ingredient_name", "category", "farm_code", "farm_name", "qty_received", "received_date"]])]),
        ("First normal form (1NF)", "Repeating group removed; each delivery is one row identified by lot_code.",
         [("INGREDIENT_LOT", ["*lot_code", "supplier_code", "supplier_name", "ingredient_name", "category",
                              "farm_code", "farm_name", "qty_received", "received_date"])]),
        ("Second normal form (2NF)", "Key has a single attribute, so there is no partial dependency. Same as 1NF.",
         [("INGREDIENT_LOT", ["*lot_code", "supplier_code", "supplier_name", "ingredient_name", "category",
                              "farm_code", "farm_name", "qty_received", "received_date"])]),
        ("Third normal form (3NF)", "Supplier, farm and ingredient details moved to their own relations.",
         [("INGREDIENT_LOT", ["*lot_code", "supplier_code", "farm_code", "ingredient_name", "qty_received", "received_date"]),
          ("SUPPLIER", ["*supplier_code", "supplier_name"]),
          ("FARM", ["*farm_code", "farm_name"]),
          ("INGREDIENT", ["*ingredient_name", "category"])]),
        ("Boyce–Codd normal form (BCNF)", "Every determinant is a candidate key. Same as 3NF.", None),
    ]),
    ("PRODUCTION_BATCH", [
        ("Unnormalized form", "One batch record lists many ingredient lots used (repeating group).",
         [("BATCH", ["*batch_code", "product_code", "product_name", "factory_code", "planned_units", ["lot_code", "quantity_used"]])]),
        ("First normal form (1NF)", "Repeating group removed; key becomes (batch_code, lot_code).",
         [("BATCH", ["*batch_code", "*lot_code", "product_code", "product_name", "factory_code", "planned_units", "quantity_used"])]),
        ("Second normal form (2NF)", "Batch details depend on batch_code only, so they are split from the lots used.",
         [("PRODUCTION_BATCH", ["*batch_code", "product_code", "product_name", "factory_code", "planned_units"]),
          ("BATCH_INPUT", ["*batch_code", "*lot_code", "quantity_used"])]),
        ("Third normal form (3NF)", "product_name depends on product_code, so product details get their own relation.",
         [("PRODUCTION_BATCH", ["*batch_code", "product_code", "factory_code", "planned_units"]),
          ("PRODUCT", ["*product_code", "product_name"]),
          ("BATCH_INPUT", ["*batch_code", "*lot_code", "quantity_used"])]),
        ("Boyce–Codd normal form (BCNF)", "Every determinant is a candidate key. Same as 3NF.", None),
    ]),
    ("SHIPMENT", [
        ("Unnormalized form", "One shipment record lists many finished lots on board (repeating group).",
         [("SHIPMENT", ["*shipment_code", "retailer_code", "retailer_name", "retailer_city", "carrier", "vehicle_no",
                        ["lot_code", "expiry_date", "quantity_units"]])]),
        ("First normal form (1NF)", "Repeating group removed; key becomes (shipment_code, lot_code).",
         [("SHIPMENT", ["*shipment_code", "*lot_code", "retailer_code", "retailer_name", "retailer_city", "carrier",
                        "vehicle_no", "expiry_date", "quantity_units"])]),
        ("Second normal form (2NF)", "Partial dependencies removed: trip details depend on shipment_code, expiry on lot_code.",
         [("SHIPMENT", ["*shipment_code", "retailer_code", "retailer_name", "retailer_city", "carrier", "vehicle_no"]),
          ("SHIPMENT_ITEM", ["*shipment_code", "*lot_code", "quantity_units"]),
          ("FINISHED_LOT", ["*lot_code", "expiry_date"])]),
        ("Third normal form (3NF)", "Retailer name and city depend on retailer_code, so they move to RETAILER.",
         [("SHIPMENT", ["*shipment_code", "retailer_code", "carrier", "vehicle_no"]),
          ("RETAILER", ["*retailer_code", "retailer_name", "retailer_city"]),
          ("SHIPMENT_ITEM", ["*shipment_code", "*lot_code", "quantity_units"]),
          ("FINISHED_LOT", ["*lot_code", "expiry_date"])]),
        ("Boyce–Codd normal form (BCNF)", "Every determinant is a candidate key. Same as 3NF.", None),
    ]),
    ("RECALL", [
        ("Unnormalized form", "One recall record lists many affected finished lots (repeating group).",
         [("RECALL", ["*recall_code", "title", "hazard_type", "severity", "status",
                      ["lot_code", "product_name", "units_at_recall", "units_recovered"]])]),
        ("First normal form (1NF)", "Repeating group removed; key becomes (recall_code, lot_code).",
         [("RECALL", ["*recall_code", "*lot_code", "title", "hazard_type", "severity", "status", "product_name",
                      "units_at_recall", "units_recovered"])]),
        ("Second normal form (2NF)", "Recall details depend on recall_code only, product_name on lot_code only.",
         [("RECALL", ["*recall_code", "title", "hazard_type", "severity", "status"]),
          ("RECALL_LOT", ["*recall_code", "*lot_code", "units_at_recall", "units_recovered"]),
          ("FINISHED_LOT", ["*lot_code", "product_name"])]),
        ("Third normal form (3NF)", "No transitive dependency left. Same as 2NF.", None),
        ("Boyce–Codd normal form (BCNF)", "Every determinant is a candidate key. Same as 2NF.", None),
    ]),
    ("INVENTORY", [
        ("Unnormalized form", "One warehouse record lists the stock of many finished lots (repeating group).",
         [("WAREHOUSE_STOCK", ["*warehouse_code", "warehouse_name", "city", "storage_type",
                               ["lot_code", "expiry_date", "quantity_on_hand"]])]),
        ("First normal form (1NF)", "Repeating group removed; key becomes (warehouse_code, lot_code).",
         [("WAREHOUSE_STOCK", ["*warehouse_code", "*lot_code", "warehouse_name", "city", "storage_type",
                               "expiry_date", "quantity_on_hand"])]),
        ("Second normal form (2NF)", "Warehouse details depend on warehouse_code only, expiry on lot_code only.",
         [("WAREHOUSE", ["*warehouse_code", "warehouse_name", "city", "storage_type"]),
          ("INVENTORY", ["*warehouse_code", "*lot_code", "quantity_on_hand"]),
          ("FINISHED_LOT", ["*lot_code", "expiry_date"])]),
        ("Third normal form (3NF)", "No transitive dependency left. Same as 2NF.", None),
        ("Boyce–Codd normal form (BCNF)", "Every determinant is a candidate key. Same as 2NF.", None),
    ]),
]


def cell(a):
    key = a.startswith("*")
    name = a.lstrip("*")
    return f'<span class="c{" k" if key else ""}">{esc(name)}</span>'


def relation(name, attrs):
    parts = []
    for a in attrs:
        if isinstance(a, list):
            parts.append('<span class="grp">' + "".join(cell(x) for x in a) + "</span>")
        else:
            parts.append(cell(a))
    return f'<div class="rel"><div class="rn">{esc(name)}</div><div class="cells">{"".join(parts)}</div></div>'


blocks = []
for i, (table, steps) in enumerate(TABLES, 1):
    out = [f'<section class="tbl"><h2>{i}. {table}</h2>']
    for title, note, rels in steps:
        out.append(f'<div class="step"><h3>{title}</h3><p>{esc(note)}</p>')
        if rels:
            out.extend(relation(n, a) for n, a in rels)
        out.append("</div>")
    out.append("</section>")
    blocks.append("".join(out))

doc = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>FoodTrace – Normalization</title>
<style>
@page {{ size: Letter; margin: 0.75in 0.6in; }}
* {{ box-sizing: border-box; }}
body {{ margin: 0; font-family: "Times New Roman", Times, serif; font-size: 12pt; color: #000; }}
h1 {{ text-align: center; font-size: 18pt; text-decoration: underline; margin: 0 0 4pt; }}
.sub {{ text-align: center; font-size: 11pt; margin: 0 0 14pt; }}
h2 {{ font-size: 14pt; margin: 0 0 6pt; border-bottom: 1px solid #000; padding-bottom: 2pt; }}
h3 {{ font-size: 12pt; margin: 8pt 0 1pt; }}
p {{ margin: 0 0 4pt; font-size: 11pt; }}
.tbl {{ margin-bottom: 18pt; }}
.tbl + .tbl {{ break-before: page; }}
.step {{ break-inside: avoid; }}
.rel {{ margin: 3pt 0 7pt; }}
.rn {{ font-weight: bold; font-size: 11pt; margin-bottom: 2pt; }}
.cells {{ display: flex; flex-wrap: wrap; row-gap: 4pt; }}
.c {{ border: 1px solid #000; margin-left: -1px; padding: 3pt 4.5pt; font-size: 9.6pt; white-space: nowrap; }}
.c:first-child {{ margin-left: 0; }}
.c.k {{ text-decoration: underline; font-weight: bold; }}
.grp {{ display: inline-flex; border: 2px dashed #000; margin-left: 4pt; padding: 2pt; position: relative; }}
.grp::before {{ content: "{{"; font-size: 20pt; line-height: 1; margin-right: 2pt; }}
.grp::after {{ content: "}}"; font-size: 20pt; line-height: 1; margin-left: 2pt; }}
.grp .c:first-child {{ margin-left: 0; }}
.legend {{ font-size: 10.5pt; margin: 0 0 14pt; text-align: center; }}
</style></head><body>
<h1>Normalization</h1>
<p class="sub">FoodTrace – Food Traceability and Safety Management System</p>
<p class="legend">Underlined bold attributes form the key. Attributes inside {{ }} are a repeating group.</p>
{"".join(blocks)}
</body></html>"""
open(os.path.join(HERE, "normalization5.html"), "w").write(doc)
print("wrote normalization5.html")
