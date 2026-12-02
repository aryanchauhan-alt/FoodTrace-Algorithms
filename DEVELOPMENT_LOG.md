# FoodTrace — Development Log

## Phase 1 — Planning & database design ✅ (2026-11-19)

**Deliverable:** [`docs/01-architecture-and-database-design.md`](docs/01-architecture-and-database-design.md)

Decisions
- 15 core entities exactly as briefed; plus 2 associative tables (SHIPMENT_ITEM, RECALL_LOT), 1 genuine weak
  entity (TEMPERATURE_READING) and 3 supporting tables (INVENTORY_MOVEMENT, PROFILE, AUDIT_LOG) = **21 tables**.
- No INCIDENT table: an incident is a RECALL in status `investigating` (one lifecycle, no duplication).
- No ORGANIZATION table: PROFILE links directly to its supplier / factory / warehouse / retailer (CHECK keeps it role-consistent).
- FINISHED_LOT does not store product_id (transitive through batch); remaining ingredient quantity is derived, not stored.
- One documented controlled redundancy: `inventory.quantity_on_hand`, written only by the ledger trigger and proven
  equal to the movement sum (`v_inventory_ledger_mismatch`).
- Conceptual ERD: 15 entity rectangles + 1 weak entity; BATCH_INPUT / SHIPMENT_ITEM / RECALL_LOT drawn as M:N
  relationship diamonds with attributes → fits one landscape A4 page.

## Phase 2 — Database implementation ✅ (2026-11-19)

Files
| File | Contents |
|---|---|
| `supabase/migrations/…0100_core_schema.sql` | enums, 21 tables, PK/FK/UNIQUE/CHECK, referential actions, 40 targeted indexes |
| `…0200_helpers_and_triggers.sql` | private `app` schema role helpers; triggers: audit, inventory ledger, balance guard, append-only ledger, ingredient-consumption guard, quality result + hold, recall quarantine, shipment-item freeze, sign-up profile, privilege guard |
| `…0300_business_functions.sql` | transactional functions (batch, finished lot, transfer, adjust, shipment create/dispatch/status, recall open/confirm/recover/close), trace_forward / trace_backward / trace_search, recall_impact, allocate_fefo, supplier_scorecard, batch_reconciliation, expiring_lots, public verify_product / public_stats / public_network |
| `…0400_views.sql` | 12 `security_invoker` views (active recalls, expiring inventory, supplier performance, warehouse summary, batch history, failed tests, shipment tracking, temperature excursions, dashboard metrics, low stock, ledger mismatch, recall summary) |
| `…0500_row_level_security.sql` | RLS on all 21 tables, role/organisation policies, storage buckets + policies, anon locked out |
| `…0600_demo_seed.sql` | deterministic generator `app.seed_demo_data()` + admin-only `reset_demo_data()` |
| `supabase/seed/01_demo_data.sql`, `supabase/config.toml` | seed loader + CLI config (migration tool only) |
| `database/tests/*` | 90-assertion SQL suite (all rolled back), two-session concurrency race |
| `database/queries/foodtrace_queries.sql` | 23 demonstration queries (all executed successfully) |
| `database/performance/explain_analyze.md` | EXPLAIN ANALYZE of 10 hot paths |
| `scripts/db-seed.sh`, `scripts/db-test.sh` | seed / test the hosted database (see Phase 2b) |

Seeded demo (relative to the day it is run): 11 farms, 6 suppliers, 14 ingredients, 321 ingredient lots,
3 factories, 8 products, ~193 batches, ~279 finished lots, 5 warehouses, 10 retailers, ~535 shipments,
~1 400 ledger movements, ~2 500 temperature readings, 600 quality tests, 2 recalls.
- Scenario 1: Basmati Pulao Kit lots, farm → WH-005 → retailers, all tests pass.
- Scenario 2: latest turmeric lot at FAC-001 fails a lead test (18.4 mg/kg > 10) → auto-quarantined; impact
  = 8 batches, 12 finished lots, 2 warehouses, 19 shipments, 7 retailers. Recall left for the live simulator.
- Scenario 3: refrigerated Mango Lassi shipment with a 4-reading excursion (peak ≈ 13 °C) and an open investigation.

Tests executed (temporary local run): `scripts/db-test.sh` → 88 SQL assertions + 2 concurrency checks pass, race
(one dispatcher commits, the other blocks on the row lock then fails with "insufficient stock").

Known limitations / notes
- These tests ran on a temporary local PostgreSQL 17 with a Supabase stand-in (since removed — see Phase 2b).
- RLS policies are row-level; column-level restrictions (e.g. a manufacturer editing only the receipt columns of an
  ingredient lot) are enforced by the app's server actions, documented in the authorization matrix.
- `reset_demo_data()` takes < 1 s on PG 17 locally, well inside Supabase's default 8 s statement timeout.

