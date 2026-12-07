#!/usr/bin/env bash
# Runs each supabase/tests/*.sql against the local Supabase DB (`supabase db start` applies the migrations)
# inside a rolled-back transaction, and diffs the output against the committed *.expected snapshot.
# Output is sorted: psql interleaves stderr (expected ERRORs) and stdout nondeterministically.
# Refresh a snapshot after an intended change: UPDATE=1 supabase/tests/run.sh, then check every
# PASS-CHECK value matches its (expected) and the ERROR count matches the file's comments.
set -euo pipefail
cd "$(dirname "$0")"
fail=0
for t in *_test.sql; do
  out=$( { echo 'begin;'; cat "$t"; echo 'rollback;'; } \
    | docker exec -i supabase_db_liftlog psql -U postgres -q -t -A -v VERBOSITY=terse 2>&1 \
    | sed -E 's/^psql:<stdin>:[0-9]+: //' | LC_ALL=C sort )
  if [[ "${UPDATE:-}" == 1 ]]; then printf '%s\n' "$out" > "${t%.sql}.expected"; echo "updated ${t%.sql}.expected"
  elif diff -u "${t%.sql}.expected" <(printf '%s\n' "$out"); then echo "ok   $t"
  else echo "FAIL $t"; fail=1; fi
done
exit $fail
