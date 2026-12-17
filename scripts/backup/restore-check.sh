#!/usr/bin/env bash
# Restores a dump from dump.sh into a blank Supabase database and checks that every table has the
# same number of rows as the dump (ADR 0023). The target must be empty: a fresh `supabase start`
# in a folder made by `supabase init`, never the working local database or a live project.
#   scripts/backup/restore-check.sh <dump dir> <db container, e.g. supabase_db_drill>
set -euo pipefail
dir="${1:?dump dir}"; db="${2:?db container}"
case "$db" in *_site) echo "refusing: $db is the working local database" >&2; exit 1 ;; esac
q() { docker exec -e PGPASSWORD=postgres "$db" psql -h 127.0.0.1 -U postgres -d postgres "$@"; }

docker exec "$db" mkdir -p /tmp/restore
docker cp "$dir/." "$db:/tmp/restore/"
start=$(date +%s)
# Supabase's documented restore: one transaction, stop at the first error, no triggers while copying
q --single-transaction -v ON_ERROR_STOP=1 -q \
  -f /tmp/restore/roles.sql -f /tmp/restore/schema.sql \
  -c 'SET session_replication_role = replica' -f /tmp/restore/data.sql > /dev/null
took=$(( $(date +%s) - start ))

bad=0
while read -r table want; do
  got=$(q -At -c "select count(*) from $(printf '%s' "$table" | sed -E 's/^([^.]+)\.(.+)$/"\1"."\2"/')")
  if [ "$got" != "$want" ]; then echo "MISMATCH $table: dump $want, restored $got"; bad=1; fi
done < "$dir/counts.txt"
[ "$bad" = 0 ] || exit 1
echo "restored in ${took}s; all $(wc -l < "$dir/counts.txt" | tr -d ' ') tables match the dump"
grep -E '^public\.(orders|payments|shop_orders) ' "$dir/counts.txt" | sed 's/^/  /' || true
