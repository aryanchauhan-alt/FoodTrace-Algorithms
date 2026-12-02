#!/usr/bin/env bash
# Loads the FoodTrace demonstration data into the hosted Supabase database.
# Refuses to touch a database that already contains FoodTrace data unless --force is given,
# because the generator replaces the contents of the FoodTrace business tables.
. "$(dirname "$0")/_env.sh"
FORCE=${1:-}
PSQL -qtAc "select to_regprocedure('app.seed_demo_data()') is not null" | grep -q t \
  || { echo "Migrations are not applied yet. Run: npx supabase db push" >&2; exit 1; }
ROWS=$(PSQL -qtAc "select (select count(*) from public.farm) + (select count(*) from public.ingredient_lot)")
if [ "$ROWS" != "0" ] && [ "$FORCE" != "--force" ]; then
  echo "FoodTrace tables already contain $ROWS rows. Not overwriting." >&2
  echo "Re-run with --force to REPLACE all FoodTrace demo data (auth users and profiles are kept)." >&2
  exit 1
fi
PSQL -qtAc "set client_min_messages = warning; select jsonb_pretty(app.seed_demo_data())"
