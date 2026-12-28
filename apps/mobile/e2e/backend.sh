#!/usr/bin/env bash
# Starts what the app talks to, on this machine: a throwaway Postgres with the
# demo data and the API built from this checkout, on http://localhost:4000.
# A Mac runner has no Docker, so Postgres comes from Homebrew (`PG_BIN`: the
# folder of another installation).
set -euo pipefail
cd "$(dirname "$0")/../../.."

work=${WORK_DIR:?the folder of the run}
pg=${PG_BIN:-$(brew --prefix postgresql@17)/bin}
port=${PG_PORT:-5433}
mkdir -p "$work"

password=$(openssl rand -hex 32)
"$pg/initdb" -D "$work/pg" -U capi --auth=trust --encoding=UTF8 --locale=C >"$work/postgres.log"
"$pg/pg_ctl" -D "$work/pg" -l "$work/postgres.log" -w \
  -o "-p $port -c listen_addresses=localhost -c unix_socket_directories=" start
# A name ending in `_staging`, named by `DEMO_STAGING_DATABASE`: only such a
# database gets the demo bank (#1314), which the bank's screens need (#1502).
database=finances_demo_staging
export DEMO_STAGING_DATABASE=$database
"$pg/createdb" -h localhost -p "$port" -U capi "$database"

# The owner role migrates and seeds; the API connects as `capi_app`, held by
# row-level security (#557), as on the server.
export APP_DB_PASSWORD=$password
owner="postgres://capi@localhost:$port/$database"
# drizzle.config.ts and the API read this file; the variables below win.
[ -f apps/api/.env ] || echo "DATABASE_URL=$owner" >apps/api/.env
DATABASE_URL=$owner pnpm --filter @capi/api exec tsx src/database/migrate.ts
DATABASE_URL=$owner pnpm --filter @capi/api db:demo --reset
# `screenshots.sh` makes the demo data again before dark mode (the welcome's
# invitation is spent by light mode). No secret in it: the owner role is trusted here.
printf 'export DEMO_STAGING_DATABASE=%s DATABASE_URL=%s\n' "$database" "$owner" >"$work/demo.env"

DATABASE_URL="postgres://capi_app:$password@localhost:$port/$database" \
  JWT_SECRET=$(openssl rand -hex 32) APP_URL=http://localhost:4000 \
  PRICE_API_ENABLED=false WALLET_SYNC_ENABLED=false REMOTE_MCP_ENABLED=false \
  nohup node apps/api/dist/main >"$work/api.log" 2>&1 &

for _ in $(seq 60); do
  # Any answer will do: without SMTP the health route says 503.
  if [ "$(curl -s -o /dev/null -w '%{http_code}' http://localhost:4000/api/health)" != 000 ]; then
    exit 0
  fi
  sleep 1
done
echo "::error::The API did not start"
tail -n 30 "$work/api.log"
exit 1
