# FoodTrace — Phase 1: Architecture & Database Design

> *Every ingredient has a story. Every product has a history.*

This document is the Phase 1 deliverable. It fixes the architecture, the conceptual data model, keys,
constraints, the database programme (functions, triggers, views), the route map and the roadmap.
The final ER diagram, relational schema diagram and data dictionary are generated **later** (Phase 8)
by introspecting the implemented database — this document is the design they must agree with.

---

## 1. Environment findings (inspected 2026-11-19)

| Item | Finding | Consequence |
|---|---|---|
| Workspace | Empty directory, not a git repo | Greenfield; nothing to preserve |
| Node / pnpm | Node 22.15, npm, pnpm available | Next.js 15 + pnpm |
| Database hosting | **Supabase Cloud** (owner's decision, 2026-11-19) | No Docker, no `supabase start`, no local PostgreSQL. The app, Auth, Storage and all data live in the hosted project |
| Supabase CLI | Used via `npx supabase` purely as a migration tool | `supabase link` + `supabase db push` apply `supabase/migrations` to the cloud project |
| psql client | Present (PostgreSQL 17 client tools) | Used only as a client against the hosted database for seeding, tests and schema introspection |
| Supabase credentials | Not yet provided | `.env.example` documents what is needed; nothing is fabricated |

---

## 2. Architecture

```
 Browser (Next.js App Router, React, Tailwind, shadcn/ui, Framer Motion, R3F)
   │  anon key + user JWT (cookie session via @supabase/ssr)
   ▼
 Next.js server (Route Handlers / Server Actions / Server Components)
   │  - Zod validation of every mutation
   │  - calls Postgres RPC functions as the *signed-in user* (RLS applies)
   │  - Gemini assistant: server-only, whitelisted query tools, never raw SQL
   ▼
 Supabase Cloud project (https://<ref>.supabase.co) — the only database
   ├─ Auth (email/password, reset flow)          → auth.users ─1:1─ public.profile
   ├─ PostgreSQL 17
   │    ├─ 21 tables (15 core entities incl. BATCH_INPUT, + 2 associative + 1 weak + 3 supporting)
   │    ├─ RLS on every table (the real security boundary)
   │    ├─ PL/pgSQL transactional functions (batch, dispatch, transfer, recall …)
   │    ├─ triggers (audit, inventory ledger, guards, status propagation)
   │    └─ views (active recalls, expiring stock, supplier performance …)
   ├─ Storage (bucket `product-media`, `reports`) with policies
   └─ Realtime (recall + inventory channels for live dashboard alerts)
```

Design rules

1. **The database owns integrity.** Every multi-row business operation is a single PL/pgSQL function
   (one implicit transaction): either everything commits or everything rolls back.
1a. **Next.js → Supabase Cloud → hosted PostgreSQL.** Running `next dev` locally talks to the hosted
   project; there is no local database in any workflow.
2. **The app never uses the service-role key in request paths.** It is only used by the demo-user
   provisioning script. All user traffic runs with the user's JWT, so RLS is always enforced.
3. **Public QR verification** goes through one `SECURITY DEFINER` function that returns a fixed,
   non-confidential JSON shape — the public never touches tables.
4. **No derived values stored**, with one documented exception (inventory balance, §6.3).

### 2.1 Source layout

```
app/                 Next.js routes (public site, (auth), (app) dashboard, api/)
components/          shared UI (ui/ = shadcn primitives, motion/, charts/, three/)
features/<module>/   feature-scoped components + server actions (trace, recall, quality …)
lib/                 supabase clients, zod schemas, formatting, rbac helpers
services/            typed data-access functions (the only place that queries Supabase)
hooks/  types/       client hooks, generated DB types
supabase/migrations/ ordered SQL migrations (schema → functions → triggers → views → RLS)
supabase/seed/       demo data loader (app.seed_demo_data(), run by scripts/db-seed.sh)
database/            SQL query collection, EXPLAIN ANALYZE evidence, DB tests
docs/  diagrams/     coursework documentation, ERD/relational exports
tests/               vitest unit, playwright e2e
```

---

## 3. Finalised entity list

### 3.1 Core business entities (15) — these form the one-page conceptual ERD

| # | Entity | Meaning |
|---|---|---|
| 1 | FARM | Origin of raw agricultural produce |
| 2 | SUPPLIER | Company that sells/delivers ingredient lots |
| 3 | INGREDIENT | Catalogue item (e.g. *Basmati rice*) |
| 4 | INGREDIENT_LOT | A physical, traceable delivery of one ingredient from one farm via one supplier to one factory |
| 5 | FACTORY | Manufacturing facility |
| 6 | PRODUCTION_BATCH | One production run of one product at one factory |
| 7 | BATCH_INPUT | Associative entity: ingredient lot consumed by a batch, with quantity |
| 8 | PRODUCT | Finished-goods catalogue item (SKU) |
| 9 | FINISHED_LOT | Packaged, labelled lot produced by a batch (has QR token) |
| 10 | QUALITY_TEST | Inspection on an ingredient lot **or** a finished lot |
| 11 | WAREHOUSE | Storage location |
| 12 | INVENTORY | Stock balance of one finished lot in one warehouse |
| 13 | SHIPMENT | Dispatch from a warehouse to a retailer |
| 14 | RETAILER | Downstream receiver |
| 15 | RECALL | Contamination incident / investigation / recall (one lifecycle) |

### 3.2 Justified additional tables

| Table | Kind | Why it is necessary |
|---|---|---|
| SHIPMENT_ITEM | associative (M:N SHIPMENT–FINISHED_LOT) | A shipment carries many lots; a lot ships in many shipments; quantity belongs to the pair |
| RECALL_LOT | associative (M:N RECALL–FINISHED_LOT) | A recall affects many lots; a lot can be in several recalls; per-lot snapshot and recovery progress |
| TEMPERATURE_READING | **weak entity** of SHIPMENT | Cold-chain scenario. Identified only by (shipment, recorded_at) — a genuine weak entity |
| INVENTORY_MOVEMENT | supporting (ledger) | Stock movement history, adjustments, damage write-offs, FEFO evidence |
| PROFILE | supporting (auth) | Role + organisation link for each `auth.users` row; drives RLS |
| AUDIT_LOG | supporting (system) | Trigger-written change history |

The conceptual ERD shows the 15 core entities + the weak entity TEMPERATURE_READING. BATCH_INPUT,
SHIPMENT_ITEM and RECALL_LOT appear in Chen notation as **relationship diamonds with attributes**
(CONSUMES, CARRIES, AFFECTS), which is the correct conceptual representation of an M:N relationship
that has its own attributes. The three supporting tables are implementation tables and appear only in
the relational schema. This keeps the ERD at 16 rectangles — comfortably one landscape A4 page.

Deliberately **not** created: separate INCIDENT table (an incident is a RECALL in status
`investigating`), ORGANIZATION table (a profile links directly to its supplier/factory/warehouse/retailer),
CATEGORY/UNIT/CITY lookup tables (constrained enums/text suffice), CERTIFICATION table (no M:N need).

---

## 4. Attributes (entity by entity)

Conventions: `id uuid PK default gen_random_uuid()`; every entity also has a human-readable
**natural candidate key** `*_code` (UNIQUE, NOT NULL) used in the UI and QR codes;
`created_at timestamptz default now()`; quantities/money are `numeric`.

**FARM** — id, farm_code◆, name, owner_name, village, district, state, latitude, longitude,
area_hectares (>0), certification (`organic|gap|conventional`), created_at.

**SUPPLIER** — id, supplier_code◆, name, gstin◆ (15-char pattern), contact_person, email, phone,
city, status (`active|suspended`), onboarded_on, created_at.

**INGREDIENT** — id, ingredient_code◆, name◆, category (`grain|pulse|spice|dairy|oil|produce|sweetener|additive`),
unit (`kg|l`), is_allergen, allergen_note, storage_condition (`ambient|chilled|frozen`).

**INGREDIENT_LOT** — id, lot_code◆, ingredient_id→INGREDIENT, supplier_id→SUPPLIER, farm_id→FARM,
factory_id→FACTORY (receiving site), harvest_date, promised_date, received_date,
quantity_ordered (>0), quantity_received (≥0), unit_cost (≥0), expiry_date, status
(`pending|accepted|quarantined|rejected`), created_at.
CHECKs: harvest ≤ received; expiry > received.
Remaining quantity is **derived** = quantity_received − Σ BATCH_INPUT.quantity_used (not stored).

**FACTORY** — id, factory_code◆, name, city, fssai_license◆, daily_capacity_units (>0), is_active.

**PRODUCT** — id, sku◆, name, category (`snacks|beverages|dairy|ready_meals|staples|condiments|bakery`),
net_quantity, net_unit (`g|ml`), shelf_life_days (>0), storage_condition, min_stock_units (≥0),
description, image_path, is_active.

**PRODUCTION_BATCH** — id, batch_code◆, product_id→PRODUCT, factory_id→FACTORY, line_no,
planned_units (>0), started_at, completed_at (≥ started_at), status
(`planned|in_progress|completed|on_hold|rejected`), supervisor_name, created_by→PROFILE, created_at.

**BATCH_INPUT** — PK(batch_id→PRODUCTION_BATCH, ingredient_lot_id→INGREDIENT_LOT), quantity_used (>0), added_at.

**FINISHED_LOT** — id, lot_code◆, batch_id→PRODUCTION_BATCH, quantity_units (>0), packaged_on,
expiry_date (> packaged_on), status (`released|on_hold|quarantined|recalled`), qr_token◆ uuid, created_at.
Product is reached through the batch (storing product_id here would be a transitive dependency).

**QUALITY_TEST** — id, test_code◆, ingredient_lot_id→INGREDIENT_LOT **xor** finished_lot_id→FINISHED_LOT
(CHECK exactly one), test_type (`microbial|chemical|allergen|physical|sensory|moisture|temperature`),
parameter, measured_value, unit, lower_limit, upper_limit, result (`pending|pass|fail`), lab_name,
inspector_name, tested_at, notes, recorded_by→PROFILE.

**WAREHOUSE** — id, warehouse_code◆, name, city, storage_type (`ambient|chilled|frozen`),
capacity_units (>0), min_temp_c, max_temp_c (CHECK min<max), is_active.

**INVENTORY** — id, warehouse_id→WAREHOUSE, finished_lot_id→FINISHED_LOT, UNIQUE(warehouse_id, finished_lot_id),
quantity_on_hand (≥0), status (`available|quarantined|hold`), updated_at.

**INVENTORY_MOVEMENT** — id (bigint identity), inventory_id→INVENTORY, movement_type
(`receipt|dispatch|transfer_in|transfer_out|adjustment|damage|recall_return`), quantity_delta (≠0),
shipment_id→SHIPMENT (nullable), reason, moved_at, moved_by→PROFILE.

**RETAILER** — id, retailer_code◆, name, retailer_type (`supermarket|kirana|ecommerce|horeca`),
city, address, contact_email, phone.

**SHIPMENT** — id, shipment_code◆, origin_warehouse_id→WAREHOUSE, retailer_id→RETAILER, carrier,
vehicle_no, is_refrigerated, min_temp_c, max_temp_c, status
(`planned|in_transit|delivered|delayed|cancelled`), planned_dispatch_at, dispatched_at,
expected_arrival_at, delivered_at, created_at. CHECKs on chronology and temperature range.

**SHIPMENT_ITEM** — PK(shipment_id, finished_lot_id), quantity_units (>0).

**TEMPERATURE_READING** (weak) — PK(shipment_id→SHIPMENT ON DELETE CASCADE, recorded_at), temperature_c, latitude, longitude.

**RETAILER** receives SHIPMENTs (1:N).

**RECALL** — id, recall_code◆, title, hazard_type (`microbial|chemical|allergen|physical|temperature_abuse|foreign_matter|labelling`),
severity (`low|medium|high|critical`), description, source_ingredient_lot_id / source_finished_lot_id /
source_shipment_id (CHECK exactly one), quality_test_id→QUALITY_TEST (triggering inspection, optional),
status (`investigating|active|completed|cancelled`), is_simulation, opened_by→PROFILE, opened_at,
activated_at, closed_at.

**RECALL_LOT** — PK(recall_id, finished_lot_id), units_at_recall (snapshot, ≥0), units_recovered
(0 ≤ x ≤ units_at_recall), action_status (`pending|quarantined|recovered`), added_at.
`units_at_recall` is a historical snapshot (not derivable later because stock keeps moving).

**PROFILE** — id (=auth.users.id), full_name, role (`super_admin|supplier|manufacturer|warehouse_manager|retailer|quality_inspector`),
supplier_id / factory_id / warehouse_id / retailer_id (nullable, CHECK role-consistent), created_at.

**AUDIT_LOG** — id bigint identity, table_name, record_id, action, old_data jsonb, new_data jsonb, actor_id, at.

◆ = UNIQUE candidate key.

---

## 5. Relationships & cardinalities

| Relationship | Entities | Card. | Participation |
|---|---|---|---|
| GROWS | FARM 1 — N INGREDIENT_LOT | 1:N | lot total, farm partial |
| SUPPLIES | SUPPLIER 1 — N INGREDIENT_LOT | 1:N | lot total |
| INSTANCE_OF | INGREDIENT 1 — N INGREDIENT_LOT | 1:N | lot total |
| RECEIVES | FACTORY 1 — N INGREDIENT_LOT | 1:N | lot total |
| CONSUMES (BATCH_INPUT) | PRODUCTION_BATCH M — N INGREDIENT_LOT, attr *quantity_used* | M:N | batch total (a batch must have ≥1 input, enforced by the create function) |
| MANUFACTURES | FACTORY 1 — N PRODUCTION_BATCH | 1:N | batch total |
| PRODUCES (of product) | PRODUCT 1 — N PRODUCTION_BATCH | 1:N | batch total |
| YIELDS | PRODUCTION_BATCH 1 — N FINISHED_LOT | 1:N | lot total |
| INSPECTS | QUALITY_TEST N — 1 INGREDIENT_LOT / FINISHED_LOT (exclusive arc) | N:1 | test total (to exactly one) |
| STOCKS (INVENTORY) | WAREHOUSE 1 — N INVENTORY N — 1 FINISHED_LOT | 1:N + N:1 | inventory total |
| SHIPS_FROM | WAREHOUSE 1 — N SHIPMENT | 1:N | shipment total |
| DELIVERED_TO | RETAILER 1 — N SHIPMENT | 1:N | shipment total |
| CARRIES (SHIPMENT_ITEM) | SHIPMENT M — N FINISHED_LOT, attr *quantity_units* | M:N | |
| MONITORS | SHIPMENT 1 — N TEMPERATURE_READING (identifying) | 1:N | reading total |
| AFFECTS (RECALL_LOT) | RECALL M — N FINISHED_LOT, attrs *units_at_recall, units_recovered, action_status* | M:N | |
| ORIGINATES | RECALL N — 1 INGREDIENT_LOT / FINISHED_LOT / SHIPMENT (exclusive arc) | N:1 | recall total |
| TRIGGERED_BY | RECALL N — 0..1 QUALITY_TEST | N:1 | partial |

---

## 6. Keys, normalisation and design decisions

### 6.1 Keys
* Surrogate PK `uuid` on every independent entity (stable, non-guessable — important for public QR).
* Natural candidate keys `*_code`, `gstin`, `fssai_license`, `sku`, `qr_token` are `UNIQUE NOT NULL`.
* Associative tables use **composite PKs** of their two FKs (no surrogate needed).
* Weak entity TEMPERATURE_READING: PK (shipment_id, recorded_at) — partial key `recorded_at`.

### 6.2 Normalisation summary (full proof in Phase 8 report)
* **1NF** — all attributes atomic; no lists (recall→lots is RECALL_LOT, not a CSV column).
* **2NF** — only the associative/weak tables have composite keys; each of their non-key attributes
  (quantity_used, quantity_units, units_at_recall …) depends on the *whole* pair.
* **3NF** — no non-key → non-key dependencies: e.g. FINISHED_LOT does not store product_id
  (batch_id → product_id would be transitive); SHIPMENT does not store retailer city; INGREDIENT_LOT
  does not store ingredient unit (ingredient_id → unit) and does not store remaining quantity (derived).

### 6.3 Documented controlled redundancy
`INVENTORY.quantity_on_hand` equals the sum of its `INVENTORY_MOVEMENT` deltas. It is kept because it
is the **row that is locked** (`SELECT … FOR UPDATE`) for concurrent dispatch and lets a CHECK
constraint prevent negative stock. It is never written directly by the application: a trigger applies
each movement, so the ledger and the balance cannot diverge. A reconciliation query proves equality.

### 6.4 Referential actions
* Master data (farm, supplier, ingredient, factory, product, warehouse, retailer): `ON DELETE RESTRICT` — history must never vanish.
* Associative rows → parent batch/shipment/recall: `ON DELETE CASCADE` (they cannot exist alone); → lots: `RESTRICT`.
* TEMPERATURE_READING → SHIPMENT: `CASCADE` (weak entity).
* Profile/organisation links: `ON DELETE SET NULL`.

---

## 7. Database programme

### 7.1 Functions
| Function | Purpose | Notes |
|---|---|---|
| `trace_forward(ingredient_lot_id)` | lot → batches → finished lots → warehouses → shipments → retailers | returns jsonb graph (nodes + edges) |
| `trace_backward(finished_lot_id)` | finished lot → batch → inputs → ingredient lots → suppliers/farms + tests | jsonb |
| `recall_impact(source_type, source_id)` | affected batches, lots, inventory, shipments, retailers, quantities | read-only preview |
| `lot_available_units(finished_lot_id, warehouse_id)` | dispatchable units | excludes quarantined/expired/recalled |
| `ingredient_lot_remaining(lot_id)` | received − consumed | |
| `allocate_fefo(product_id, warehouse_id, units)` | First-Expired-First-Out allocation plan | |
| `supplier_scorecard()` | transparent weighted score | §7.5 |
| `batch_reconciliation(batch_id)` | inputs vs output, yield | |
| `expiring_lots(days)` | expiry monitoring | |

### 7.2 Transactional functions (each is all-or-nothing)
`create_production_batch`, `register_finished_lot` (lot + warehouse receipt), `transfer_inventory`,
`adjust_inventory`, `create_shipment`, `dispatch_shipment`, `mark_shipment_delivered`,
`open_recall_investigation`, `confirm_recall` (snapshot lots, quarantine stock), `record_recall_recovery`,
`close_recall`, `reset_demo_data` (admin only; re-seeds — the simulator's safe reset).
Concurrency: rows are locked in a deterministic order (`ORDER BY id FOR UPDATE`) to avoid deadlocks.

### 7.3 Triggers
| Trigger | Table | Effect |
|---|---|---|
| `trg_audit` | all business tables | writes AUDIT_LOG |
| `trg_apply_movement` | inventory_movement (BEFORE INSERT) | validates & applies delta to inventory (locks row) |
| `trg_guard_dispatch` | inside apply_movement | blocks dispatch of quarantined/hold/recalled/expired stock |
| `trg_batch_input_guard` | batch_input | blocks consumption beyond remaining / of rejected, quarantined or expired lots |
| `trg_quality_result` | quality_test | derives pass/fail from limits; failed test puts the tested lot on hold/quarantine |
| `trg_recall_lot_quarantine` | recall_lot | sets finished lot → `recalled`, its inventory → `quarantined` |
| `trg_touch_updated_at` | inventory | maintains updated_at |
| `trg_profile_on_signup` | auth.users | creates PROFILE (default role `retailer`, least privilege… admin promotes) |

### 7.4 Views
`v_active_recalls`, `v_expiring_inventory`, `v_supplier_performance`, `v_warehouse_inventory_summary`,
`v_production_batch_history`, `v_failed_quality_tests`, `v_shipment_tracking`, `v_temperature_excursions`,
`v_dashboard_metrics`. Views are created `WITH (security_invoker = true)` so RLS still applies.

### 7.5 Supplier score (fully explainable)
Over the supplier's ingredient lots:

```
score = 100
      − 35 × (failed ingredient tests / tests)              -- quality
      − 25 × (rejected lots / lots)                         -- acceptance
      − 20 × (late deliveries / delivered lots)             -- received_date > promised_date
      − 10 × (Σ|ordered − received| / Σ ordered)            -- quantity discrepancy
      − 10 × min(1, recalls originating from its lots / 3)  -- incident history
```
clamped to [0,100]; every component is returned alongside the score.

---

## 8. Security model (summary — full matrix in docs/security)

| Resource | super_admin | quality_inspector | manufacturer | warehouse_manager | supplier | retailer |
|---|---|---|---|---|---|---|
| Master data (farm, ingredient, product, factory, warehouse, retailer, supplier) | CRUD | R | R | R | R | R |
| Ingredient lots | CRUD | R + status | R (own factory) / U status | — | R/C own supplier | — |
| Batches, inputs, finished lots | CRUD | R | CRU own factory | R | R lots made from own ingredients | R lots shipped to them |
| Quality tests | CRUD | CRU | R | R | R own lots | — |
| Inventory & movements | CRUD | R | R | R/U own warehouse (via functions) | — | — |
| Shipments, items, temperature | CRUD | R | R | CRU own warehouse | — | R own |
| Recalls | CRUD | CRU | R | R | R | R (affecting them) |
| Audit log | R | — | — | — | — | — |

Inserts/updates of operational data go through `SECURITY INVOKER` functions, so the caller's RLS
applies inside the transaction as well. Only `verify_product(qr_token)` and `public_stats()` are
`SECURITY DEFINER` and granted to `anon`, returning fixed non-confidential shapes.

---

## 9. Route structure

```
/                         landing (hero, 3D farm-to-fork, features, live stats, CTA)
/about  /how-it-works  /traceability (public explainer)
/verify  /verify/[token]  public QR verification
/login /register /forgot-password /reset-password
/app                      Overview (command centre)
/app/farms[/id] /app/suppliers[/id] /app/ingredients /app/ingredient-lots[/id]
/app/production[/id] /app/products[/id] /app/finished-lots[/id]
/app/quality[/id] /app/warehouses[/id] /app/inventory /app/shipments[/id] /app/retailers
/app/trace                Traceability explorer (graph · timeline · table)
/app/recalls[/id] /app/recalls/simulate
/app/supply-chain-3d      immersive farm-to-fork explorer (DB-backed)
/app/analytics /app/reports /app/assistant /app/settings
/api/reports/[kind]  /api/export/[view].csv  /api/assistant
```

---

## 10. Roadmap

| Phase | Deliverable | Verification |
|---|---|---|
| 1 | This document | internal consistency review |
| 2 | Migrations, seed, functions, triggers, RLS | written ✔; apply to the cloud project with `supabase db push`, seed, then run the SQL suite against it |
| 3 | Next.js foundation, design system, auth | typecheck, lint, build |
| 4 | Core CRUD modules + command centre | vitest + manual against seeded DB |
| 5 | Traceability, recall simulator, QR, supplier intel, reports | DB tests + e2e |
| 6 | 3D farm-to-fork | performance + reduced-motion + 2D fallback check |
| 7 | Gemini assistant (optional) | works with/without key |
| 8 | ERD, relational schema, data dictionary, normalisation report introspected from the **hosted** database | diff against its catalog |
| 9 | Full test pass | reports in `tests/reports` |
| 10 | README, setup, deployment | fresh-clone dry run |
