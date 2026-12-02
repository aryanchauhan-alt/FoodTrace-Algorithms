#!/usr/bin/env python3
"""Builds midterm.html (RVCE CD252IA mid-term report) from the real migrations and saved query outputs.
Usage: python3 build_midterm.py <dir with qN.sql / qN.out / counts.out>"""
import html, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..", "..")
QDIR = sys.argv[1]
core = open(os.path.join(ROOT, "supabase/migrations/20261119000100_core_schema.sql")).read()
seed = open(os.path.join(ROOT, "supabase/migrations/20261119000600_demo_seed.sql")).read()
esc = html.escape


def clean(sql: str) -> str:
    out = []
    for line in sql.replace("public.", "").splitlines():
        line = re.sub(r"\s+--.*$", "", line).rstrip()
        if line.strip().startswith("--") or not line.strip():
            continue
        out.append(line)
    return "\n".join(out)



def split_top(body):
    parts, cur, depth, q = [], "", 0, False
    for ch in body:
        if ch == "'": q = not q
        if not q:
            depth += ch == "("; depth -= ch == ")"
            if ch == "," and depth == 0:
                parts.append(cur); cur = ""; continue
        cur += ch
    return parts + [cur]


def strip_call(text, word):
    """Remove `word (...)` with balanced parentheses."""
    while (i := text.find(word + " (")) >= 0:
        j, depth = i + len(word) + 1, 0
        while True:
            depth += text[j] == "("; depth -= text[j] == ")"; j += 1
            if depth == 0: break
        text = text[:i] + text[j:]
    return text


EXTRA_FK = {("production_batch", "created_by"): "references profile(id)", ("quality_test", "recorded_by"): "references profile(id)"}


def simple_create(name, block):
    body = block[block.index("(") + 1: block.rindex(")")]
    body = "\n".join(re.sub(r"\s+--.*$", "", l) for l in body.splitlines())
    lines = []
    for item in split_top(body):
        item = re.sub(r"\s+", " ", item).strip().replace("public.", "")
        if not item:
            continue
        if item.startswith("constraint"):
            m = re.search(r"\b(unique|primary key) \(.*\)", item)
            if m: lines.append(m.group(0))
            continue
        item = strip_call(item, "check")
        item = re.sub(r" default (\w+\(\)|'[^']*'|[\w.]+)", "", item)
        item = re.sub(r" on delete (set null|cascade|restrict)", "", item)
        item = re.sub(r" generated always as identity", " identity", item)
        col = item.split()[0]
        if (name, col) in EXTRA_FK: item += " " + EXTRA_FK[(name, col)]
        lines.append(re.sub(r"\s+", " ", item).strip())
    return f"create table {name} (\n" + ",\n".join("  " + l for l in lines) + "\n);"


tables = {m.group(1): simple_create(m.group(1), m.group(0)) for m in re.finditer(r"create table public\.(\w+) \(.*?\n\);", core, re.S)}
alters = clean("\n".join(re.findall(r"alter table public\.\w+\n.*?;", core, re.S)))


def insert(table: str) -> str:
    m = re.search(rf"  insert into {table} \(.*?\);", seed, re.S)
    sql = re.sub(r"\bd0 - ", "current_date - ", m.group(0))
    return "\n".join(wrap(l[2:] if l.startswith("  ") else l) for l in sql.splitlines())


def wrap(line: str, width: int = 92) -> str:
    """Wrap a long SQL line at commas outside quotes, indenting continuation lines."""
    if len(line) <= width:
        return line
    lead = len(line) - len(line.lstrip())
    parts, cur, q = [], "", False
    for ch in line:
        cur += ch
        if ch == "'":
            q = not q
        elif ch == "," and not q:
            parts.append(cur); cur = ""
    parts.append(cur)
    lines, cur = [], ""
    for part in parts:
        if cur and len(cur) + len(part) > width:
            lines.append(cur.rstrip()); cur = " " * (lead + 2) + part.lstrip()
        else:
            cur += part
    lines.append(cur.rstrip())
    return "\n".join(lines)


types = "\n".join(
    f"create type {m.group(1)} as enum\n" + wrap("  " + re.sub(r"\s+", "", m.group(2)).replace(",", ", ") + ";", 88)
    for m in re.finditer(r"create type public\.(\w+) as enum\s*(\(.*?\));", core, re.S))


def out(name: str) -> str:
    return open(os.path.join(QDIR, f"{name}.out")).read().rstrip()


def sql(name: str) -> str:
    return open(os.path.join(QDIR, f"{name}.sql")).read().strip()


counts = dict(re.findall(r"^\s*(\w+)\s*\|\s*(\d+)\s*$", out("counts"), re.M))

