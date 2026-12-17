#!/usr/bin/env bash
# Dumps a Supabase database the way Supabase documents for its Free plan (ADR 0023):
# roles.sql, schema.sql and data.sql, then counts.txt (rows per table, read from data.sql).
#   scripts/backup/dump.sh "<database url>" <out dir>
# The live URL comes from the SUPABASE_DB_URL secret; never type it into a file or a chat.
set -euo pipefail
url="${1:?database url}"; out="${2:?out dir}"
mkdir -p "$out"
here="$(cd "$(dirname "$0")/../.." && pwd)"
sb() { (cd "$here" && npx --no-install supabase "$@"); }

sb db dump --db-url "$url" -f "$out/roles.sql" --role-only
sb db dump --db-url "$url" -f "$out/schema.sql"
# two Supabase-internal storage tables refuse rows on restore, and hold none: leave them out
sb db dump --db-url "$url" -f "$out/data.sql" --use-copy --data-only \
  -x storage.buckets_vectors -x storage.vector_indexes

# rows per table: the lines between `COPY "schema"."table" … FROM stdin;` and `\.`
awk '/^COPY "/ { split($2, p, "."); t = p[1] "." p[2]; gsub(/"/, "", t); n = 0; on = 1; next }
     on && /^\\\.$/ { print t, n; on = 0; next }
     on { n++ }' "$out/data.sql" | sort > "$out/counts.txt"
test -s "$out/counts.txt" || { echo "no table data in the dump" >&2; exit 1; }
echo "dumped $(wc -l < "$out/counts.txt" | tr -d ' ') tables; key tables:"
grep -E '^public\.(orders|payments|shop_orders|clients|invoices) ' "$out/counts.txt" || true
