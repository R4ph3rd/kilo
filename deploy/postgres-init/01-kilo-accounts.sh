#!/bin/sh
# Premier démarrage de PostgreSQL : les deux comptes et la base, comme l'installateur guidé
# (mode recommandé). Les droits sur les tables sont posés par les migrations du serveur.
set -eu

psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres \
  -v owner_pw="$KILO_OWNER_PASSWORD" -v app_pw="$KILO_APP_PASSWORD" <<'SQL'
CREATE ROLE kilo_owner LOGIN PASSWORD :'owner_pw';
CREATE ROLE kilo_app LOGIN PASSWORD :'app_pw';
CREATE DATABASE kilo OWNER kilo_owner;
GRANT CONNECT ON DATABASE kilo TO kilo_app;
\connect kilo
GRANT USAGE, CREATE ON SCHEMA public TO kilo_owner;
GRANT USAGE ON SCHEMA public TO kilo_app;
SQL
