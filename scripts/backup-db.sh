#!/bin/bash
# =================================================================
# SkipQ Automated PostgreSQL Database Backup Script
# Run daily via cron: 0 2 * * * /path/to/scripts/backup-db.sh
# =================================================================

set -e

BACKUP_DIR="${BACKUP_DIR:-/var/backups/skipq}"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="${BACKUP_DIR}/skipq_backup_${TIMESTAMP}.sql.gz"
RETENTION_DAYS=14

# Ensure backup directory exists
mkdir -p "$BACKUP_DIR"

echo "📦 Starting SkipQ PostgreSQL backup at $(date)..."

# Run pg_dump inside Docker container or local instance and compress with gzip
if docker ps -q -f name=skipq-postgres > /dev/null 2>&1; then
    docker exec -t skipq-postgres pg_dump -U skipq_user skipq_prod | gzip > "$BACKUP_FILE"
else
    pg_dump -U "${POSTGRES_USER:-skipq_user}" "${POSTGRES_DB:-skipq_prod}" | gzip > "$BACKUP_FILE"
fi

echo "✅ Backup successfully created: ${BACKUP_FILE} ($(du -sh "${BACKUP_FILE}" | cut -f1))"

# Remove backups older than 14 days
echo "🧹 Purging backups older than ${RETENTION_DAYS} days..."
find "$BACKUP_DIR" -type f -name "skipq_backup_*.sql.gz" -mtime +${RETENTION_DAYS} -delete

echo "✨ Backup job completed."