## Phase 2b — Switch to Supabase Cloud (2026-11-19)

Owner decision: FoodTrace runs on a **hosted Supabase Cloud project only** — no Docker, no local Supabase,
no local PostgreSQL. Architecture: Next.js → Supabase Cloud → hosted PostgreSQL.

Changes
- Deleted the temporary scratch PostgreSQL cluster and the Supabase shim used for the first test run.
- `supabase/config.toml` now only serves `supabase link` / `supabase db push`; implicit seeding disabled.
- `.env.example` targets the cloud project (URL, publishable/anon key, server-only secret key, pooler `DATABASE_URL`).
- `scripts/_env.sh` refuses to run unless `DATABASE_URL` points at a Supabase Cloud host.
- `scripts/db-seed.sh` refuses to overwrite existing FoodTrace data without `--force`.
- `scripts/db-test.sh` runs the suite against the hosted DB; all assertions roll back and the concurrency race is
  undone with a compensating ledger entry (no reseed, no data loss).
- Deployment steps: [`docs/02-supabase-cloud-setup.md`](docs/02-supabase-cloud-setup.md).

**Applied to Supabase Cloud** (project `xqftqanfzdctnogethtr`, PostgreSQL 17.12, region ap-northeast-1):
- `supabase db push --remote` applied all 6 migrations to the previously empty public schema (dry run reviewed first).
- `scripts/db-seed.sh` loaded the demo data (11 farms … 537 shipments, contaminated lot IL-2026-0144,
  cold-chain shipment SH-2026-0528).
- `scripts/db-test.sh` on the hosted DB: **88/88 SQL assertions + 2/2 concurrency checks pass** (all rolled back /
  compensated; afterwards: 0 ledger mismatches, 0 simulated recalls, 21 tables).
- Supabase CLI v3 defaults to a local target — always pass `--remote`.

## Phase 3 — Frontend foundation ✅ (2026-11-19)

Stack as installed: Next.js 16.4.6 (App Router, Turbopack, **Cache Components + Partial Prefetching on**), React 19.3,
TypeScript 5.9 strict, Tailwind 4.3, shadcn/ui (Base UI flavour, `render` prop instead of `asChild`), Motion
(the Framer Motion library, `motion/react`), @supabase/ssr 0.12 + supabase-js 2.119, Zod 4, Sonner, Lucide.
Supabase CLI 3.2.0 pinned as a dev dependency (migration tool only).

Built
- Design system: FoodTrace tokens in `app/globals.css` (forest/green/sage/ivory/charcoal/amber/critical, light + dark),
  Manrope (UI) + Fraunces (editorial headings) + Geist Mono (codes); reduced-motion global override; logo mark.
