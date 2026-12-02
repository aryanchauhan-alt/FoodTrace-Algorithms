#!/usr/bin/env python3
"""Builds srs.html (RVCE CD252IA SRS + ER/Schema template) with the key table generated from the live catalog dump."""
import json, os
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
cat = json.load(open(os.path.join(HERE, "..", "..", "diagrams", "source", "schema.json")))
cols = defaultdict(list)
for c in sorted(cat, key=lambda c: (c["table"], c["pos"])):
    cols[c["table"]].append(c)
ORDER = ["farm", "supplier", "ingredient", "factory", "ingredient_lot", "product", "production_batch", "batch_input",
         "finished_lot", "quality_test", "warehouse", "inventory", "retailer", "shipment", "shipment_item",
         "temperature_reading", "inventory_movement", "recall", "recall_lot", "profile", "audit_log"]
assert sorted(ORDER) == sorted(cols)

rows = []
for t in ORDER:
    pk = ", ".join(f"<u>{c['column']}</u>" for c in cols[t] if c["pk"])
    fks = "; ".join(f"{c['column']} → {('AUTH.' if c['fk'].get('schema') == 'auth' else '') + c['fk']['table'].upper()}"
                    for c in cols[t] if c["fk"])
    rows.append(f"<tr><td><b>{t.upper()}</b></td><td>{len(cols[t])}</td><td>{pk}</td><td>{fks or '—'}</td></tr>")
n_fk = sum(1 for c in cat if c["fk"])
n_attr = len(cat)

TEAM2 = '''<table class="team">
  <tr><td class="k">TITLE</td><td class="title" colspan="2">FoodTrace – Intelligent Food Traceability &amp; Safety Management System</td></tr>
  <tr><td class="k" rowspan="2">TEAM</td><td>1RV24IS017</td><td>Aryan Chauhan</td></tr>
  <tr><td>1RV24IS004</td><td>Aastha Singh</td></tr>
</table>'''
TEAM3 = '''<table class="team">
  <tr><td class="k">TITLE</td><td class="title" colspan="2">FoodTrace – Intelligent Food Traceability &amp; Safety Management System</td></tr>
  <tr><td class="k" rowspan="2">TEAM</td><td>1RV24IS017</td><td>Aryan Chauhan</td></tr>
  <tr><td>1RV24IS004</td><td>Aastha Singh</td></tr>
</table>'''
HDR = '''<div class="hdr">RV College of Engineering<sup>®</sup>, Bengaluru – 59<br>
Department of Information Science and Engineering<br>
<span class="course">DATABASE MANAGEMENT SYSTEMS (CD252IA)</span></div>'''

html = f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>FoodTrace – SRS, ER Diagram and Schema</title>
<link rel="stylesheet" href="shared.css">
<style>
  @page full {{ size: Letter; margin: 0.3in; }}
  .landscape {{ page: landscape; break-before: page; }}
  .landscape img {{ display: block; width: 10.2in; height: auto; margin: 0 auto; }}
  .schema-page {{ page: full; break-before: page; }}
  .schema-page img {{ display: block; height: 10.05in; width: auto; margin: 0 auto; }}
  body {{ font-size: 11pt; }}
  ul.small li {{ margin-bottom: 1pt; }}
  h2 {{ margin-top: 8pt; }}
  h3 {{ font-size: 11.5pt; margin: 6pt 0 2pt; }}
  table.grid td:first-child {{ white-space: nowrap; }}
</style></head>
<body>
{HDR}
<div class="doc-title">Software Requirement Specification</div>
{TEAM2}

<h2><span class="n">1.</span>Hardware Requirement Specification</h2>
<table class="grid">
  <tr><th>Component</th><th>Minimum</th><th>Recommended / notes</th></tr>
  <tr><td>Developer workstation</td><td>64-bit dual-core CPU, 8 GB RAM, 10 GB free disk</td><td>Quad-core CPU, 16 GB RAM, SSD (Next.js + Turbopack builds)</td></tr>
  <tr><td>Client device</td><td>Any device with a modern browser, 4 GB RAM, 1280×720 display</td><td>Responsive down to 375 px phone width; WebGL-capable GPU for the 3D view (2D fallback otherwise); camera for QR scanning</td></tr>
  <tr><td>Database server</td><td colspan="2">Supabase Cloud managed instance running PostgreSQL 17.12 (Asia-Pacific region); compute, storage and backups provisioned by the Supabase plan — no local database server is required</td></tr>
  <tr><td>Network</td><td>Broadband, 5 Mbps</td><td>HTTPS connectivity to *.supabase.co (API) and the Supabase connection pooler (port 5432)</td></tr>
