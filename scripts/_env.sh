# Shared helpers for FoodTrace database scripts. Targets the HOSTED Supabase project only.
set -euo pipefail
ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
if [ -f "$ROOT/.env.local" ]; then set -a; . "$ROOT/.env.local"; set +a; fi
: "${DATABASE_URL:?DATABASE_URL is not set — add your Supabase Session-pooler connection string to .env.local}"
case "$DATABASE_URL" in
  *supabase.co*|*supabase.com*) ;;
  *) echo "Refusing to run: DATABASE_URL does not point at a Supabase Cloud host." >&2; exit 1 ;;
esac
# psql is only used as a client to the cloud database
if ! command -v psql >/dev/null; then
  for p in /Library/PostgreSQL/*/bin /opt/homebrew/opt/libpq/bin /usr/local/opt/libpq/bin; do
    [ -x "$p/psql" ] && PATH="$p:$PATH" && break
  done
fi
command -v psql >/dev/null || { echo "psql client not found (brew install libpq)" >&2; exit 1; }
PSQL() { psql "$DATABASE_URL" -v ON_ERROR_STOP=1 "$@"; }
