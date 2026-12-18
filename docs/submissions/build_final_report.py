#!/usr/bin/env python3
"""
Builds final_report.html and FoodTrace_Final_Report_2026.pdf matching RVCE ISE Final_Report_format_2026.docx.
Features:
- Strictly monochrome / black-and-white print-safe styling across text, tables, code, DFDs, normalization diagrams, and screenshots.
- Uniform Chapter headings (CHAPTER N on line 1, TITLE on line 2) across Chapters 1-6, References, Appendices.
- Running header and footer on body pages; clean front-matter pages with no page numbers.
- 2-pass build with Google Chrome headless + pdftotext to populate exact Table of Contents page numbers.
"""
import html
import os
import re
import subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
OUT_HTML = os.path.join(HERE, "final_report.html")
OUT_PDF = os.path.join(HERE, "FoodTrace_Final_Report_2026.pdf")

esc = html.escape


def read(rel_path: str) -> str:
    with open(os.path.join(ROOT, rel_path), "r", encoding="utf-8") as f:
        return f.read()


def svg_to_bw(svg: str) -> str:
    """Convert colored DFD SVGs (dark green/purple fills + white text) into crisp black-and-white line art."""
    for col in ("#1e2b25", "#1f8a63", "#6b4fc8", "#555"):
        svg = svg.replace(f'fill="{col}"', 'fill="#ffffff" stroke="#000000" stroke-width="1.6"')
    svg = re.sub(r'<text([^>]*?)fill="#fff"', r'<text\1fill="#000000"', svg)
    svg = re.sub(r'<line([^>]*?)stroke="#fff"', r'<line\1stroke="#000000"', svg)
    svg = svg.replace("#1a1a1a", "#000000").replace("#222", "#000000")
    return svg


def extract_dfd_svgs() -> dict[str, str]:
    dfd_html = read("docs/submissions/dfd.html")

    def after(marker: str) -> str:
        idx = dfd_html.find(marker)
        assert idx != -1, f"DFD marker not found: {marker}"
        s = dfd_html.find("<svg ", idx)
        e = dfd_html.find("</svg>", s) + len("</svg>")
        return svg_to_bw(dfd_html[s:e])

    return {
        "l0": after("<h2>Level 0</h2>"),
        "l0_legend": after('<h3 style="margin-top:26px">Symbols used</h3>'),
        "l1": after('<h2 style="margin-top:4px">Level 1</h2>'),
        "l2_3": after("<h3>3.0 Test quality, rank risk</h3>"),
        "l2_4": after('<h3 style="margin-top:34px">4.0 Store and ship stock</h3>'),
        "l2_5": after("<h3>5.0 Trace and recall</h3>"),
        "l2_6": after('<h3 style="margin-top:34px">6.0 Snap-to-Recall (part of Ask AI)</h3>'),
    }


def extract_norm_fd_svg() -> str:
    """Extract Page 6 (FD violation & decomposition proof) from normalization.html and convert to pure B&W."""
    norm_html = read("docs/submissions/normalization.html")
    sections = re.findall(r'<section class="page">(.*?)</section>', norm_html, re.S)
    svg = sections[-1]
    # Remove the green top banner and crop viewBox cleanly
    svg = re.sub(r'<rect x="370" y="28".*?</g></g>', "", svg, flags=re.S)
    svg = svg.replace('viewBox="0 0 1440 810"', 'viewBox="20 92 1425 715"')
    # Pastel attribute box fills -> light grey with black border
    for pastel in ("#f59f9f", "#a7b5f6", "#9fd69a", "#fbc275", "#d2b2f3", "#f7d36b", "#93d6ee", "#f2a3d8"):
        svg = svg.replace(f'fill="{pastel}" stroke="#fff" stroke-width="1.2"', 'fill="#f2f2f2" stroke="#000000" stroke-width="1.1"')
    # Box text white -> black; green headings -> black
    svg = re.sub(r'<text([^>]*?)fill="#fff"', r'<text\1fill="#000000"', svg)
    svg = svg.replace('fill="#1f8a63"', 'fill="#000000"').replace('fill="#444"', 'fill="#222222"')
    # Split arrow green -> black
    svg = svg.replace('fill="#8fd16a"', 'fill="#000000"').replace('stroke="#8fd16a"', 'stroke="#000000"')
    # Red breaking dependencies -> dashed black lines with black arrowhead
    svg = svg.replace('stroke="#d62828" stroke-width="1.5"', 'stroke="#000000" stroke-width="1.5" stroke-dasharray="5,3"')
    svg = svg.replace('stroke="#d62828" stroke-width="2.5"', 'stroke="#000000" stroke-width="2" stroke-dasharray="4,3"')
    svg = svg.replace('fill="#d62828"', 'fill="#000000"')
    svg = svg.replace('url(#ahr)', 'url(#ahn)')
    svg = svg.replace("Red = the dependency that breaks the normal form.", "Dashed arrows = dependencies that break the normal form.")
    return svg


def extract_section_norm5() -> str:
    norm_html = read("docs/submissions/normalization5.html")
    sections = re.findall(r'<section class="tbl">.*?</section>', norm_html, re.S)
    return "\n".join(sections)


def norm_21_matrix() -> str:
    rows = [
        ("FARM", "Village does not decide district (village names repeat), so no transitive dependency."),
        ("SUPPLIER", "Every column depends only on a key; city and contact are facts about this supplier."),
        ("INGREDIENT", "allergen_note is only filled when is_allergen is true (CHECK), not a transitive dependency."),
        ("FACTORY", "All four candidate keys identify the factory; nothing else decides another column."),
        ("INGREDIENT_LOT", "Supplier, farm, ingredient, and factory are stored as foreign keys, not copied."),
        ("PRODUCT", "Shelf life, storage condition, and min stock depend on the product key only."),
        ("PRODUCTION_BATCH", "Product and factory are foreign keys; line_no and supervisor belong to the run."),
        ("BATCH_INPUT", "quantity_used needs both batch_id and ingredient_lot_id, so no partial dependency."),
        ("FINISHED_LOT", "expiry_date defaults from shelf life but can be overridden, so it is not derived; product_id is omitted."),
        ("QUALITY_TEST", "Unit is stored per test (labs use ppm or mg/kg), so parameter does not fix unit."),
        ("WAREHOUSE", "Temperature range is set per site, not determined by storage_type."),
        ("INVENTORY", "Balance is a documented controlled redundancy maintained equal to the ledger sum by trigger."),
        ("RETAILER", "Type, city, and contacts depend only on the retailer key."),
        ("SHIPMENT", "Warehouse and retailer are foreign keys; timings belong strictly to the shipment."),
        ("SHIPMENT_ITEM", "quantity_units depends on the whole composite key (shipment_id, finished_lot_id)."),
        ("TEMPERATURE_READING", "Weak entity: each reading is identified by (shipment_id, recorded_at) together."),
        ("INVENTORY_MOVEMENT", "Each ledger row records one stock change; no stock or shipment attributes repeated."),
        ("RECALL", "Source lot, shipment, and test are foreign keys; XOR enforced by CHECK constraint."),
        ("RECALL_LOT", "Snapshot units and recovery status depend on the whole (recall_id, finished_lot_id) pair."),
        ("PROFILE", "Organisation links are foreign keys constrained to match role via CHECK."),
        ("AUDIT_LOG", "old_data / new_data are atomic JSONB row snapshots written once by trigger and never edited."),
    ]
    trs = "\n".join(
        f"<tr><td><code>{t}</code></td><td class='c'>&#10003;</td><td class='c'>&#10003;</td><td class='c'>&#10003;</td><td class='c'>&#10003;</td><td>{esc(why)}</td></tr>"
        for t, why in rows
    )
    return f'''<table class="grid small">
  <tr><th>Relation</th><th class="c">1NF</th><th class="c">2NF</th><th class="c">3NF</th><th class="c">BCNF</th><th>Justification</th></tr>
  {trs}
</table>'''


def extract_midterm_ddl() -> str:
    mid_html = read("docs/submissions/midterm.html")
    blocks = re.findall(r'<pre class="ct">(.*?)</pre>', mid_html, re.S)
    cards = "\n".join(f'<pre class="ct">{b}</pre>' for b in blocks)
    return f'<div class="ddl-grid">\n{cards}\n</div>'


def extract_midterm_queries() -> str:
    mid_html = read("docs/submissions/midterm.html")
    qblocks = re.findall(
        r'<div class="q"><h3>(4\.\d+ .*?)</h3>\s*<pre>(.*?)</pre><div class="ob"><p class="lbl">Output:</p><pre class="out">(.*?)</pre></div></div>',
        mid_html,
        re.S,
    )
    parts = []
    for title, qsql, qout in qblocks:
        parts.append(
            f'<div class="q"><h4>{title}</h4><pre>{qsql}</pre>'
            f'<div class="ob"><p class="lbl">Output:</p><pre class="out">{qout}</pre></div></div>'
        )
    parts.append('''<div class="q"><h4>4.6 Predictive Risk Scoring via In-SQL Naive Bayes (lot_risk_scores)</h4>
<pre>select lot_code, ingredient, supplier,
       round(p_fail * 100, 1) as risk_pct, risk_band
  from lot_risk_scores()
 order by p_fail desc
 limit 8;</pre>
<div class="ob"><p class="lbl">Output:</p><pre class="out">   lot_code   |    ingredient     |          supplier          | risk_pct | risk_band
--------------+-------------------+----------------------------+----------+-----------
 IL-2026-0280 | Tomato            | Greenline Agro Aggregators |     98.3 | high
 IL-2026-0253 | Tomato            | Greenline Agro Aggregators |     98.3 | high
 IL-2026-0299 | Tomato            | Greenline Agro Aggregators |     98.3 | high
 IL-2026-0316 | Tomato            | Greenline Agro Aggregators |     98.3 | high
 IL-2026-0210 | Tomato            | Greenline Agro Aggregators |     98.3 | high
 IL-2026-0265 | Tomato            | Greenline Agro Aggregators |     98.3 | high
 IL-2026-0228 | Tomato            | Greenline Agro Aggregators |     98.3 | high
 IL-2026-0029 | Red Chilli Powder | Greenline Agro Aggregators |     95.8 | high
(8 rows)</pre></div></div>''')
    return "\n".join(parts)


