#!/usr/bin/env bash
# Runs the real migration against a throwaway local PostgreSQL and checks owner-only access.
# Needs PostgreSQL 14+ binaries (here: /usr/lib/postgresql/16/bin). Not run in the browser test suite.
set -euo pipefail
PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
WORK=$(mktemp -d)
chmod 755 "$WORK"
RUNAS=""
if [ "$(id -u)" = "0" ]; then RUNAS="su postgres -s /bin/bash -c"; chown postgres "$WORK"; fi
run() { if [ -n "$RUNAS" ]; then $RUNAS "$1"; else bash -c "$1"; fi; }
cleanup() { run "$PGBIN/pg_ctl -D $WORK/data stop -m immediate >/dev/null 2>&1" || true; rm -rf "$WORK"; }
trap cleanup EXIT
run "$PGBIN/initdb -D $WORK/data -A trust >/dev/null"
run "$PGBIN/pg_ctl -D $WORK/data -o '-p 54399 -k $WORK -c listen_addresses=' -l $WORK/log -w start >/dev/null"
PSQL="psql -h $WORK -p 54399 -U postgres -v ON_ERROR_STOP=1 -q"
run "createdb -h $WORK -p 54399 -U postgres t" 2>/dev/null || run "$PGBIN/createdb -h $WORK -p 54399 -U postgres t"
cd "$ROOT"
run "cd $ROOT && $PSQL -d t -f tests/sql/stub_supabase.sql"
run "cd $ROOT && $PSQL -d t -f supabase/migrations/0001_init.sql"
run "cd $ROOT && $PSQL -d t -f tests/sql/before_grants.test.sql"
run "cd $ROOT && $PSQL -d t -f supabase/migrations/0002_grants.sql"
run "cd $ROOT && $PSQL -d t -f tests/sql/rls.test.sql" 2>&1
