#!/usr/bin/env bash
# Backup: the database (pg_dump custom format) and the uploaded files (public uploads + private course files).
#
#   DATABASE_URL=postgresql://ieee_owner:…@localhost:5432/ieee_site  ops/backup.sh /var/backups/ieee
#
# On a server set up by ops/ieee, use `sudo ieee backup` (it fills all of this in; cron runs it every night).
# Env: UPLOADS_DIR, PRIVATE_DIR (default: backend/uploads and backend/private of this checkout, whatever the current
# folder is; cron starts in a home folder), KEEP_DAYS=14
# With STORAGE_DRIVER=s3 the public uploads live in the bucket: back that up with the provider's own tools.
#
# What this does NOT contain, on purpose: the .env secrets. Keep PII_KEY in a password manager / offline as well;
# a database restored without it has unreadable national codes, passport numbers and IBANs.
#
# Cron by hand (daily 03:30, as a user that can read the files), with DATABASE_URL and the two folders in the line:
#   30 3 * * *  DATABASE_URL=… UPLOADS_DIR=/abs/uploads PRIVATE_DIR=/abs/private /path/to/ops/backup.sh /var/backups/ieee
set -euo pipefail
umask 077 # backups hold personal data: only the owner may read them

dest=${1:?usage: backup.sh <backup folder>}
: "${DATABASE_URL:?set DATABASE_URL (the ieee_owner role can read every table)}"
root=$(cd "$(dirname "$0")/.." && pwd)
uploads=${UPLOADS_DIR:-$root/backend/uploads}
private=${PRIVATE_DIR:-$root/backend/private}
keep=${KEEP_DAYS:-14}
stamp=$(date -u +%Y%m%dT%H%M%SZ)
dir="$dest/$stamp"
mkdir -p "$dir"

echo "→ database"
pg_dump --format=custom --no-owner --no-acl --file "$dir/db.dump" "$DATABASE_URL"

for d in "$uploads" "$private"; do
  if [ -d "$d" ]; then
    echo "→ files: $d"
    tar -C "$(dirname "$d")" -czf "$dir/$(basename "$d").tar.gz" "$(basename "$d")"
  else
    echo "! $d not found: these files are NOT in this backup (set UPLOADS_DIR / PRIVATE_DIR)" >&2
  fi
done

# a checksum file, so a copy can be verified before it is restored
(cd "$dir" && sha256sum ./* > SHA256SUMS)
echo "→ verify the dump is readable"
pg_restore --list "$dir/db.dump" > /dev/null

echo "→ remove backups older than $keep days"
find "$dest" -mindepth 1 -maxdepth 1 -type d -name '20*Z' -mtime "+$keep" -exec rm -rf {} +

echo "done: $dir ($(du -sh "$dir" | cut -f1))"
echo "copy it off this server too (another machine / storage), or a disk failure takes the backups with it"
