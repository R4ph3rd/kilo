#!/usr/bin/env bash
# Idempotent local PostgreSQL for server tests (Debian/Ubuntu). Installs, starts, and creates
# the kilo_test role and database, plus the kilo_setup_admin superuser used by the installer
# integration test (throwaway cluster only). Prints the KILO_TEST_DATABASE_URL and
# KILO_TEST_ADMIN_DATABASE_URL to use.
# Needs root (or sudo). CI uses a postgres:17 service container instead.
set -euo pipefail

DB_NAME="${KILO_PG_DB:-kilo_test}"
DB_USER="${KILO_PG_USER:-kilo_test}"
DB_PASS="${KILO_PG_PASSWORD:-kilo_test}"
DB_PORT="${KILO_PG_PORT:-5432}"
ADMIN_ROLE="${KILO_PG_ADMIN_ROLE:-kilo_setup_admin}"
ADMIN_PASS="${KILO_PG_ADMIN_PASSWORD:-kilo_setup_admin}"

SUDO=""
if [ "$(id -u)" -ne 0 ]; then SUDO="sudo"; fi
as_postgres() {
  if [ "$(id -u)" -eq 0 ]; then runuser -u postgres -- "$@"; else sudo -u postgres "$@"; fi
}

if ! command -v psql >/dev/null 2>&1 || ! ls /usr/lib/postgresql/*/bin/pg_ctl >/dev/null 2>&1; then
  $SUDO apt-get install -y postgresql
fi

VERSION="$(ls /usr/lib/postgresql | sort -n | tail -1)"
if ! $SUDO pg_lsclusters -h | awk '{print $1, $4}' | grep -q "^$VERSION online"; then
  if command -v systemctl >/dev/null 2>&1 && [ -d /run/systemd/system ]; then
    $SUDO systemctl start postgresql
  else
    $SUDO pg_ctlcluster "$VERSION" main start 2>/dev/null || $SUDO service postgresql start
  fi
fi

for _ in $(seq 1 30); do
  if as_postgres pg_isready -q -p "$DB_PORT"; then break; fi
  sleep 1
done
as_postgres pg_isready -q -p "$DB_PORT"

psql_admin() { as_postgres psql -p "$DB_PORT" -v ON_ERROR_STOP=1 -tA "$@"; }

if [ "$(psql_admin -c "SELECT 1 FROM pg_roles WHERE rolname='$DB_USER'")" != "1" ]; then
  psql_admin -c "CREATE ROLE \"$DB_USER\" LOGIN PASSWORD '$DB_PASS'"
else
  psql_admin -c "ALTER ROLE \"$DB_USER\" LOGIN PASSWORD '$DB_PASS'"
fi
if [ "$(psql_admin -c "SELECT 1 FROM pg_database WHERE datname='$DB_NAME'")" != "1" ]; then
  psql_admin -c "CREATE DATABASE \"$DB_NAME\" OWNER \"$DB_USER\""
fi

# Installer test superuser (throwaway cluster only). Created with CREATE or ALTER so re-runs
# reset the password to the documented value and keep the role superuser.
if [ "$(psql_admin -c "SELECT 1 FROM pg_roles WHERE rolname='$ADMIN_ROLE'")" != "1" ]; then
  psql_admin -c "CREATE ROLE \"$ADMIN_ROLE\" SUPERUSER LOGIN PASSWORD '$ADMIN_PASS'"
else
  psql_admin -c "ALTER ROLE \"$ADMIN_ROLE\" SUPERUSER LOGIN PASSWORD '$ADMIN_PASS'"
fi

URL="postgres://$DB_USER:$DB_PASS@localhost:$DB_PORT/$DB_NAME"
ADMIN_URL="postgres://$ADMIN_ROLE:$ADMIN_PASS@localhost:$DB_PORT/postgres"
PGPASSWORD="$DB_PASS" psql "$URL" -tAc "SELECT 'ok'" >/dev/null
PGPASSWORD="$ADMIN_PASS" psql "$ADMIN_URL" -tAc "SELECT 'ok'" >/dev/null
echo "PostgreSQL ready. Export:"
echo "export KILO_TEST_DATABASE_URL=$URL"
echo "export KILO_TEST_ADMIN_DATABASE_URL=$ADMIN_URL"