</table>

<h2><span class="n">2.</span>Software Requirement Specification</h2>
<table class="grid">
  <tr><th>Layer</th><th>Software (version)</th></tr>
  <tr><td>Operating system</td><td>Windows 10/11, macOS 13+ or Linux; users need only a current Chrome, Edge, Firefox or Safari</td></tr>
  <tr><td>Database</td><td>PostgreSQL 17.12 on Supabase Cloud; PL/pgSQL functions, triggers, views and Row Level Security</td></tr>
  <tr><td>Backend services</td><td>Supabase Auth, Supabase Storage, Supabase Data API (PostgREST); Supabase CLI 3.2.0 for migrations</td></tr>
  <tr><td>Runtime &amp; tooling</td><td>Node.js 22.15, pnpm 10.17, TypeScript 5.9 (strict), ESLint 9, psql 17 client, Git</td></tr>
  <tr><td>Web framework</td><td>Next.js 16.4.6 (App Router, Turbopack, server actions), React 19.3.0</td></tr>
  <tr><td>UI &amp; visualisation</td><td>Tailwind CSS 4.3.3, shadcn/ui (Base UI), Motion 14 (Framer Motion), Lucide icons, Recharts 3.11, TanStack Table 9.3</td></tr>
  <tr><td>Data &amp; validation</td><td>supabase-js 2.119, @supabase/ssr 0.12, Zod 4.6, React Hook Form 7.92, date-fns</td></tr>
  <tr><td>Planned modules</td><td>Three.js / React Three Fiber (3D farm-to-fork), Google Gemini API (AI assistant), QR-code and PDF generation, Playwright and Vitest (testing)</td></tr>
</table>

<h2><span class="n">3.</span>Functional Requirements</h2>
<ul class="small">
  <li><b>FR1 Authentication &amp; access control:</b> register, sign in, sign out, forgot/reset password; six roles (super admin, supplier, manufacturer, warehouse manager, retailer, quality inspector), each linked to its organisation; authorisation enforced by Row Level Security.</li>
  <li><b>FR2 Master data:</b> super admins create, view, update and delete farms, suppliers, ingredients, products, factories, warehouses and retailers; records with traceability history cannot be deleted.</li>
  <li><b>FR3 Ingredient lots:</b> suppliers order lots (farm, supplier, ingredient, receiving factory, quantities, dates); factories record goods-in with accept/reject; remaining quantity is derived from consumption.</li>
  <li><b>FR4 Production:</b> create a batch that consumes one or more ingredient lots in a single transaction, rejecting quarantined, expired, other-factory or over-consumed lots; pack finished lots (unique QR token) into a warehouse; reconcile produced, shipped, stocked and written-off units.</li>
  <li><b>FR5 Quality assurance:</b> record inspections with measured values and limits; derive pass/fail automatically; put a failed lot on hold; release only after a newer passing re-test; show quality trends.</li>
  <li><b>FR6 Inventory &amp; warehouses:</b> stock per lot and warehouse kept by an append-only movement ledger; adjustments, damage write-offs, transfers and quarantine; FEFO allocation; expiry and low-stock alerts; prevent negative stock and dispatch of quarantined, held, recalled or expired lots.</li>
  <li><b>FR7 Shipments &amp; cold chain:</b> plan shipments with FEFO lot allocation, dispatch (atomic stock deduction), record delivery, delay or cancellation; store refrigerated-shipment temperature readings and flag excursions.</li>
  <li><b>FR8 Traceability:</b> forward trace (ingredient lot → batches → finished lots → warehouses → shipments → retailers) and backward trace (finished lot → batch → ingredient lots → suppliers → farms → tests).</li>
  <li><b>FR9 Recall management:</b> open an investigation from a failed test, ingredient lot, finished lot or shipment; preview impact; confirm the recall (snapshot lots, quarantine stock); record recovery; close; run and reset simulations.</li>
  <li><b>FR10 Dashboards, analytics &amp; reports:</b> live KPIs, production/quality/delivery trends, warehouse utilisation, explainable supplier reliability scores, CSV and PDF reports.</li>
  <li><b>FR11 Public QR verification:</b> scanning a lot's QR code shows product, origin districts, dates, quality status and recall status without confidential data.</li>
  <li><b>FR12 Audit trail:</b> triggers record every insert, update and delete with the acting user; readable by super admins only.</li>
  <li><b>FR13 AI investigation assistant (optional):</b> answers questions through predefined database functions only, showing the supporting records.</li>
