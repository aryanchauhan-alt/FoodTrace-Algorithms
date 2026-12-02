# Supabase Cloud setup & migration workflow

FoodTrace has exactly one database: your hosted Supabase project.
`Next.js (local or deployed) → Supabase Cloud (Auth, Storage, Data API) → hosted PostgreSQL`.
The Supabase CLI is used only to send migrations to that project. No Docker, no local database.

## 1. Create the project
1. https://supabase.com/dashboard → **New project**. Pick a region close to India (e.g. Mumbai `ap-south-1`).
2. Save the **database password** in your password manager — the CLI asks for it when linking.

## 2. Collect connection details (Dashboard → Project Settings)
| Value | Where | Goes in `.env.local` as |
|---|---|---|
| Project URL `https://<ref>.supabase.co` | API | `NEXT_PUBLIC_SUPABASE_URL` |
| Publishable key `sb_publishable_…` (or legacy anon key) | API Keys | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| Secret key `sb_secret_…` (or legacy service_role) | API Keys | `SUPABASE_SERVICE_ROLE_KEY` — server only |
| Session-pooler connection string | **Connect** button → Session pooler | `DATABASE_URL` — server/CLI only |

Type the secret values into `.env.local` yourself; they never need to be pasted into chat.
If the database password contains URL-reserved characters (`@ : / ? #`), percent-encode them in `DATABASE_URL` (`@` → `%40`).

## 3. Apply the migrations to the cloud project
```bash
npx supabase login
npx supabase link --project-ref <ref>       # prompts for the database password
npx supabase db push --remote --dry-run     # shows the migrations that would be applied
npx supabase db push --remote               # applies them to the hosted database
npx supabase migration list --remote        # applied migrations on the cloud project
```
Supabase CLI v3 targets a local stack by default, so `--remote` is required. `db push` only applies migrations that the remote has not recorded yet. It never drops or resets the database.

**If the project is not empty:** the migrations create types/tables such as `farm`, `product`, `profile`. If any of
those names already exist, `db push` stops on the first conflict and changes nothing further — check
`--dry-run` first and tell me before anything is renamed or dropped.

## 4. Load the demonstration data (optional, explicit)
```bash
scripts/db-seed.sh            # refuses if FoodTrace tables already contain rows
scripts/db-seed.sh --force    # REPLACES FoodTrace demo data (auth users/profiles kept)
```

## 5. Verify on the hosted database
```bash
scripts/db-test.sh
```
All assertions run inside rolled-back transactions; the concurrency test reverses itself with a compensating
ledger entry, so stock levels are unchanged afterwards.

## 6. Auth settings (Dashboard → Authentication → URL Configuration)
- Site URL: `http://localhost:3000` (add the production URL when deployed)
- Redirect URLs: `http://localhost:3000/auth/callback`, `http://localhost:3000/reset-password`

## 7. Run the app against the cloud project
```bash
pnpm install && pnpm dev     # Next.js on localhost:3000, talking to https://<ref>.supabase.co
```

## Later schema changes
New migration file in `supabase/migrations/` → `npx supabase db push`. Never edit an already-applied migration.