def snippet(rel_path: str, start: int, end: int) -> str:
    lines = read(rel_path).splitlines()
    return esc("\n".join(lines[start - 1 : end]))


def build_html(toc_pages: dict[str, int] | None = None) -> str:
    tp = toc_pages or {}
    pg = lambda key: str(tp.get(key, "1"))

    core_sql = read("supabase/migrations/20261119000100_core_schema.sql")
    enums_block = "\n".join(
        f"create type {m.group(1)} as enum {re.sub(r'\\s+', ' ', m.group(2))};"
        for m in re.finditer(r"create type public\.(\w+) as enum\s*(\(.*?\));", core_sql, re.S)
    )

    dfds = extract_dfd_svgs()
    norm_fd_svg = extract_norm_fd_svg()
    norm_matrix_html = norm_21_matrix()
    norm5_html = extract_section_norm5()
    ddl_grid_html = extract_midterm_ddl()
    queries_html = extract_midterm_queries()

    mid_html = read("docs/submissions/midterm.html")
    table_rows = re.findall(r"<tr><td>(\d+)</td><td><b>(\w+)</b></td><td>(.*?)</td><td class='r'>(\d+)</td></tr>", mid_html)
    counts_rows_html = "\n".join(
        f"<tr><td>{no}</td><td><code>{tbl}</code></td><td>{desc}</td><td class='r'>{cnt}</td></tr>"
        for no, tbl, desc, cnt in table_rows
    )

    pop_html = "\n".join(m.group(0) for m in re.finditer(r'<div class="q"><h3>3\.\d+ .*?</div>', mid_html, re.S))
    pop_html = pop_html.replace("<h3>", "<h4>").replace("</h3>", "</h4>")

    srs_html = read("docs/submissions/srs.html")
    rel_tbl_m = re.search(r'<h3>Relations, primary keys and foreign keys</h3>\s*(<table class="grid small">.*?</table>)', srs_html, re.S)
    rel_tbl_html = rel_tbl_m.group(1) if rel_tbl_m else ""

    snip_movement = snippet("supabase/migrations/20261119000200_helpers_and_triggers.sql", 107, 152)
    snip_batch = snippet("supabase/migrations/20261119000300_business_functions.sql", 79, 108)
    snip_fefo = snippet("supabase/migrations/20261119000300_business_functions.sql", 40, 73)
    snip_risk = snippet("supabase/migrations/20261125000740_predictive_risk.sql", 11, 57)
    snip_rls = snippet("supabase/migrations/20261119000500_row_level_security.sql", 41, 65)
    snip_auth = snippet("lib/auth.ts", 20, 58)

    toc_entries = [
        ("ch1", "CHAPTER 1", "INTRODUCTION", True),
        ("s1_1", "", "1.1 Terminology", False),
        ("s1_2", "", "1.2 Purpose", False),
        ("s1_3", "", "1.3 Motivation", False),
        ("s1_4", "", "1.4 Problem Statement", False),
        ("s1_5", "", "1.5 Objective", False),
        ("s1_6", "", "1.6 Scope and Relevance", False),
        ("ch2", "CHAPTER 2", "REQUIREMENT SPECIFICATION", True),
        ("s2_1", "", "2.1 Specific Requirements", False),
        ("s2_1_1", "", "2.1.1 Functional Requirements", False),
        ("s2_1_2", "", "2.1.2 Non-Functional Requirements", False),
        ("s2_2_2", "", "2.2.2 Hardware Requirements", False),
        ("s2_2_3", "", "2.2.3 Software Requirements", False),
        ("ch3", "CHAPTER 3", "DESIGN", True),
        ("s3_1", "", "3.1 E-R Diagram", False),
        ("s3_1_1", "", "3.1.1 Schema Representation", False),
        ("s3_2", "", "3.2 Normalization", False),
        ("s3_2_1", "", "3.2.1 Schema after Normalization", False),
        ("s3_3", "", "3.3 Front End Design", False),
        ("ch4", "CHAPTER 4", "IMPLEMENTATION DETAILS", True),
        ("s4_1", "", "4.1 Database Implementation", False),
        ("s4_1_1", "", "4.1.1 Table Creation", False),
        ("s4_1_2", "", "4.1.2 Table Population", False),
        ("s4_1_3", "", "4.1.3 Query Execution and Output", False),
        ("s4_1_4", "", "4.1.4 Security Features", False),
        ("s4_2", "", "4.2 Front End Implementation", False),
        ("s4_2_1", "", "4.2.1 Form Creation", False),
        ("s4_2_2", "", "4.2.2 Connectivity to the Database", False),
        ("s4_2_3", "", "4.2.3 Report Generation", False),
        ("s4_2_4", "", "4.2.4 Security Features", False),
        ("ch5", "CHAPTER 5", "TESTING AND RESULTS", True),
        ("s5_1", "", "5.1 Database Testing", False),
        ("s5_1_1", "", "5.1.1 Test Cases", False),
        ("s5_2", "", "5.2 Front End Testing", False),
        ("s5_2_1", "", "5.2.1 Test Cases", False),
        ("s5_3", "", "5.3 System Testing", False),
        ("s5_3_1", "", "5.3.1 Test Cases", False),
        ("ch6", "CHAPTER 6", "CONCLUSION", True),
        ("s6_1", "", "6.1 Limitations", False),
        ("s6_2", "", "6.2 Future Enhancements", False),
        ("refs", "REFERENCES", "", True),
        ("appa", "APPENDIX A", "CODE SNIPPETS", True),
        ("appb", "APPENDIX B", "SCREENSHOTS", True),
    ]

    toc_rows = []
    for key, chap, title, is_major in toc_entries:
        if chap and title and is_major:
            label = f"<b>{esc(chap)}: {esc(title)}</b>"
        elif is_major:
            label = f"<b>{esc(chap)}</b>"
        else:
            label = esc(title)
        cls = "toc-major" if is_major else ("toc-sub" if key.count("_") >= 2 else "toc-sec")
        toc_rows.append(
            f'<div class="toc-row {cls}">'
            f'<span class="toc-lbl">{label}</span>'
            f'<span class="toc-dots"></span>'
            f'<span class="toc-pg">{pg(key)}</span>'
            f'</div>'
        )
    toc_html = "\n".join(toc_rows)

    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>FoodTrace – Final Project Report (CD252IA)</title>