TABLES = [
    ("farm", "Strong", "Farms where raw ingredients are grown, with location and certification."),
    ("supplier", "Strong", "Companies that sell ingredients to our factories (GSTIN, contact, status)."),
    ("ingredient", "Strong", "Master list of ingredients, their category, unit and allergen info."),
    ("factory", "Strong", "Production plants with FSSAI licence and daily capacity."),
    ("ingredient_lot", "Strong", "One delivery of an ingredient: supplier, farm, dates, quantity and status."),
    ("product", "Strong", "Packaged products we sell (SKU, shelf life, storage)."),
    ("production_batch", "Strong", "One production run of a product on a factory line."),
    ("batch_input", "Associative", "Which ingredient lots went into which batch, and how much (M:N)."),
    ("finished_lot", "Strong", "Packed output of a batch, with expiry date and a QR token."),
    ("quality_test", "Strong", "Lab test on an ingredient lot or a finished lot, with limits and result."),
    ("warehouse", "Strong", "Storage sites with storage type, capacity and temperature range."),
    ("inventory", "Strong", "Current stock of each finished lot in each warehouse."),
    ("retailer", "Strong", "Shops, online stores and hotels that receive our products."),
    ("shipment", "Strong", "A truck trip from a warehouse to a retailer, with timings and cold-chain range."),
    ("shipment_item", "Associative", "Which finished lots were on which shipment (M:N)."),
    ("temperature_reading", "Weak", "Temperature log of a shipment; identified by shipment + time."),
    ("inventory_movement", "Supporting", "Ledger of every stock change (receipt, dispatch, damage, recall return)."),
    ("recall", "Strong", "A recall or investigation, its hazard, severity and source lot or shipment."),
    ("recall_lot", "Associative", "Finished lots covered by a recall and how many units came back (M:N)."),
    ("profile", "Supporting", "Login user, role and the organisation they belong to."),
    ("audit_log", "Supporting", "Before/after copy of every change, written by triggers."),
]
assert sorted(t for t, *_ in TABLES) == sorted(tables), sorted(tables)

QUERIES = [
    ("q1", "Total units produced for each product"),
    ("q2", "Suppliers with more than one rejected ingredient lot"),
    ("q4", "Retailers that received products made from ingredient lot IL-2026-0144"),
    ("q5", "Finished lots that failed at least one quality test"),
    ("q7", "Shipments where the temperature went above the allowed limit"),
]

TEAM = '''<table class="team">
  <tr><td class="title" colspan="3">TITLE: FoodTrace – Food Traceability and Safety Management System</td></tr>
  <tr><td class="k" rowspan="2">TEAM</td><td>1RV24IS017</td><td>Aryan Chauhan</td></tr>
  <tr><td>1RV24IS004</td><td>Aastha Singh</td></tr>
</table>'''

rows = "\n".join(
    f"<tr><td>{i}</td><td><b>{t}</b></td><td>{esc(d.replace(' (M:N)', ''))}</td><td class='r'>{counts.get(t, '')}</td></tr>"
    for i, (t, k, d) in enumerate(TABLES, 1))

creates = "\n".join(f'<pre class="ct">{esc(tables[t])}</pre>' for t, *_ in TABLES)

inserts = "\n".join(
    f'<div class="q"><h3>3.{i} {t.upper()}</h3><pre style="break-inside: auto">{esc(insert(t))}</pre></div>'
    for i, t in enumerate(["factory", "warehouse", "ingredient"], 1))

queries = "\n".join(
    f'''<div class="q"><h3>4.{i} {esc(title)}</h3>
<pre>{esc(sql(n))}</pre><div class="ob"><p class="lbl">Output:</p><pre class="out">{esc(out(n))}</pre></div></div>'''
    for i, (n, title) in enumerate(QUERIES, 1))

doc = f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>FoodTrace – Mid-Term Report</title>
<link rel="stylesheet" href="shared.css">
<style>
  @page {{ size: Letter; margin: 0.8in 0.9in 0.8in 0.9in;
          @bottom-center {{ content: counter(page); font-family: "Times New Roman", serif; font-size: 10pt; }} }}
  body {{ font-size: 12pt; }}
  .hdr {{ font-size: 14pt; }}
  .hdr .course {{ font-size: 14pt; }}
  table.team td.title {{ font-size: 12pt; padding: 4pt 6pt; }}
  h2 {{ margin: 22pt 0 10pt 0; font-size: 13.5pt; }}
  h3 {{ font-size: 11.5pt; margin: 16pt 0 5pt; }}
  p.intro {{ margin-bottom: 6pt; }}
  pre {{ font-family: "Courier New", Courier, monospace; font-size: 9pt; line-height: 1.3; margin: 3pt 0 6pt;
         padding: 6pt 9pt; border: 0.75pt solid #999; white-space: pre-wrap; word-break: break-word; }}
  pre.out {{ background: #f4f4f4; border-color: #bbb; }}
  p.lbl {{ font-weight: bold; font-size: 10.5pt; margin: 4pt 0 1pt; }}
  .q pre, .q h3 + p {{ break-inside: avoid; }}
  .q h3 {{ break-after: avoid; }}
  .ob {{ break-inside: avoid; }}
  table.grid {{ font-size: 10.5pt; }}
  table.grid th, table.grid td {{ padding: 3pt 6pt; }}
  pre.ct {{ font-size: 8.6pt; line-height: 1.25; padding: 5pt 9pt; margin: 0 0 11pt; break-inside: avoid; }}
  table.grid td.r {{ text-align: right; }}
  table.grid td:nth-child(2) {{ white-space: nowrap; }}
</style></head>
<body>
<div class="hdr">RV College of Engineering<sup>®</sup>, Bengaluru – 59<br>
Department of Information Science and Engineering<br>
<span class="course">Database Management Systems (CD252IA)</span></div>
<div class="doc-title">Mid-Term Report on Database Project</div>
{TEAM}

<h2>1. Tables created details</h2>
<p class="intro">FoodTrace keeps a record of food from the farm to the shop, so that an unsafe lot can be traced to every
product and shop it reached. The database is PostgreSQL (Supabase) and has the following 21 tables.</p>
<table class="grid">
<tr><th>No.</th><th>Table</th><th>Description</th><th>Records</th></tr>
{rows}
</table>

<h2>2. Table creation queries</h2>
{creates}

<h2>3. Table population queries</h2>
{inserts}

<h2>4. Query execution for data retrieval</h2>
{queries}
</body></html>
'''
open(os.path.join(HERE, "midterm.html"), "w").write(doc)
print("wrote midterm.html")
