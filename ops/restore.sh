#!/usr/bin/env bash
# Restore a backup made by ops/backup.sh (on a server set up by ops/ieee: sudo ieee restore <folder>). Stop the API first (systemctl stop ieee-api / docker compose stop api).
#
#   DATABASE_URL=postgresql://ieee_owner:…@localhost:5432/ieee_site  ops/restore.sh /var/backups/ieee/20261212T003000Z
#
# The database is restored into the database DATABASE_URL points at, replacing what's there (--clean). Afterwards:
#   1. re-run database/security/db-hardening.sql as postgres (grants for ieee_app)
#   2. npm run db:migrate -w backend   (applies migrations newer than the backup, if any)
#   3. make sure PII_KEY is the one this backup was made with
#   4. start the API and check /api/health/ready
set -euo pipefail

dir=${1:?usage: restore.sh <backup folder>}
: "${DATABASE_URL:?set DATABASE_URL}"
root=$(cd "$(dirname "$0")/.." && pwd)
uploads=${UPLOADS_DIR:-$root/backend/uploads}
private=${PRIVATE_DIR:-$root/backend/private}

echo "→ checksums"
(cd "$dir" && sha256sum --check --quiet SHA256SUMS)

read -r -p "This replaces the database and the files with the backup from $(basename "$dir"). Type 'restore' to go on: " ok
[ "$ok" = "restore" ] || { echo "stopped"; exit 1; }

echo "→ database"
pg_restore --clean --if-exists --no-owner --no-acl --single-transaction --dbname "$DATABASE_URL" "$dir/db.dump"

for d in "$uploads" "$private"; do
  f="$dir/$(basename "$d").tar.gz"
  if [ -f "$f" ]; then
    echo "→ files: $d (the current folder is kept as $d.before-restore.<time>)"
    [ -d "$d" ] && mv "$d" "$d.before-restore.$(date +%s)"
    tar -C "$(dirname "$d")" -xzf "$f"
  fi
done
if [ -n "${IEEE_OPS:-}" ]; then echo "done"; else echo "done. Now: db-hardening.sql, db:migrate, check PII_KEY, start the API (see the top of this script)"; fi
