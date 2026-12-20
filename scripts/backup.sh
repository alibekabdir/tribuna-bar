#!/usr/bin/env bash
# Резервная копия базы и загруженных фото. Запускать по расписанию (cron), например ежедневно в 05:00:
#   0 5 * * * cd /srv/tribuna-bar && ./scripts/backup.sh >> backups/backup.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] && set -a && . ./.env && set +a
DIR="${BACKUP_DIR:-./backups}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-30}"
STAMP="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$DIR"
pg_dump --format=custom --no-owner --dbname="$DATABASE_URL" --file="$DIR/db-$STAMP.dump"
if [ -d "${UPLOAD_DIR:-./uploads}" ]; then
  tar -czf "$DIR/uploads-$STAMP.tar.gz" -C "$(dirname "${UPLOAD_DIR:-./uploads}")" "$(basename "${UPLOAD_DIR:-./uploads}")"
fi
find "$DIR" -name 'db-*.dump' -mtime +"$KEEP_DAYS" -delete
find "$DIR" -name 'uploads-*.tar.gz' -mtime +"$KEEP_DAYS" -delete
echo "$(date -Iseconds) backup ok: $DIR/db-$STAMP.dump"
