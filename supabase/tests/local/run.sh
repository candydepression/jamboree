#!/usr/bin/env bash
# Rebuilds a throwaway local database the way the real project looks today (old OneTwoThreeFour
# schema + its test data), applies every currant migration on top, loads the currant seed, then
# runs the currant rule tests. Needs a plain local Postgres; no Docker.
#   PGHOST=/tmp/pg PGPORT=55432 supabase/tests/local/run.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${PGHOST:=/tmp/pg}" "${PGPORT:=55432}"
export PGHOST PGPORT PGUSER=postgres
DB=currant_test
psql -q -d postgres -c "drop database if exists $DB" -c "create database $DB" >/dev/null 2>&1
run() { psql -q -v ON_ERROR_STOP=1 -d $DB "$@" >/dev/null 2>>/tmp/currant_run.log || { tail -5 /tmp/currant_run.log; exit 1; }; }

run -f tests/local/supabase_stub.sql
# Old migrations, minus pg_cron (not installed locally).
for f in migrations/202611*.sql; do
  sed -E '/pg_cron|cron\.schedule/d' "$f" > /tmp/currant_old.sql
  run -f /tmp/currant_old.sql
done
git show 37eadd2:supabase/seed.sql > /tmp/currant_old_seed.sql
run -f /tmp/currant_old_seed.sql
for f in migrations/202612*.sql; do run -f "$f"; done
run -f seed.sql
psql -v ON_ERROR_STOP=0 -d $DB -f tests/currant_test.sql 2>&1 | grep -oE 'CURRANT TESTS:.*' || { echo "tests did not run"; psql -d $DB -f tests/currant_test.sql 2>&1 | tail -5; exit 1; }
psql -v ON_ERROR_STOP=0 -d $DB -f tests/series_test.sql 2>&1 | grep -oE 'SERIES TESTS:.*' || { echo "series tests did not run"; psql -d $DB -f tests/series_test.sql 2>&1 | tail -5; exit 1; }
