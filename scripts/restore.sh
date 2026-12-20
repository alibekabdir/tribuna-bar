#!/usr/bin/env bash
# Восстановление из копии: ./scripts/restore.sh backups/db-YYYYMMDD-HHMMSS.dump [backups/uploads-….tar.gz]
# ВНИМАНИЕ: перезаписывает данные в базе DATABASE_URL. Остановите сайт перед восстановлением.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] && set -a && . ./.env && set +a
DUMP="${1:?Укажите файл копии базы}"
read -r -p "Восстановить $DUMP в базу из DATABASE_URL? Текущие данные будут заменены. Введите YES: " ok
[ "$ok" = "YES" ] || { echo "Отменено"; exit 1; }
pg_restore --clean --if-exists --no-owner --dbname="$DATABASE_URL" "$DUMP"
if [ -n "${2:-}" ]; then
  tar -xzf "$2" -C "$(dirname "${UPLOAD_DIR:-./uploads}")"
fi
echo "Восстановлено. Запустите сайт и проверьте схему и брони ближайшего матча."
