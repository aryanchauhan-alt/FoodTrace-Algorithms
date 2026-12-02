#!/usr/bin/env bash
# Runs the database test suite against the hosted Supabase project.
# Every assertion runs inside a transaction that is rolled back; the concurrency test commits one
# dispatch movement and then writes a compensating ledger entry, so stock levels are unchanged.
# Expects the demo data to be loaded (scripts/db-seed.sh).
. "$(dirname "$0")/_env.sh"
PSQL -q -f "$ROOT/database/tests/10_database_tests.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  //'
"$ROOT/database/tests/20_concurrency_test.sh"