- Supabase plumbing: `lib/supabase/{server,client,proxy,public}.ts`; `proxy.ts` (Next 16's replacement for middleware)
  refreshes the session and does optimistic redirects (`/app/*` → `/login?next=…`, signed-in users away from auth
  pages). Authorization remains RLS. Typed with `types/database.ts` generated from the hosted schema (`pnpm db:types`).
- Data Access Layer `lib/auth.ts` (`getCurrentUser` / `requireUser`, per-request memoised, profile + organisation).
- Auth: login, register, forgot password, reset password, `/auth/callback` (PKCE code or token-hash), sign-out;
  Zod validation server-side, open-redirect-safe `next`, no account enumeration on reset, typed values kept after errors.
- App shell: role-filtered sidebar with animated active indicator, mobile sheet navigation, organisation badge, user
  menu, breadcrumbs + page header, notice toasts. Session-dependent UI streams behind `<Suspense>` skeletons.
- `/app` overview: live counts from `v_dashboard_metrics` (security-invoker → role-scoped). `/app/settings`: edit display
  name (RLS + privilege-guard trigger), read-only role/organisation.
- Interim public home with live `public_stats()` (cached 1 min via `"use cache"`; cookie-less anon client). 404 page.
- Demo accounts: `pnpm demo:users` created 6 users in the hosted project (one per role, linked to FAC-001, WH-001,
  SUP-001, RET-001); shared password generated into `.env.local` as `DEMO_USER_PASSWORD` (never printed).

Verified
- `pnpm lint`, `pnpm typecheck`, `pnpm build` clean (/, auth pages static; /app routes partially prerendered).
- `pnpm demo:verify` (publishable key, like the browser): all 6 accounts sign in; RLS scoping as designed — admin 321
  ingredient lots / 14 audit rows; manufacturer 82 lots (FAC-001 only); warehouse manager 72 stock rows (WH-001
  only); supplier 91 own lots, no inventory; retailer 75 lots shipped to it, no sourcing; only admin reads audit log;
  anonymous table reads rejected (42501) while `public_stats()` works.
- Browser (dev server): home renders live stats; `/app/settings` while signed out → `/login?next=%2Fapp%2Fsettings`;
  wrong password → error and email retained; register + home + 404 at 375 px width; no console errors after fixing
  Base UI button-as-link warnings (`ButtonLink`).

Not yet verified
- The signed-in shell (`/app`, `/app/settings`) in a browser: the automated session was not permitted to read the demo
  password, so this needs a manual sign-in (or the Playwright suite in Phase 9, which reads it from the env).
- Email-based flows (confirmation, password reset) depend on the hosted project's email settings; not exercised.

## Phase 4 — Core application ✅ built · ◐ verified read-only (2026-11-19)

Database (applied to Supabase Cloud with `supabase db push --remote`, dry-run reviewed first)
- `0700_dashboard_and_workflows`: weekly production/quality/shipment aggregations, `inventory_by_product`,
  `recent_activity`, transactional `receive_ingredient_lot` and `release_finished_lot` (requires a passing re-test newer
  than the last failure).
- `0710_phase4_corrections`: trims numeric noise in the activity feed; fixes the demo generator's delivery timing
  (on-time rate was ~37% because simulated arrival ignored the dispatch delay). **Existing cloud data is unchanged
  until an explicit reseed.**

Application
- Command centre: range filter (30/90/180/365 d), KPI tiles, weekly production, output by category, QA pass/fail,
  delivery performance, warehouse utilisation by status, supplier reliability, alerts with drill-down, activity feed,
  recall history. Chart palette validated with the dataviz validator (light + dark); status colours reserved for state.
- Master data (farms, suppliers, ingredients, products, factories, warehouses, retailers): list + detail pages,
  config-driven create/edit/delete for super admins (Zod schemas mirror DB CHECKs; FK-protected deletes explained).
- Supplier scorecard page shows every weighted penalty with its raw counts.
- Operations: ingredient lots (order, goods-in accept/reject), production (factory filter, multi-lot batch builder,
  pack finished lot, unit reconciliation), finished lots (where stored / where shipped / tests / recalls, release
  after re-test), quality (analytics + record inspection; auto-hold on failure), inventory (stock + ledger tabs;
  adjust, damage write-off, transfer, quarantine/release per warehouse row), shipments (FEFO-allocated planning,
  dispatch/deliver/delay/cancel, journey timeline, cold-chain telemetry chart).
- Role-filtered navigation for all modules (RLS remains the boundary).

Verified against the hosted database (signed in as the demo super admin in the browser pane)
- All 13 list pages: HTTP 200, real record counts, no error states.
- 33 detail pages (3 per module + scenario records): render the correct record, no 404/error.
- Dashboard: real figures; cold-chain shipment SH-2026-0528 shows 4 excursion readings (peak 12.44 °C); contaminated
  lot IL-2026-0144's failing lead test appears in alerts; supplier SUP-006 scorecard 64.6 with its breakdown.
- Fresh-tab console: no errors on /app, /app/quality, /app/inventory, detail pages.
- `pnpm lint` and `pnpm typecheck` clean; last production build passed before the final small edits.

Bugs found and fixed during verification
- Chart status colours rendered black: constants were exported from a `"use client"` module and imported by server
  components (became client references) → moved to `lib/chart-colors.ts`.
- Charts overflowed narrow viewports → `min-w-0` on grid items/sections.
- Supabase auth client reads `Date.now()` at construction → `await connection()` before creating the server client.
- Prerender error from a `new Date()` default → computed in the client.
- Turbopack served stale CSS after running `next build` alongside `next dev` → cleared `.next`. Don't build while the
  dev server is running.

Not yet verified
- Write workflows end-to-end in the UI (create batch, pack, receive, record test, release, adjust, transfer, plan +
  dispatch + deliver shipment, master-data CRUD). They call the Phase 2 transactional functions, but exercising them
  creates records in the cloud demo data, so this awaits the owner's go-ahead (followed by a reseed).
- Non-admin roles in the browser (RLS scoping itself is verified by `pnpm demo:verify`).
- Large list payloads (quality ≈ 590 KB, shipments ≈ 520 KB HTML) — acceptable at demo scale; server-side pagination
  is a Phase 9 performance item.

## Next — Phase 5: advanced functionality
Traceability explorer (graph · timeline · table) · Recall simulator + recall management pages · QR generation and
public verification page · supplier intelligence dashboard · reports (CSV/PDF) · notifications.

## Diagrams (2026-11-19) — generated from the hosted schema

`diagrams/source/introspect.sql` dumps the live catalog (tables, columns, PK/FK/unique) to `schema.json`; both
generators read only that file and fail if what they draw disagrees with it.

- `foodtrace-er-diagram.{svg,png,pdf}` — Chen notation, A4 landscape. 14 entities + weak entity TEMPERATURE_READING
  (partial key `recorded_at`, identifying relationship MONITORS), 21 relationships with cardinality and total/partial
  participation; BATCH_INPUT / SHIPMENT_ITEM / RECALL_LOT shown as M:N relationships with attributes; derived attributes
  dashed. A collision-free placement solver positions attributes and labels; the built-in checker reports
  **0 overlaps, 0 connector crossings**. Support tables (profile, audit_log, inventory_movement) are not conceptual
  entities and appear only in the relational schema.
- `foodtrace-relational-schema.{svg,png,pdf}` — Figure 3.7 style, A3 portrait. All 21 relations, 204 attributes,
  35 foreign keys (+ PROFILE.id → Supabase `auth.users`). PKs underlined; arrows from each FK to its referenced PK;
  0 arrows through relations; 85 arrow-to-arrow crossings (minimum found for this relation order).
- Regenerate: `bash -c '. scripts/_env.sh; PSQL -qtA -f diagrams/source/introspect.sql' > diagrams/source/schema.json`,
  then `python3 diagrams/source/er_diagram.py` and `python3 diagrams/source/schema_diagram.py`, then `render.sh`.

## Innovation features (2026-11-19) ✅ verified in the browser against Supabase Cloud

Migrations `0720_supply_network` (live nodes + aggregated flows; public variant without volumes) and
`0730_public_sample_passports` — read-only functions, no data changed.

- **Live 3D farm-to-fork world** (`/app/supply-chain-3d`, React Three Fiber 9 / drei 10 / three r187): procedurally built
  barns + crop fields, depots, factories with smoke, warehouses (cold stores blue), shops, consumer town; 35 DB places,
  83 real flows as roads, trucks animated on them. Modes: Explore (click → camera fly-to + live record panel),
  Product journey (real Basmati Pulao Kit path with play/scrub timeline), Contamination (stage-by-stage red spread
  from `recall_impact()` with animated totals). WebGL check with 2D fallback; reduced-motion honoured; 3D text labels.
- **3D hero on the landing page** using the restricted `public_supply_network()`; new landing sections (how it works,
  innovations, verify box, footer).
- **Traceability explorer** (`/app/trace`): search (`trace_search`), React Flow 13 graph (columns by stage, wrapped
  sub-columns, red edges to quarantined/recalled records, minimap), timeline and table tabs; batches and shipments too.
- **Recall impact simulator** (`/app/recalls/simulate`) and recall register (`/app/recalls`).
- **QR product passport**: QR on each finished lot (SVG + PNG download); public `/verify/[token]` and `/verify` pages
  via `verify_product()`; sample real packs (safe + recalled) on the home page.

Verified: lint, typecheck, production build; browser checks of hero, passport (recalled sample), 3D explore/journey/
contamination (8 batches, 12 lots, 22 shipments, 10 shops, 20,666 units), trace graph, simulator, QR card; no console errors.
Note: QR links use NEXT_PUBLIC_SITE_URL — set it to the laptop's LAN address (and run `pnpm dev -H 0.0.0.0`) or a
deployed URL for phones to open them.

## 2026-11-25 — AI, ML and redesign (teacher feedback: "more innovation, less AI-looking")
- **Predictive risk (ML):** migration `20261125000740_predictive_risk.sql` adds `lot_risk_scores()`, `risk_model_stats()`, `supplier_risk()` — a naive Bayes classifier in SQL (functions only, no schema change). Trained on 318 tested lots: top-10% lift 9.2×, captures 93% of failures (in-sample). UI: `/app/risk`.
- **Copilot:** `/app/copilot` — English/Hindi chat with voice input (Web Speech API) and read-aloud. Gemini function calling over 10 whitelisted read-only tools (`services/copilot-tools.ts`) running through the user's RLS client. Keyword fallback when `GEMINI_API_KEY` is empty.
- **Snap-to-Recall:** `/app/snap` — photo/PDF of a lab report → Gemini vision JSON → lot lookup → `recall_impact` → bilingual recall notice; optional confirmed save as a quality test. Manual entry when AI is off. Sample report: `public/samples/lab-report-turmeric.png`.
- **Redesign:** always-dark glowing theme (lime/emerald/amber), Anton + Hanken Grotesk, new two26-inspired landing (overlay pill menu, marquee, scroll-lit paragraph, feature cards, wavy steps, FAQ), navigation reduced to Ask AI · Safety · Operations · Directory (collapsed).
- **Gemini models (2026-11-25):** `gemini-2.5-flash` is retired for new keys (404). The client now tries `GEMINI_MODEL` then a fallback list (lite models first), times out each model at 12 s with a 25 s total cap, and skips the AI for 60 s after every model fails (Google returned 503 "high demand" / 429 often during testing). Every AI feature falls back to keyword/template mode.
