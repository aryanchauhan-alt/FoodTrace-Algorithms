# FoodTrace — Intelligent Food Traceability & Safety Management

*Every ingredient has a story. Every product has a history.*

Next.js 16 → Supabase Cloud (Auth, Storage, Data API) → hosted PostgreSQL. No local database.

## Quick start
1. Create a Supabase project, then copy `.env.example` → `.env.local` and fill it in
   (see [docs/02-supabase-cloud-setup.md](docs/02-supabase-cloud-setup.md)).
2. Apply the schema and demo data to the cloud project:
   ```bash
   pnpm install
   pnpm exec supabase login && pnpm exec supabase link --project-ref <ref>
   pnpm db:push        # supabase db push --remote
   pnpm db:seed        # refuses to overwrite existing FoodTrace data
   pnpm demo:users     # one account per role; password saved to .env.local as DEMO_USER_PASSWORD
   ```
3. `pnpm dev` → http://localhost:3000

## Demo accounts (password: `DEMO_USER_PASSWORD` in `.env.local`)
| Email | Role | Organisation |
|---|---|---|
| admin@foodtrace.test | Super Admin | — |
| inspector@foodtrace.test | Quality Inspector | — |
| manufacturer@foodtrace.test | Manufacturer | FAC-001 Amrapur Foods Works |
| warehouse@foodtrace.test | Warehouse Manager | WH-001 Amrapur Central DC |
| supplier@foodtrace.test | Supplier | SUP-001 Kesar Spice Traders |
| retailer@foodtrace.test | Retailer | RET-001 FreshKart Supermarket |

## Scripts
| Command | What it does |
|---|---|
| `pnpm dev` / `build` / `lint` / `typecheck` | app development |
| `pnpm db:push` | apply new migrations to the hosted database |
| `pnpm db:types` | regenerate `types/database.ts` from the hosted schema |
| `pnpm db:seed` | load demo data (`--force` to replace) |
| `pnpm db:test` | 88 SQL assertions + concurrency test against the hosted DB (rolled back / compensated) |
| `pnpm demo:users` / `demo:verify` | create demo accounts / check each role's RLS scope |

## Documentation
- [docs/01-architecture-and-database-design.md](docs/01-architecture-and-database-design.md) — architecture & data model
- [docs/02-supabase-cloud-setup.md](docs/02-supabase-cloud-setup.md) — cloud setup & migrations
- [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md) — phase-by-phase progress, tests and known issues