</ul>

<h2><span class="n">4.</span>Non-Functional Requirements</h2>
<ul class="small">
  <li><b>Security &amp; privacy:</b> RLS on all 21 tables; anonymous users can call only three restricted public functions, and public QR verification discloses only district-level origin and status; the service-role key never reaches the browser; all input is validated with Zod on the server.</li>
  <li><b>Data integrity:</b> PRIMARY KEY, FOREIGN KEY (RESTRICT/CASCADE as appropriate), UNIQUE, NOT NULL and CHECK constraints; 3NF schema; multi-row operations are single ACID transactions that roll back completely on error.</li>
  <li><b>Concurrency:</b> row-level locks (SELECT … FOR UPDATE, taken in a fixed order) serialise competing stock and ingredient updates; verified with a two-session race test.</li>
  <li><b>Performance:</b> indexes on all foreign keys and frequent filters; traceability queries execute in under 1 ms on the demonstration data (EXPLAIN ANALYZE); pages stream data behind loading skeletons.</li>
  <li><b>Usability &amp; accessibility:</b> responsive layout from 375 px, keyboard-operable controls, WCAG AA text contrast, colour-blind-safe charts, reduced-motion support.</li>
  <li><b>Availability &amp; maintainability:</b> managed Supabase Cloud database with automatic backups; schema changes only through versioned migrations; types generated from the schema; automated database test suite (88 assertions).</li>
</ul>

<div class="page-break"></div>
{HDR}
{TEAM3}
<div class="doc-title">Entity Relationship Diagram and Schema</div>
<p>The ER diagram (Figure 1, next page) is drawn in Chen notation and the relational schema (Figure 2) in the
referential-integrity style. Both were generated from the implemented Supabase PostgreSQL catalog, so they match the
database exactly: {len(ORDER)} relations, {n_attr} attributes and {n_fk} foreign keys.</p>
<h3>ER model summary</h3>
<ul class="small">
  <li><b>Strong entities (14):</b> FARM, SUPPLIER, INGREDIENT, INGREDIENT_LOT, FACTORY, PRODUCT, PRODUCTION_BATCH, FINISHED_LOT, QUALITY_TEST, WAREHOUSE, INVENTORY, SHIPMENT, RETAILER, RECALL.</li>
  <li><b>Weak entity:</b> TEMPERATURE_READING, identified by its owner SHIPMENT (identifying relationship MONITORS) and partial key recorded_at.</li>
  <li><b>M:N relationships with attributes:</b> CONSUMES (BATCH_INPUT.quantity_used), CARRIES (SHIPMENT_ITEM.quantity_units), AFFECTS (RECALL_LOT.units_at_recall, units_recovered, action_status).</li>
  <li><b>Exclusive (XOR) participation:</b> a quality test inspects exactly one ingredient lot or finished lot; a recall originates from exactly one ingredient lot, finished lot or shipment (enforced by CHECK num_nonnulls(…) = 1).</li>
  <li><b>Derived attributes:</b> supplier score, remaining ingredient quantity and batch yield are computed by SQL, not stored.</li>
</ul>
<h3>Relations, primary keys and foreign keys</h3>
<table class="grid small">
  <tr><th>Relation</th><th>Attrs</th><th>Primary key</th><th>Foreign keys</th></tr>
  {''.join(rows)}
</table>
<p class="small">AUTH.USERS is the account table managed by Supabase Auth; PROFILE extends it one-to-one with role and organisation.</p>

<section class="landscape">
  <img src="../../diagrams/foodtrace-er-diagram.svg" alt="FoodTrace ER diagram in Chen notation">
  <div class="fig">Figure 1: FoodTrace conceptual ER diagram (Chen notation)</div>
</section>

<section class="schema-page">
  <img src="../../diagrams/foodtrace-relational-schema.svg" alt="FoodTrace relational schema with referential integrity constraints">
  <div class="fig">Figure 2: FoodTrace relational schema with referential integrity constraints</div>
</section>
</body></html>'''
open(os.path.join(HERE, "srs.html"), "w").write(html)
print(f"wrote srs.html: {len(ORDER)} relations, {n_attr} attributes, {n_fk} FKs")
