#!/usr/bin/env bash
# Rebuilds the local Supabase database from the migrations and seed, then runs the currant
# rule tests. Needs Docker and the Supabase CLI (npx supabase). Used by CI and `npm run test:db`.
set -euo pipefail
cd "$(dirname "$0")/.."

npx --yes supabase@2 db start >/dev/null 2>&1 || true
npx --yes supabase@2 db reset
DB_URL="$(npx --yes supabase@2 status -o env | sed -n 's/^DB_URL="\(.*\)"$/\1/p')"

# The tests roll themselves back by ending with an error that carries the results.
result="$(psql "$DB_URL" -v ON_ERROR_STOP=0 -f supabase/tests/currant_test.sql 2>&1 | grep -o 'CURRANT TESTS:.*' || true)"
echo "${result:-No result: the rule tests did not run}"
[[ "$result" == *" 0 failed" ]]
