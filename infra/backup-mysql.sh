#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
mkdir -p "$BACKUP_DIR"

docker compose exec -T mysql sh -c \
  'exec mysqldump -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"' \
  | gzip > "${BACKUP_DIR}/athercharge90_${TIMESTAMP}.sql.gz"

echo "Saved backup: ${BACKUP_DIR}/athercharge90_${TIMESTAMP}.sql.gz"