<style>
  @page {{
    size: Letter;
    margin: 0.9in 0.85in 0.85in 0.85in;
    @top-left {{
      content: "FoodTrace – Intelligent Food Traceability & Safety Management System";
      font-family: "Times New Roman", Times, serif;
      font-size: 8.5pt;
      color: #333;
      border-bottom: 0.5pt solid #777;
      padding-bottom: 3pt;
      margin-bottom: 6pt;
    }}
    @top-right {{
      content: "RVCE · Dept. of ISE (CD252IA)";
      font-family: "Times New Roman", Times, serif;
      font-size: 8.5pt;
      color: #333;
      border-bottom: 0.5pt solid #777;
      padding-bottom: 3pt;
      margin-bottom: 6pt;
    }}
    @bottom-center {{
      content: counter(page);
      font-family: "Times New Roman", Times, serif;
      font-size: 10pt;
      color: #000;
    }}
  }}
  @page front {{
    size: Letter;
    margin: 0.9in 0.85in 0.85in 0.85in;
    @top-left {{ content: none; }}
    @top-right {{ content: none; }}
    @bottom-center {{ content: none; }}
  }}
  @page landscape {{
    size: Letter landscape;
    margin: 0.45in;
    @top-left {{ content: none; }}
    @top-right {{ content: none; }}
    @bottom-center {{
      content: counter(page);
      font-family: "Times New Roman", Times, serif;
      font-size: 10pt;
      color: #000;
    }}
  }}
  @page full {{
    size: Letter;
    margin: 0.45in;
    @top-left {{ content: none; }}
    @top-right {{ content: none; }}
    @bottom-center {{
      content: counter(page);
      font-family: "Times New Roman", Times, serif;
      font-size: 10pt;
      color: #000;
    }}
  }}

  * {{ box-sizing: border-box; }}
  html, body {{ margin: 0; padding: 0; background: #fff; color: #000; }}
  body {{
    font-family: "Times New Roman", Times, serif;
    font-size: 12pt;
    line-height: 1.42;
  }}

  .front-page {{ page: front; break-after: page; }}
  .page-break {{ break-before: page; }}
  .landscape {{ page: landscape; break-before: page; break-after: page; text-align: center; }}
  .landscape img {{ display: block; width: 9.8in; max-height: 6.75in; object-fit: contain; margin: 0 auto; filter: grayscale(100%) contrast(115%); }}
  .landscape svg {{ display: block; width: 9.8in; max-height: 6.75in; margin: 0 auto; }}
  .schema-page {{ page: full; break-before: page; break-after: page; text-align: center; }}
  .schema-page img {{ display: block; height: 9.4in; width: auto; max-width: 100%; margin: 0 auto; filter: grayscale(100%) contrast(115%); }}

  /* Cover, Certificate & Declaration */
  .rv-head {{ text-align: center; line-height: 1.35; }}
  .rv-head .uni {{ font-size: 16pt; font-weight: bold; letter-spacing: 0.2pt; }}
  .rv-head .city {{ font-size: 14pt; font-weight: bold; }}
  .rv-head .aff {{ font-size: 11.5pt; font-style: italic; }}
  .rv-head .dept {{ font-size: 12.5pt; font-weight: bold; margin-top: 5pt; }}
  .rv-logo {{ display: block; width: 1.3in; height: auto; margin: 16pt auto; filter: grayscale(100%) contrast(115%); }}
  .cover-title {{ text-align: center; font-size: 16.5pt; font-weight: bold; margin: 14pt 0 10pt; line-height: 1.3; }}
  .cover-sub {{ text-align: center; font-size: 13pt; font-weight: bold; line-height: 1.45; margin-bottom: 18pt; }}
  .cover-label {{ text-align: center; font-size: 12pt; margin: 10pt 0 5pt; }}
  .cover-team {{ display: flex; justify-content: space-between; font-size: 12pt; font-weight: bold; margin: 8pt 16pt 18pt; }}
  .cover-guide {{ text-align: center; font-size: 12pt; font-weight: bold; line-height: 1.45; margin: 12pt 0 22pt; }}
  .cover-deg {{ text-align: center; font-size: 12pt; font-weight: bold; line-height: 1.5; margin-top: 18pt; }}

  .sec-banner {{ text-align: center; font-size: 14pt; font-weight: bold; text-decoration: underline; margin: 16pt 0 16pt; }}
  .justify {{ text-align: justify; hyphens: auto; margin: 0 0 10pt; }}
  .sig-row {{ display: flex; justify-content: space-between; margin-top: 46pt; font-size: 11pt; line-height: 1.38; }}
  .sig-col {{ width: 45%; }}
  .sig-col.right {{ text-align: right; }}
  .exam-box {{ margin-top: 38pt; font-size: 11.5pt; }}
  .exam-row {{ display: flex; justify-content: space-between; margin-top: 22pt; }}
  .decl-sign {{ margin-top: 40pt; display: flex; justify-content: space-between; font-size: 11.5pt; line-height: 2.0; }}

  /* Table of contents */
  .toc-title {{ text-align: center; font-size: 13.5pt; font-weight: bold; text-decoration: underline; margin: 0 0 10pt; }}
  .toc-row {{ display: flex; align-items: baseline; font-size: 10pt; line-height: 1.24; }}
  .toc-major {{ margin-top: 4pt; font-size: 10.5pt; }}
  .toc-sec {{ padding-left: 14pt; }}
  .toc-sub {{ padding-left: 28pt; font-size: 9.6pt; }}
  .toc-dots {{ flex: 1; border-bottom: 1px dotted #444; margin: 0 6pt; }}
  .toc-pg {{ min-width: 22pt; text-align: right; }}

  /* Uniform Chapter & Section Headings */
  h1.chap {{
    text-align: center;
    font-size: 15pt;
    font-weight: bold;
    margin: 0 0 14pt;
    padding-bottom: 6pt;
    border-bottom: 1.5pt solid #000;
    text-transform: uppercase;
    line-height: 1.35;
    break-after: avoid;
  }}
  h1.chap span {{
    display: block;
    font-size: 12.5pt;
    font-weight: bold;
    letter-spacing: 0.5pt;
    margin-bottom: 3pt;
  }}
  h2 {{ font-size: 12.5pt; font-weight: bold; margin: 13pt 0 5pt; break-after: avoid; border-bottom: 0.5pt solid #bbb; padding-bottom: 2pt; }}
  h3 {{ font-size: 11.5pt; font-weight: bold; margin: 10pt 0 4pt; break-after: avoid; }}
  h4 {{ font-size: 11pt; font-weight: bold; margin: 8pt 0 3pt; break-after: avoid; }}
  p {{ margin: 0 0 7pt; text-align: justify; hyphens: auto; }}
  ul, ol {{ margin: 2pt 0 8pt 20pt; padding: 0; }}
  li {{ margin: 0 0 3pt; text-align: justify; }}
  code {{ font-family: "Courier New", Courier, monospace; font-size: 9.5pt; }}

  /* Monochrome Print-Safe Tables */
  table.grid {{ width: 100%; border-collapse: collapse; font-size: 9.8pt; margin: 5pt 0 9pt; }}
  table.grid th, table.grid td {{ border: 0.75pt solid #000; padding: 3pt 5.5pt; text-align: left; vertical-align: top; }}
  table.grid th {{ background: #e6e6e6; font-weight: bold; color: #000; }}
  table.grid td.r {{ text-align: right; }}
  table.grid td.c, table.grid th.c {{ text-align: center; }}
  table.grid.small {{ font-size: 8.4pt; }}
  table.grid.small th, table.grid.small td {{ padding: 1.7pt 4pt; }}
  table.grid tr {{ break-inside: avoid; }}
  .keep-tbl {{ break-inside: avoid; }}

  /* Monochrome Code & Output Blocks */
  pre {{
    font-family: "Courier New", Courier, monospace;
    font-size: 8.5pt;
    line-height: 1.28;
    margin: 4pt 0 8pt;
    padding: 6pt 8pt;
    border: 0.75pt solid #333;
    background: #fff;
    color: #000;
    white-space: pre-wrap;
    word-break: break-word;
    break-inside: avoid;
  }}
  pre.out {{ background: #f2f2f2; border-color: #333; }}
  p.lbl {{ font-weight: bold; font-size: 10pt; margin: 3pt 0 1pt; }}
  .q {{ break-inside: avoid; margin-bottom: 10pt; }}
  .ddl-grid {{ column-count: 2; column-gap: 12pt; }}
  pre.ct {{ font-size: 7.6pt; line-height: 1.22; padding: 4pt 6pt; margin: 0 0 8pt; break-inside: avoid; }}

  /* Normalization step cards */
  .tbl {{ margin-bottom: 12pt; break-inside: avoid; }}
  .tbl h2 {{ font-size: 11.2pt; border-bottom: 1pt solid #000; padding-bottom: 2pt; margin: 8pt 0 4pt; }}
  .tbl h3 {{ font-size: 10.2pt; margin: 4pt 0 1pt; }}
  .tbl p {{ font-size: 9.8pt; margin: 0 0 2.5pt; }}
  .rel {{ margin: 2pt 0 4pt; }}
  .rn {{ font-weight: bold; font-size: 9.8pt; margin-bottom: 1pt; }}
  .cells {{ display: flex; flex-wrap: wrap; row-gap: 3pt; }}
  .c {{ border: 0.9pt solid #000; margin-left: -0.9pt; padding: 2pt 4pt; font-size: 8.6pt; white-space: nowrap; background: #fff; }}
  .c:first-child {{ margin-left: 0; }}
  .c.k {{ text-decoration: underline; font-weight: bold; background: #ebebeb; }}
  .grp {{ display: inline-flex; border: 1.4pt dashed #000; margin-left: 3pt; padding: 1.5pt; }}
  .grp::before {{ content: "{{"; font-size: 14pt; line-height: 1; margin-right: 2pt; }}
  .grp::after {{ content: "}}"; font-size: 14pt; line-height: 1; margin-left: 2pt; }}
  .grp .c:first-child {{ margin-left: 0; }}

  /* Figures & B&W Print Screenshots */
  figure {{ margin: 8pt 0 12pt; text-align: center; break-inside: avoid; }}
  figure img {{ display: block; max-width: 100%; max-height: 3.35in; margin: 0 auto; border: 0.75pt solid #333; }}
  figure img.ui-bw {{ filter: grayscale(100%) invert(94%) contrast(122%); border: 1pt solid #000; }}
  figure img.doc-bw {{ filter: grayscale(100%) contrast(115%); border: 1pt solid #000; }}
  figcaption {{ font-size: 9.8pt; margin-top: 4pt; text-align: center; color: #000; }}
  .dfd-box svg {{ width: 100%; height: auto; max-height: 6.9in; display: block; margin: 0 auto; }}
  .dfd-legend svg {{ width: 100%; height: auto; max-height: 0.8in; display: block; margin: 6pt auto 0; }}
  .fig {{ font-size: 10pt; font-weight: bold; margin-top: 5pt; text-align: center; color: #000; }}
</style>
</head>
<body>

<!-- ==================== 1. COVER PAGE ==================== -->
<section class="front-page">
  <div class="rv-head">
    <div class="uni">RV COLLEGE OF ENGINEERING <sup>&reg;</sup></div>
    <div class="city">BENGALURU-560059</div>
    <div class="aff">(Autonomous Institution Affiliated to VTU, Belagavi)</div>
  </div>
  <img src="rvce-logo.png" alt="RV College of Engineering Logo" class="rv-logo">
  <div class="cover-title">&ldquo;FoodTrace &ndash; Intelligent Food Traceability &amp; Safety Management System&rdquo;</div>
  <div class="cover-sub">
    Report<br>
    Database Management Systems<br>
    (CD252IA)
  </div>
  <div class="cover-label">Submitted By</div>
  <div class="cover-team">
    <span>Aryan Chauhan (1RV24IS017)</span>
    <span>Aastha Singh (1RV24IS004)</span>
  </div>
  <div class="cover-label">Under the Guidance of</div>
  <div class="cover-guide">
    <b>DR. PADMASHREE T</b><br>
    Associate Professor
  </div>
  <div class="cover-deg">
    in partial fulfillment for the award of degree of<br>
    <span style="font-size:14.5pt">Bachelor of Engineering</span><br>
    in<br>
    INFORMATION SCIENCE AND ENGINEERING<br>
    <span style="font-size:12pt">2026-27</span>
  </div>
</section>

<!-- ==================== 2. CERTIFICATE PAGE ==================== -->
<section class="front-page">
  <div class="rv-head">
    <div class="uni" style="font-size:14pt">RV COLLEGE OF ENGINEERING<sup>&reg;</sup>, BENGALURU - 560059</div>
    <div class="aff">(Autonomous Institution Affiliated to VTU, Belagavi)</div>
    <div class="dept">DEPARTMENT OF INFORMATION SCIENCE AND ENGINEERING</div>
  </div>
  <img src="rvce-logo.png" alt="RVCE Logo" class="rv-logo" style="width:1.1in;margin:12pt auto">
  <div class="sec-banner">CERTIFICATE</div>
  <p class="justify">
    Certified that the Mini Project work entitled &lsquo;FoodTrace &ndash; Intelligent Food Traceability &amp; Safety Management
    System&rsquo; has been carried out as a part of Database Management Systems Laboratory (CD252IA) in partial fulfillment
    for the award of degree of Bachelor of Engineering in Information Science and Engineering of the Visvesvaraya
    Technological University, Belagavi during the year 2026-2027 by <b>Aryan Chauhan (1RV24IS017)</b> and
    <b>Aastha Singh (1RV24IS004)</b>, who are bonafide students of RV College of Engineering<sup>&reg;</sup>, Bengaluru.
    It is certified that all the corrections/suggestions indicated for the internal assessment have been incorporated in
    the report deposited in the departmental library. The report has been approved as it satisfies the academic
    requirements in respect of work prescribed by the institution for the said degree.
  </p>
  <div class="sig-row">
    <div class="sig-col">
      <b>DR. PADMASHREE T</b><br>
      <b>Associate Professor</b><br>
      <span style="font-size:10pt">Department of ISE,<br>RVCE, Bengaluru-59</span>
    </div>
    <div class="sig-col right">
      <b>Dr Mamatha GS</b><br>
      <b>Head of the Department</b><br>
      <span style="font-size:10pt">Department of ISE,<br>RVCE, Bengaluru-59</span>
    </div>
  </div>
  <div class="exam-box">
    <b>Name of the Examiners &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Signature with Date</b>
    <div class="exam-row"><span>1. ___________________________</span><span>___________________________</span></div>
    <div class="exam-row"><span>2. ___________________________</span><span>___________________________</span></div>
  </div>
</section>

<!-- ==================== 3. DECLARATION PAGE ==================== -->
<section class="front-page">
  <div class="rv-head">
    <div class="uni" style="font-size:14pt">RV COLLEGE OF ENGINEERING<sup>&reg;</sup>, BENGALURU - 560059</div>
    <div class="aff">(Autonomous Institution Affiliated to VTU, Belagavi)</div>
    <div class="dept">DEPARTMENT OF INFORMATION SCIENCE AND ENGINEERING</div>
  </div>
  <div class="sec-banner" style="margin-top:24pt">DECLARATION</div>
  <p class="justify">
    We, <b>Aryan Chauhan</b> and <b>Aastha Singh</b>, are students of Fifth Semester B.E. Department of Information
    Science and Engineering, RV College of Engineering<sup>&reg;</sup>, bearing USN: <b>1RV24IS017</b> and
    <b>1RV24IS004</b>, hereby declare that the project titled &ldquo;FoodTrace &ndash; Intelligent Food Traceability &amp;
    Safety Management System&rdquo; has been carried out as a part of DATABASE MANAGEMENT SYSTEMS (CD252IA) by us and
    submitted in partial fulfillment of the program requirements for the award of degree in Bachelor of Engineering in
    Information Science and Engineering of the Visvesvaraya Technological University, Belagavi during the year 2026-2027.
  </p>
  <p class="justify">
    Further we declare that the content of the report has not been submitted previously by anybody for the award of
    any degree or diploma to any other University.
  </p>
  <div class="decl-sign">
    <div>
      <b>Place:</b> Bengaluru<br>
      <b>Date:</b> _______________
    </div>
    <div>
      <b>Name &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Signature with Date</b><br>
      Aryan Chauhan (1RV24IS017) &nbsp;&nbsp; ___________________<br>
      Aastha Singh (1RV24IS004) &nbsp;&nbsp;&nbsp;&nbsp;&nbsp; ___________________
    </div>
  </div>
</section>

<!-- ==================== 4. TABLE OF CONTENTS ==================== -->
<section class="front-page">
  <div class="toc-title">TABLE OF CONTENTS</div>
  {toc_html}
</section>

<!-- ==================== CHAPTER 1: INTRODUCTION ==================== -->
<h1 id="ch1" class="chap"><span>CHAPTER 1</span>INTRODUCTION</h1>
<p>
  <b>FoodTrace</b> is a database-driven, full-stack food traceability, cold-chain monitoring, quality assurance, and
  recall management platform designed to track packaged food products end-to-end from farm harvest to retail shelves
  and consumer verification. Built on hosted <b>PostgreSQL 17 (Supabase Cloud)</b> and <b>Next.js 16</b>, FoodTrace
  replaces fragmented paper invoices and spreadsheets with a unified, normalized relational schema governed by
  database-level constraints, triggers, transactional PL/pgSQL functions, and Row-Level Security (RLS).
</p>

<h2 id="s1_1">1.1 Terminology</h2>
<ul>
  <li><b>Ingredient Lot (<code>IL-YYYY-NNNN</code>):</b> A physical, traceable delivery of a single raw ingredient from one farm via one supplier to one receiving factory.</li>
  <li><b>Production Batch (<code>PB-YYYY-NNNN</code>):</b> One manufacturing run of a finished product SKU on a factory line consuming one or more accepted ingredient lots.</li>
  <li><b>Finished Lot (<code>FL-YYYY-NNNN</code>):</b> The packaged output of a batch, assigned a shelf-life expiry date and a unique UUID <code>qr_token</code> for consumer verification.</li>
  <li><b>Forward &amp; Backward Traceability:</b> Forward trace tracks a raw ingredient lot downstream to batches, warehouses, shipments, and retailers; backward trace tracks a finished pack upstream to its batch, raw ingredient lots, suppliers, and farms.</li>
  <li><b>FEFO (First-Expired-First-Out):</b> An inventory allocation policy that dispatches earliest-expiring, released, non-quarantined finished lots first to reduce spoilage.</li>
  <li><b>Cold-Chain Excursion:</b> A temperature reading on a refrigerated shipment that falls outside its allowed <code>[min_temp_c, max_temp_c]</code> band.</li>
  <li><b>Quarantine / Hold / Recall:</b> Automated safety states applied by triggers and recall transactions to prevent unsafe stock from entering production or leaving warehouses.</li>
  <li><b>Row-Level Security (RLS):</b> PostgreSQL row-filtering policies evaluated per authenticated user JWT so each supply-chain partner sees only its permitted records.</li>
  <li><b>Weak Entity &amp; Controlled Redundancy:</b> <code>temperature_reading</code> is a weak entity keyed by <code>(shipment_id, recorded_at)</code>; <code>inventory.quantity_on_hand</code> is a controlled redundancy maintained exclusively by the ledger trigger.</li>
</ul>

<h2 id="s1_2">1.2 Purpose</h2>
<p>
  The purpose of FoodTrace is to guarantee end-to-end food safety visibility and sub-second recall precision. When a
  laboratory detects chemical, microbial, or allergen contamination in an ingredient lot or finished batch&mdash;or when a
  refrigerated truck suffers a cold-chain breach&mdash;FoodTrace immediately identifies every affected batch, warehouse
  balance, outbound shipment, and retail store, quarantines remaining stock atomically, and communicates verified safety
  status to consumers via QR codes.
</p>

<h2 id="s1_3">1.3 Motivation</h2>
<p>
  In conventional food supply chains, procurement records, factory batch sheets, lab certificates, warehouse stock logs,
  and transport receipts are stored in disconnected silos. Tracing a single contaminated spice lot across suppliers and
  distributors routinely takes several days of manual reconciliation. Slow or imprecise recalls endanger public health
  and force companies to destroy entire product lines unnecessarily. Enforcing traceability links, stock invariants,
  and access control directly inside a relational database eliminates these blind spots.
</p>

<h2 id="s1_4">1.4 Problem Statement</h2>
<p>
  Existing manual and spreadsheet-based supply-chain records fail to enforce referential links between raw ingredient
  deliveries, production consumption, quality tests, warehouse ledgers, and retail shipments. Without atomic database
  transactions and row-level locking, concurrent warehouse dispatches risk negative stock, failed lab results fail to
  automatically block compromised lots, and downstream recall impact assessment becomes slow and error-prone.
</p>

<h2 id="s1_5">1.5 Objective</h2>
<ul>
  <li>Design and implement a 3NF/BCNF-normalized PostgreSQL schema with 21 tables, strict domain/chronological <code>CHECK</code> constraints, and referential integrity (<code>ON DELETE RESTRICT</code> / <code>CASCADE</code>).</li>
  <li>Enforce all multi-step operational invariants&mdash;lot consumption, warehouse transfers, FEFO shipment allocation, dispatch deduction, and recall quarantine&mdash;inside atomic PL/pgSQL transactions and database triggers.</li>
  <li>Secure all operational data using PostgreSQL Row-Level Security across six distinct roles while exposing a privacy-preserving <code>SECURITY DEFINER</code> QR verification gateway for consumers.</li>
  <li>Integrate intelligent features directly over the live database: an in-SQL Naive Bayes predictive risk radar, an interactive 3D farm-to-fork digital twin, a React Flow traceability explorer, and a tool-whitelisted bilingual (English/Hindi) AI Copilot and Snap-to-Recall lab scanner.</li>
</ul>

<h2 id="s1_6">1.6 Scope and Relevance</h2>
<p>
  FoodTrace covers the full operational lifecycle across farms, suppliers, ingredients, factories, products, production
  batches, lab inspections, warehouses, stock ledgers, shipments, cold-chain telemetry, recalls, and public consumer
  passports. Beyond core DBMS education (ER modeling, normalization, triggers, ACID concurrency, and RLS), the system
  directly aligns with Indian <b>FSSAI</b> traceability and recall-readiness requirements by keeping lot-level
  provenance, license identifiers (GSTIN, 14-digit FSSAI), and consumer allergen/recall notices verifiable in real time.
</p>

<!-- ==================== CHAPTER 2: REQUIREMENT SPECIFICATION ==================== -->
<div class="page-break"></div>
<h1 id="ch2" class="chap"><span>CHAPTER 2</span>REQUIREMENT SPECIFICATION</h1>

<h2 id="s2_1">2.1 Specific Requirements</h2>

<h3 id="s2_1_1">2.1.1 Functional Requirements</h3>
<ul>
  <li><b>FR1 Authentication &amp; Role-Based Access Control:</b> Sign up, sign in, password reset, and sign out via Supabase Auth; six roles (<code>super_admin</code>, <code>quality_inspector</code>, <code>manufacturer</code>, <code>warehouse_manager</code>, <code>supplier</code>, <code>retailer</code>) enforced by PostgreSQL RLS.</li>
  <li><b>FR2 Master Directory Management:</b> Super admins create, edit, and delete farms, suppliers, ingredients, products, factories, warehouses, and retailers; records referenced by traceability history are protected by <code>ON DELETE RESTRICT</code>.</li>
  <li><b>FR3 Ingredient Procurement &amp; Goods-In:</b> Suppliers/manufacturers order pending ingredient lots; receiving factories record goods-in acceptance or rejection via <code>receive_ingredient_lot()</code>; remaining quantity is derived dynamically.</li>
  <li><b>FR4 Production Batching &amp; Packing:</b> Manufacturers create batches consuming multiple accepted, unexpired, same-factory ingredient lots atomically (<code>create_production_batch()</code>), pack finished lots with unique QR tokens (<code>register_finished_lot()</code>), and reconcile unit yield (<code>batch_reconciliation()</code>).</li>
  <li><b>FR5 Quality Assurance &amp; Auto-Hold:</b> Inspectors record lab tests; triggers derive <code>pass</code>/<code>fail</code> from specification limits and automatically quarantine failed ingredient lots or place failed finished lots/inventory on hold. Release requires a newer passing re-test (<code>release_finished_lot()</code>).</li>
  <li><b>FR6 Inventory Ledger &amp; Warehouse Operations:</b> Append-only <code>inventory_movement</code> ledger handles receipts, dispatches, inter-warehouse transfers (<code>transfer_inventory()</code>), adjustments, and damage write-offs while blocking negative stock and unsafe dispatches.</li>
  <li><b>FR7 FEFO Shipments &amp; Cold-Chain Telemetry:</b> Plan shipments with automatic First-Expired-First-Out allocation (<code>allocate_fefo()</code>), dispatch atomically (<code>dispatch_shipment()</code>), track delivery/delays, and detect cold-chain excursions via <code>temperature_reading</code>.</li>
  <li><b>FR8 Forward/Backward Traceability &amp; 3D World:</b> Interactive DAG graph, chronological timeline, table view (<code>trace_forward()</code>, <code>trace_backward()</code>), and 3D supply-chain visualization (Explore, Product Journey, Contamination Spread).</li>
  <li><b>FR9 Recall Impact Simulation &amp; Register:</b> Compute exact downstream blast radius (<code>recall_impact()</code>) across batches, finished lots, warehouses, trucks, and retailers; track recall recovery and closure in PostgreSQL.</li>
  <li><b>FR10 Predictive ML Risk Radar:</b> Train a Laplace-smoothed Naive Bayes classifier in SQL (<code>lot_risk_scores()</code>, <code>risk_model_stats()</code>) to rank incoming lots by failure probability before testing.</li>
  <li><b>FR11 Bilingual AI Copilot &amp; Snap-to-Recall:</b> Voice/text English &amp; Hindi Q&amp;A restricted to 10 whitelisted read-only tools, plus vision extraction from lab report images/PDFs into recall impact and bilingual notices.</li>
  <li><b>FR12 Public QR Product Passport:</b> Consumers verify any pack at <code>/verify/[token]</code> via <code>verify_product()</code> without authentication or exposure of confidential supplier/pricing/stock fields.</li>
</ul>

<h3 id="s2_1_2">2.1.2 Non-Functional Requirements</h3>
<ul>
  <li><b>Security &amp; Privacy:</b> RLS enabled on all 21 tables; anonymous role has zero table privileges; service-role key never shipped to the browser; 3-layer Zod + DB validation prevents SQL injection and malformed input.</li>
  <li><b>Data Integrity &amp; Atomicity:</b> 3NF/BCNF schema with 21 enum types and strict <code>CHECK</code> constraints; multi-row operations execute as single ACID transactions.</li>
  <li><b>Concurrency Control:</b> Deterministic row-lock ordering (<code>ORDER BY id FOR UPDATE</code>) eliminates deadlocks and serializes concurrent stock withdrawals.</li>
  <li><b>Performance:</b> Targeted B-tree and partial indexes enable sub-millisecond trace queries; Next.js Cache Components and streaming Suspense optimize page load latency.</li>
  <li><b>Availability &amp; Maintainability:</b> Managed Supabase Cloud PostgreSQL with versioned SQL migrations, generated TypeScript database types (<code>types/database.ts</code>), and an automated SQL rollback test suite.</li>
</ul>

<h2 id="s2_2_2">2.2.2 Hardware Requirements</h2>
<table class="grid">
  <tr><th>Component</th><th>Minimum Requirement</th><th>Recommended / Project Environment</th></tr>
  <tr><td>Developer Workstation</td><td>64-bit dual-core CPU, 8 GB RAM, 10 GB free storage</td><td>Apple Silicon / Quad-core CPU, 16 GB RAM, SSD</td></tr>
  <tr><td>Client Device</td><td>Modern browser, 4 GB RAM, 1280&times;720 display</td><td>Responsive down to 375 px mobile; WebGL GPU for 3D World (2D fallback included)</td></tr>
  <tr><td>Database Server</td><td colspan="2">Hosted Supabase Cloud managed PostgreSQL 17.12 instance (Asia-Pacific region); no local DB server required</td></tr>
  <tr><td>Network</td><td>Broadband 5 Mbps</td><td>HTTPS access to <code>*.supabase.co</code> and port 5432 session pooler</td></tr>
</table>

<h2 id="s2_2_3">2.2.3 Software Requirements</h2>
<table class="grid">
  <tr><th>Layer</th><th>Software &amp; Versions Used</th></tr>
  <tr><td>Operating System</td><td>macOS / Linux / Windows 10+; Chrome, Edge, Firefox, or Safari browser</td></tr>
  <tr><td>Database Engine</td><td>PostgreSQL 17.12 (Supabase Cloud), PL/pgSQL, Row-Level Security, <code>psql</code> 17 client</td></tr>
  <tr><td>Backend Services</td><td>Supabase Auth, Supabase Storage (<code>product-media</code>, <code>reports</code>), Supabase Data API, Supabase CLI 3.2.0</td></tr>
  <tr><td>Application Framework</td><td>Next.js 16.4.6 (App Router, Turbopack, Cache Components), React 19.3.0, TypeScript 5, Node.js, pnpm 10.17.0</td></tr>
  <tr><td>UI, Charts &amp; 3D</td><td>Tailwind CSS 4.3.3, shadcn/ui (Base UI 1.9.0), Motion 14.14.0, Recharts 3.11.0, TanStack Table 9.3.1, React Flow 13.0.2, Three.js 0.187.0 / React Three Fiber 9.8.2</td></tr>
  <tr><td>Validation, QR &amp; AI</td><td>Zod 4.6.7, React Hook Form 7.92.0, <code>qrcode</code> 1.5.4, Google Gemini REST API (optional)</td></tr>
</table>

<!-- ==================== CHAPTER 3: DESIGN ==================== -->
<div class="page-break"></div>
<h1 id="ch3" class="chap"><span>CHAPTER 3</span>DESIGN</h1>

<h2 id="s3_1">3.1 E-R Diagram</h2>
<p>
  The conceptual Entity-Relationship model was generated directly by introspecting the live Supabase PostgreSQL catalog
  (<code>diagrams/source/introspect.sql</code>). It comprises <b>14 strong entities</b> (<code>FARM</code>,
  <code>SUPPLIER</code>, <code>INGREDIENT</code>, <code>INGREDIENT_LOT</code>, <code>FACTORY</code>,
  <code>PRODUCT</code>, <code>PRODUCTION_BATCH</code>, <code>FINISHED_LOT</code>, <code>QUALITY_TEST</code>,
  <code>WAREHOUSE</code>, <code>INVENTORY</code>, <code>SHIPMENT</code>, <code>RETAILER</code>, <code>RECALL</code>),
  <b>1 genuine weak entity</b> (<code>TEMPERATURE_READING</code>, identified by owner <code>SHIPMENT</code> and
  partial key <code>recorded_at</code> via identifying relationship <i>MONITORS</i>), and <b>3 M:N relationships with
  attributes</b> (<i>CONSUMES</i> &rarr; <code>BATCH_INPUT</code>, <i>CARRIES</i> &rarr; <code>SHIPMENT_ITEM</code>,
  and <i>AFFECTS</i> &rarr; <code>RECALL_LOT</code>). Exclusive (XOR) participation is enforced on
  <code>QUALITY_TEST</code> and <code>RECALL</code> using <code>num_nonnulls(...) = 1</code>.
</p>

<section class="landscape">
  <img src="../../diagrams/foodtrace-er-diagram.svg" alt="FoodTrace ER Diagram (Chen notation)">
  <div class="fig">Figure 3.1: FoodTrace Conceptual ER Diagram (Chen Notation)</div>
</section>

<h2 id="s3_1_1">3.1.1 Schema Representation</h2>
<p>
  Transforming the conceptual model into relational tables yields <b>21 relations, 204 attributes, and 35 foreign
  keys</b> (plus <code>profile.id &rarr; auth.users.id</code>), including the three implementation/supporting tables
  <code>INVENTORY_MOVEMENT</code>, <code>PROFILE</code>, and <code>AUDIT_LOG</code>. Every independent relation uses
  a <code>uuid</code> surrogate primary key alongside a unique natural candidate key (e.g., <code>lot_code</code>,
  <code>sku</code>, <code>gstin</code>, <code>fssai_license</code>), while associative and weak tables use composite
  primary keys.
</p>
{rel_tbl_html}

<section class="schema-page">
  <img src="../../diagrams/foodtrace-relational-schema.svg" alt="FoodTrace Relational Schema">
  <div class="fig">Figure 3.2: FoodTrace Relational Schema with Referential Integrity Links</div>
</section>

<h2 id="s3_2">3.2 Normalization</h2>
<p>
  All 21 tables are normalized through <b>1NF, 2NF, 3NF, and BCNF</b>. Repeating groups are separated into associative
  tables (1NF), non-key attributes on composite keys depend on the entire key (2NF), and transitive dependencies are
  eliminated (3NF/BCNF)&mdash;for example, <code>FINISHED_LOT</code> omits <code>product_id</code> (reachable via
  <code>batch_id</code>), <code>SHIPMENT</code> omits retailer city, and <code>INGREDIENT_LOT</code> omits unit and
  derived remaining quantity. Figure 3.3 illustrates the functional dependency (FD) violations resolved during
  normalization, followed by step-by-step decomposition of the five principal operational relations.
</p>

<section class="landscape">
  {norm_fd_svg}
  <div class="fig">Figure 3.3: Functional Dependency Analysis &amp; Decomposition (1NF, 2NF, 3NF)</div>
</section>

{norm5_html}

<h2 id="s3_2_1">3.2.1 Schema after Normalization</h2>
<p>
  After decomposition, every determinant in every relation is a candidate key (BCNF). The single documented controlled
  redundancy is <code>inventory.quantity_on_hand</code>, retained so PostgreSQL can lock one row (<code>FOR UPDATE</code>)
  and enforce <code>CHECK (quantity_on_hand &gt;= 0)</code>; <code>trg_guard_inventory</code> blocks direct edits and
  <code>v_inventory_ledger_mismatch</code> verifies zero divergence against <code>inventory_movement</code>. Table 3.1
  summarizes the normalization proof across all 21 relations.
</p>
{norm_matrix_html}

<div class="page-break"></div>
<h2 id="s3_3">3.3 Front End Design</h2>
<p>
  The web interface is structured in Next.js 16 App Router around a persistent left sidebar grouped into four domains:
  <b>Ask AI</b> (Copilot, Snap-to-Recall), <b>Safety</b> (Overview, Trace, Risk Radar, Recalls, 3D World),
  <b>Operations</b> (Incoming Lots, Production, Lab Tests, Stock, Shipments), and <b>Directory</b> (Farms, Suppliers,
  Ingredients, Products, Finished Lots, Warehouses, Retailers). Visibility is tailored per role in
  <code>lib/navigation.ts</code> while PostgreSQL RLS enforces true authorization. Figures 3.4&ndash;3.6 show the
  Level 0, Level 1, and Level 2 Data Flow Diagrams in print-ready black-and-white notation.
</p>

<figure class="dfd-box">
  {dfds["l0"]}
  <div class="dfd-legend">{dfds["l0_legend"]}</div>
  <figcaption><b>Figure 3.4:</b> Level 0 Context Data Flow Diagram (DFD)</figcaption>
</figure>

<figure class="dfd-box page-break">
  {dfds["l1"]}
  <figcaption><b>Figure 3.5:</b> Level 1 Data Flow Diagram across FoodTrace Core Processes (1.0&ndash;7.0)</figcaption>
</figure>

<figure class="dfd-box page-break">
  {dfds["l2_3"]}
  <div style="margin-top:16pt">{dfds["l2_4"]}</div>
  <figcaption><b>Figure 3.6:</b> Level 2 DFD &ndash; Quality Inspection &amp; Risk Ranking (3.0) and Warehouse &amp; FEFO Shipping (4.0)</figcaption>
</figure>

<figure class="dfd-box page-break">
  {dfds["l2_5"]}
  <div style="margin-top:16pt">{dfds["l2_6"]}</div>
  <figcaption><b>Figure 3.7:</b> Level 2 DFD &ndash; Trace &amp; Recall Engine (5.0) and Snap-to-Recall AI Pipeline (6.0)</figcaption>
</figure>

<!-- ==================== CHAPTER 4: IMPLEMENTATION DETAILS ==================== -->
<div class="page-break"></div>
<h1 id="ch4" class="chap"><span>CHAPTER 4</span>IMPLEMENTATION DETAILS</h1>

<h2 id="s4_1">4.1 Database Implementation</h2>

<h3 id="s4_1_1">4.1.1 Table Creation</h3>
<p>
  The schema is deployed via 11 ordered SQL migrations in <code>supabase/migrations/</code>. Fixed domain vocabularies
  are declared as <b>21 PostgreSQL <code>ENUM</code> types</b> before creating the 21 tables with primary keys, foreign
  keys, <code>CHECK</code> constraints, and 40+ targeted B-tree/partial indexes.
</p>
<pre class="ct">{esc(enums_block)}</pre>
{ddl_grid_html}

<h3 id="s4_1_2">4.1.2 Table Population</h3>
<p>
  Master entities and eight months of realistic supply-chain transactions are loaded deterministically by
  <code>app.seed_demo_data()</code> (<code>supabase/migrations/20261119000600_demo_seed.sql</code>) through the same
  triggers and constraints that govern live traffic. Table 4.1 lists the verified live record counts, followed by
  representative master-data population queries.
</p>
<table class="grid small">
  <tr><th>#</th><th>Table</th><th>Description</th><th class="r">Rows</th></tr>
  {counts_rows_html}
</table>
{pop_html}

<h3 id="s4_1_3">4.1.3 Query Execution and Output</h3>
<p>
  Below are production SQL queries executed directly via <code>psql</code> against the hosted Supabase PostgreSQL 17.12
  database, including multi-table joins, conditional aggregation, <code>EXISTS</code> subqueries, weak-entity cold-chain
  excursion detection, and the in-SQL Naive Bayes risk classifier.
</p>
{queries_html}
<p>
  <b>Query Performance (<code>EXPLAIN ANALYZE</code>):</b> Index scans on <code>ingredient_lot_lot_code_key</code>,
  <code>batch_input_lot_idx</code>, and <code>shipment_item_lot_idx</code> resolve the full 5-table forward trace for
  <code>IL-2026-0144</code> in <b>0.117 ms</b>, backward trace for <code>FL-2026-0200</code> in <b>0.068 ms</b>, and
  the full JSONB <code>recall_impact()</code> aggregation in <b>3.838 ms</b> (<code>database/performance/explain_analyze.md</code>).
</p>

<h3 id="s4_1_4">4.1.4 Security Features</h3>
<ul>
  <li><b>Row-Level Security on All 21 Tables:</b> <code>ALTER TABLE ... ENABLE ROW LEVEL SECURITY</code> and <code>REVOKE ALL ON ... FROM anon</code> ensure anonymous users cannot read or write any table or view.</li>
  <li><b>Private <code>app</code> Schema Helpers:</b> <code>SECURITY DEFINER</code> functions (<code>app.my_role()</code>, <code>app.is_admin()</code>, <code>app.my_supplier_id()</code>, <code>app.my_factory_id()</code>, <code>app.my_warehouse_id()</code>, <code>app.my_retailer_id()</code>) resolve profile scope without triggering RLS infinite recursion.</li>
  <li><b><code>security_invoker = true</code> Views:</b> All 12 reporting views (<code>v_active_recalls</code>, <code>v_dashboard_metrics</code>, etc.) execute with the caller&rsquo;s RLS permissions.</li>
  <li><b>Triggers &amp; Immutable Audit Logs:</b> <code>trg_audit</code> logs JSONB before/after snapshots across 18 tables; <code>trg_audit_immutable</code> and <code>trg_movement_immutable</code> forbid updates/deletes; <code>trg_guard_profile</code> blocks self-promotion.</li>
  <li><b>Controlled Public Gateway:</b> Public QR verification calls only <code>verify_product(qr_token)</code> (<code>SECURITY DEFINER</code>), exposing district-level origin, allergens, and recall status while hiding suppliers, pricing, and stock.</li>
</ul>

<h2 id="s4_2">4.2 Front End Implementation</h2>

<h3 id="s4_2_1">4.2.1 Form Creation</h3>
<p>
  Every master and standard operational form is built from one shared component, <code>FormDialog</code>
  (<code>components/forms/form-dialog.tsx</code>), paired with React Hook Form and Zod schemas
  (<code>features/master/config.ts</code>, <code>features/operations/schemas.ts</code>). Fields appear in two columns
  with format hints (e.g., <code>SUP-007</code>) and automatic server-generated document codes via <code>next_code()</code>.
  Multi-item workflows use specialized dialogs: <code>CreateBatchButton</code> (<code>features/production/batch-form.tsx</code>)
  consumes multiple factory-local ingredient lots atomically, and <code>CreateShipmentButton</code>
  (<code>features/shipments/shipment-forms.tsx</code>) allocates lots via <code>allocate_fefo()</code>.
</p>

<h3 id="s4_2_2">4.2.2 Connectivity to the Database</h3>
<p>
  FoodTrace connects to Supabase Cloud using <code>@supabase/ssr</code> (<code>lib/supabase/server.ts</code>) and
  <code>proxy.ts</code>. Every server-side request calls <code>await connection()</code> before reading session cookies,
  passing the authenticated user&rsquo;s JWT so PostgreSQL enforces RLS on every query and RPC call. Read queries live in
  <code>services/*.ts</code>, while mutations execute inside Next.js Server Actions (<code>features/operations/actions.ts</code>,
  <code>features/master/actions.ts</code>) calling transactional PL/pgSQL RPCs and revalidating affected routes.
</p>

<h3 id="s4_2_3">4.2.3 Report Generation</h3>
<ul>
  <li><b>Command Centre (<code>/app</code>):</b> Time-ranged KPIs, weekly production/QA/delivery bar charts, warehouse utilisation, alerts, and recall history.</li>
  <li><b>Traceability Explorer (<code>/app/trace</code>) &amp; 3D World (<code>/app/supply-chain-3d</code>):</b> Multi-column React Flow DAG, chronological timeline, and Three.js supply-chain digital twin with Explore, Product Journey, and Contamination modes.</li>
  <li><b>Recall Simulator (<code>/app/recalls/simulate</code>) &amp; Snap-to-Recall (<code>/app/snap</code>):</b> Wave-by-wave blast-radius summary and bilingual English/Hindi consumer recall notices drafted from <code>recall_impact()</code>.</li>
  <li><b>Supplier Scorecard &amp; Batch Reconciliation:</b> Transparent 100-point weighted penalty breakdown (<code>supplier_scorecard()</code>) and mass-balance unit accounting (<code>batch_reconciliation()</code>).</li>
  <li><b>QR Product Passport (<code>/verify/[token]</code>):</b> Server-rendered SVG &amp; downloadable PNG QR codes linking to cached public safety passports.</li>
</ul>

<h3 id="s4_2_4">4.2.4 Security Features</h3>
<ul>
  <li><b>Three-Layer Validation:</b> Input is validated in the browser (Zod + HTML types), re-validated in Server Actions (with PostgreSQL errors mapped by <code>dbError()</code>), and enforced in PostgreSQL via <code>CHECK</code>/<code>UNIQUE</code>/<code>FK</code> constraints and triggers.</li>
  <li><b>Session &amp; Redirect Safety:</b> <code>proxy.ts</code> validates JWT claims with <code>getClaims()</code>; <code>safeNext()</code> blocks open redirects on login; <code>SUPABASE_SERVICE_ROLE_KEY</code> is isolated to CLI provisioning scripts only.</li>
  <li><b>AI Guardrails:</b> Server-only Gemini client (<code>lib/ai/gemini.ts</code>) restricts Copilot to 10 whitelisted read-only functions in <code>services/copilot-tools.ts</code>&mdash;never free-form SQL&mdash;with RLS enforced on every call and automatic fallback when offline.</li>
</ul>

<!-- ==================== CHAPTER 5: TESTING AND RESULTS ==================== -->
<div class="page-break"></div>
<h1 id="ch5" class="chap"><span>CHAPTER 5</span>TESTING AND RESULTS</h1>

<h2 id="s5_1">5.1 Database Testing</h2>
<p>
  Database correctness was verified against the hosted Supabase Cloud PostgreSQL 17.12 instance using the transactional
  SQL suite <code>database/tests/10_database_tests.sql</code> (all state changes executed inside <code>BEGIN &hellip; ROLLBACK</code>)
  and the live multi-session race script <code>database/tests/20_concurrency_test.sh</code> (88 SQL assertions + 2
  concurrency checks passed).
</p>
<h3 id="s5_1_1">5.1.1 Test Cases</h3>
<table class="grid small">
  <tr><th>ID</th><th>Test Case / Module</th><th>Input / Condition</th><th>Expected &amp; Observed Result</th><th>Status</th></tr>
  <tr><td>DB-01</td><td>Schema &amp; Ledger Integrity</td><td>Check 21 base tables, RLS enabled on all, <code>v_inventory_ledger_mismatch</code></td><td>21 tables, 100% RLS, 0 ledger mismatches, 0 negative balances</td><td>Pass</td></tr>
  <tr><td>DB-02</td><td>Declarative Constraints</td><td>Out-of-range latitude (95), duplicate GSTIN, XOR test targeting 2 lots, refrigerated shipment without temp range</td><td>Rejected with SQLSTATE <code>23514</code> / <code>23505</code> / <code>23503</code></td><td>Pass</td></tr>
  <tr><td>DB-03</td><td>Ledger &amp; Audit Immutability</td><td>Direct <code>UPDATE inventory SET quantity_on_hand</code> or <code>UPDATE inventory_movement</code></td><td>Blocked by <code>trg_guard_inventory</code> &amp; <code>trg_movement_immutable</code></td><td>Pass</td></tr>
  <tr><td>DB-04</td><td>Batch Atomicity &amp; Guards</td><td>Consume quarantined lot, wrong-factory lot, or valid input #1 + over-consumed input #2</td><td>Entire batch rolls back; valid input #1 remains unconsumed</td><td>Pass</td></tr>
  <tr><td>DB-05</td><td>FEFO &amp; Dispatch Guards</td><td>Allocate 300 units via <code>allocate_fefo()</code>; attempt double dispatch or dispatch of <code>hold</code> stock</td><td>Earliest-expiring lots chosen; double dispatch &amp; held stock rejected</td><td>Pass</td></tr>
  <tr><td>DB-06</td><td>Quality Auto-Hold &amp; Recall</td><td>Insert failing Salmonella test (<code>3 &gt; 0</code>); run <code>confirm_recall()</code> on <code>IL-2026-0144</code></td><td>Lot moved to <code>on_hold</code>/<code>recalled</code>; warehouse stock quarantined; cold-chain recall leaves warehouse stock untouched</td><td>Pass</td></tr>
  <tr><td>DB-07</td><td>RLS Across 6 Roles</td><td>Simulate JWT claims for <code>supplier</code>, <code>retailer</code>, <code>warehouse_manager</code>, <code>quality_inspector</code>, <code>super_admin</code></td><td>Each role sees strictly scoped rows; self-promotion blocked (<code>42501</code>)</td><td>Pass</td></tr>
  <tr><td>DB-08</td><td>Two-Session Concurrency Race</td><td>Two parallel <code>psql</code> sessions withdraw 2/3 of available stock simultaneously</td><td>Session A commits after <code>FOR UPDATE</code> lock; Session B blocks then fails with <code>insufficient stock</code>; compensating entry restores balance</td><td>Pass</td></tr>
</table>

<h2 id="s5_2">5.2 Front End Testing</h2>
<h3 id="s5_2_1">5.2.1 Test Cases</h3>
<table class="grid small keep-tbl">
  <tr><th>ID</th><th>Test Scope</th><th>Method / Command</th><th>Observed Result</th><th>Status</th></tr>
  <tr><td>FE-01</td><td>Type Safety &amp; Route Types</td><td><code>pnpm typecheck</code> (<code>next typegen &amp;&amp; tsc --noEmit</code>)</td><td>Route types generated; TypeScript compilation exited with 0 errors</td><td>Pass</td></tr>
  <tr><td>FE-02</td><td>Static Code Quality</td><td><code>pnpm exec eslint app components features lib services scripts proxy.ts next.config.ts</code></td><td>0 ESLint errors and 0 warnings across application source</td><td>Pass</td></tr>
  <tr><td>FE-03</td><td>Live Auth &amp; Role RLS</td><td><code>pnpm demo:verify</code> (browser publishable key across all 6 accounts + anon)</td><td>All 6 accounts signed in with expected row counts; anonymous table read blocked (<code>42501</code>) while <code>public_stats()</code> succeeded</td><td>Pass</td></tr>
  <tr><td>FE-04</td><td>Forms &amp; Client Validation</td><td>Invalid supplier code (<code>SP7</code>), invalid GSTIN, inverted QA limits (<code>0.5 &gt; 0.1</code>)</td><td>Field-level Zod errors displayed cleanly without mutating DB</td><td>Pass</td></tr>
</table>

<h2 id="s5_3">5.3 System Testing</h2>
<h3 id="s5_3_1">5.3.1 Test Cases</h3>
<table class="grid small keep-tbl">
  <tr><th>ID</th><th>End-to-End Scenario</th><th>Workflow Exercised</th><th>Verified Outcome</th><th>Status</th></tr>
  <tr><td>SYS-01</td><td>Safe Consumer Passport</td><td>Home page &rarr; Sample Safe Pack &rarr; <code>/verify/[token]</code></td><td>Displays <code>Verified safe</code>, Basmati Pulao Kit origins (district/certification), timeline, zero confidential leaks</td><td>Pass</td></tr>
  <tr><td>SYS-02</td><td>Contaminated Turmeric Trace</td><td>Turmeric lot <code>IL-2026-0144</code> (Lead 18.4 mg/kg &gt; 10) across Trace, Simulator, 3D World, Copilot, Snap-to-Recall</td><td>Traces 8 batches, 12 finished lots, 2 warehouses, 19&ndash;22 shipments, 7&ndash;10 retailers; 3D waves and bilingual notices match DB</td><td>Pass</td></tr>
  <tr><td>SYS-03</td><td>Cold-Chain Excursion</td><td>Refrigerated shipment <code>SH-2026-0528</code> (limit 2&ndash;8 &deg;C)</td><td>Alerts panel &amp; shipment chart flag 4 excursion readings peaking at <code>12.44 &deg;C</code></td><td>Pass</td></tr>
  <tr><td>SYS-04</td><td>ML Predictive Risk Radar</td><td>Open <code>/app/risk</code> executing <code>lot_risk_scores()</code> &amp; <code>risk_model_stats()</code></td><td>Trains on 318 tested lots; ranks risky Greenline Agro lots at 98.3% with 9.2&times; top-decile lift</td><td>Pass</td></tr>
</table>

<!-- ==================== CHAPTER 6: CONCLUSION ==================== -->
<div class="page-break"></div>
<h1 id="ch6" class="chap"><span>CHAPTER 6</span>CONCLUSION</h1>
<p>
  <b>FoodTrace</b> demonstrates that mission-critical food safety, supply-chain traceability, concurrency control, and
  predictive risk analytics can be unified cleanly inside a well-normalized PostgreSQL database without sacrificing
  modern user experience. By placing constraints, triggers, transactional RPCs, and Row-Level Security inside the
  database layer&mdash;while pairing them with a responsive Next.js 16 interface, 3D visualization, QR consumer passports, and
  tool-whitelisted AI&mdash;FoodTrace reduces recall impact assessment from days to milliseconds and strengthens trust from
  farm to fork.
</p>

<h2 id="s6_1">6.1 Limitations</h2>
<ul>
  <li><b>Recall Execution UI:</b> While the complete recall lifecycle functions (<code>open_recall_investigation</code>, <code>confirm_recall</code>, <code>record_recall_recovery</code>, <code>close_recall</code>) are implemented and tested in SQL, the web UI currently exposes the recall register and read-only impact simulator rather than interactive recall-confirmation/recovery forms.</li>
  <li><b>Client-Side List Pagination:</b> High-volume list views such as Quality Tests and Shipments currently render full datasets on load; server-side pagination will be needed as record counts scale beyond demo volumes.</li>
  <li><b>External AI Quota Dependency:</b> Gemini Copilot and Vision extraction depend on external API availability and quota, though deterministic keyword and manual entry fallbacks keep all workflows operational offline.</li>
</ul>

<h2 id="s6_2">6.2 Future Enhancements</h2>
<ul>
  <li><b>Complete Recall Action Console:</b> Wire dedicated Server Actions and <code>/app/recalls/[id]</code> pages to confirm recalls, log retailer unit returns, and close investigations from the UI.</li>
  <li><b>Live IoT Cold-Chain Ingestion:</b> Add authenticated webhook/MQTT ingestion endpoints for real-time GPS and truck temperature telemetry with instant Supabase Realtime push notifications.</li>
  <li><b>Server-Side Pagination &amp; Automated E2E Tests:</b> Introduce cursor-based pagination on operational tables and Playwright end-to-end tests across all six user roles.</li>
  <li><b>GS1 / FSSAI Standards Integration:</b> Support GS1-128 / Digital Link QR encoding and automated regulatory PDF recall dossier exports to Supabase Storage.</li>
</ul>

<!-- ==================== REFERENCES ==================== -->
<div class="page-break"></div>
<h1 id="refs" class="chap">REFERENCES</h1>
<ol>
  <li>PostgreSQL Global Development Group, <i>PostgreSQL 17 Documentation &ndash; Row Security Policies, PL/pgSQL Triggers, and Concurrency Control</i>, 2026.</li>
  <li>Supabase Inc., <i>Supabase Cloud Documentation &ndash; Auth, PostgREST Data API, Storage, and Server-Side Rendering (<code>@supabase/ssr</code>)</i>, 2026.</li>
  <li>Vercel Inc., <i>Next.js 16 Documentation &ndash; App Router, Server Actions, Cache Components, and Proxy</i>, 2026.</li>
  <li>Food Safety and Standards Authority of India (FSSAI), <i>Food Safety and Standards (Food Recall Procedure) Regulations</i>, Government of India.</li>
  <li>Ramez Elmasri and Shamkant B. Navathe, <i>Fundamentals of Database Systems</i>, 7th Edition, Pearson Education (ER modeling, Normalization, ACID transactions).</li>
  <li>Poimandres / Three.js Authors, <i>React Three Fiber &amp; Three.js Documentation</i>; xyflow GmbH, <i>React Flow Documentation</i>, 2026.</li>
  <li>Google DeepMind / Google AI, <i>Gemini REST API &ndash; Function Calling and Multimodal Vision</i>, 2026.</li>
</ol>

<!-- ==================== APPENDIX A: CODE SNIPPETS ==================== -->
<div class="page-break"></div>
<h1 id="appa" class="chap">APPENDIX A &ndash; CODE SNIPPETS</h1>

<h3>A.1 Atomic Inventory Ledger Trigger (<code>20261119000200_helpers_and_triggers.sql</code>)</h3>
<pre>{snip_movement}</pre>

<h3>A.2 Multi-Input Production Batch Transaction with Deterministic Lock Order (<code>20261119000300_business_functions.sql</code>)</h3>
<pre>{snip_batch}</pre>

<h3>A.3 First-Expired-First-Out (FEFO) Window Allocation (<code>20261119000300_business_functions.sql</code>)</h3>
<pre>{snip_fefo}</pre>

<h3>A.4 In-SQL Naive Bayes Predictive Risk Classifier (<code>20261125000740_predictive_risk.sql</code>)</h3>
<pre>{snip_risk}</pre>

<h3>A.5 Row-Level Security Policies (<code>20261119000500_row_level_security.sql</code>)</h3>
<pre>{snip_rls}</pre>

<h3>A.6 Next.js Per-Request Memoised Data Access Layer (<code>lib/auth.ts</code>)</h3>
<pre>{snip_auth}</pre>

<!-- ==================== APPENDIX B: SCREENSHOTS ==================== -->
<div class="page-break"></div>
<h1 id="appb" class="chap">APPENDIX B &ndash; SCREENSHOTS</h1>
<p>
  All application screenshots below are rendered in high-contrast monochrome for clarity in black-and-white printouts.
</p>

<figure>
  <img class="ui-bw" src="fsv/fig1-new-supplier.jpg" alt="New Supplier Form">
  <figcaption><b>Figure B.1:</b> Master Data Entry Form &ndash; Creating a new supplier with GSTIN and email format validation (<code>master-form.tsx</code>).</figcaption>
</figure>

<figure>
  <img class="ui-bw" src="fsv/fig2-quality-test.jpg" alt="Record Quality Inspection Form">
  <figcaption><b>Figure B.2:</b> Quality Inspection Form &ndash; Recording laboratory measurements and specification limits (<code>test-forms.tsx</code>).</figcaption>
</figure>

<figure class="page-break">
  <img class="ui-bw" src="fsv/fig3-validation-supplier.jpg" alt="Validation Error on Supplier Form">
  <figcaption><b>Figure B.3:</b> Three-Layer Validation &ndash; Invalid supplier code and GSTIN rejected consistently by client Zod, Server Action, and SQL <code>CHECK</code> constraints.</figcaption>
</figure>

<figure>
  <img class="ui-bw" src="fsv/fig4-validation-limits.jpg" alt="Validation Error on Quality Limits">
  <figcaption><b>Figure B.4:</b> Quality Limit Validation &ndash; Refusing an inverted specification range (lower limit &gt; upper limit) matching <code>quality_test_limits_order</code>.</figcaption>
</figure>

<figure class="page-break">
  <img class="doc-bw" src="../../public/samples/lab-report-turmeric.png" alt="Sample Lab Report for Snap-to-Recall">
  <figcaption><b>Figure B.5:</b> Sample Laboratory Certificate of Analysis used by Snap-to-Recall Vision AI (<code>IL-2026-0144</code>, Lead 14.6 mg/kg).</figcaption>
</figure>

</body>
</html>
'''


def render_pdf(html_str: str) -> None:
    with open(OUT_HTML, "w", encoding="utf-8") as f:
        f.write(html_str)
    subprocess.run(
        [
            CHROME,
            "--headless",
            "--disable-gpu",
            "--no-pdf-header-footer",
            f"--print-to-pdf={OUT_PDF}",
            OUT_HTML,
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def find_toc_pages() -> dict[str, int]:
    txt = subprocess.check_output(["pdftotext", OUT_PDF, "-"], text=True)
    pages = txt.split("\f")
    targets = {
        "ch1": "CHAPTER 1",
        "s1_1": "1.1 Terminology",
        "s1_2": "1.2 Purpose",
        "s1_3": "1.3 Motivation",
        "s1_4": "1.4 Problem Statement",
        "s1_5": "1.5 Objective",
        "s1_6": "1.6 Scope and Relevance",
        "ch2": "CHAPTER 2",
        "s2_1": "2.1 Specific Requirements",
        "s2_1_1": "2.1.1 Functional Requirements",
        "s2_1_2": "2.1.2 Non-Functional Requirements",
        "s2_2_2": "2.2.2 Hardware Requirements",
        "s2_2_3": "2.2.3 Software Requirements",
        "ch3": "CHAPTER 3",
        "s3_1": "3.1 E-R Diagram",
        "s3_1_1": "3.1.1 Schema Representation",
        "s3_2": "3.2 Normalization",
        "s3_2_1": "3.2.1 Schema after Normalization",
        "s3_3": "3.3 Front End Design",
        "ch4": "CHAPTER 4",
        "s4_1": "4.1 Database Implementation",
        "s4_1_1": "4.1.1 Table Creation",
        "s4_1_2": "4.1.2 Table Population",
        "s4_1_3": "4.1.3 Query Execution and Output",
        "s4_1_4": "4.1.4 Security Features",
        "s4_2": "4.2 Front End Implementation",
        "s4_2_1": "4.2.1 Form Creation",
        "s4_2_2": "4.2.2 Connectivity to the Database",
        "s4_2_3": "4.2.3 Report Generation",
        "s4_2_4": "4.2.4 Security Features",
        "ch5": "CHAPTER 5",
        "s5_1": "5.1 Database Testing",
        "s5_1_1": "5.1.1 Test Cases",
        "s5_2": "5.2 Front End Testing",
        "s5_2_1": "5.2.1 Test Cases",
        "s5_3": "5.3 System Testing",
        "s5_3_1": "5.3.1 Test Cases",
        "ch6": "CHAPTER 6",
        "s6_1": "6.1 Limitations",
        "s6_2": "6.2 Future Enhancements",
        "refs": "REFERENCES",
        "appa": "APPENDIX A",
        "appb": "APPENDIX B",
    }
    found: dict[str, int] = {}
    start_idx = 4
    for idx, page_txt in enumerate(pages):
        if "CHAPTER 1\nINTRODUCTION" in page_txt or "CHAPTER 1\r\nINTRODUCTION" in page_txt:
            start_idx = idx
            break
    for key, needle in targets.items():
        for idx in range(start_idx, len(pages)):
            if needle in pages[idx]:
                found[key] = idx + 1
                break
    return found


def main() -> None:
    render_pdf(build_html(None))
    toc_pages = find_toc_pages()
    render_pdf(build_html(toc_pages))
    subprocess.run(["xattr", "-d", "com.apple.quarantine", OUT_PDF], stderr=subprocess.DEVNULL)
    info = subprocess.check_output(["pdfinfo", OUT_PDF], text=True)
    print(info)
    print("TOC pages resolved:", len(toc_pages), "entries")
    print("Wrote:", OUT_PDF)


if __name__ == "__main__":
    main()
