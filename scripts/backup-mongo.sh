#!/usr/bin/env bash
set -euo pipefail

ENV_FILE="${ENV_FILE:-${1:-}}"
if [[ -n "$ENV_FILE" ]]; then
  if [[ ! -f "$ENV_FILE" ]]; then
    echo "ERROR: ENV_FILE not found: $ENV_FILE" >&2
    exit 1
  fi
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

URI="${MONGODB_URI:-${MONGO_URI:-}}"
if [[ -z "$URI" ]]; then
  echo "ERROR: MONGODB_URI (or MONGO_URI) is required." >&2
  exit 1
fi

if ! command -v mongodump >/dev/null 2>&1; then
  echo "ERROR: mongodump is not installed or not in PATH." >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
BACKUP_DIR="${BACKUP_DIR:-$(cd "$REPO_ROOT/.." && pwd)/backups/mongo}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
mkdir -p "$BACKUP_DIR"

OUT_FILE="${BACKUP_DIR%/}/iot-club-$(date -u +%Y%m%d-%H%M%S).gz"
COMPLETED=0

cleanup() {
  if [[ "$COMPLETED" -eq 0 && -f "$OUT_FILE" ]]; then
    rm -f "$OUT_FILE"
  fi
}
trap cleanup EXIT

mongodump --uri="$URI" --archive="$OUT_FILE" --gzip --quiet

if [[ ! -s "$OUT_FILE" ]]; then
  echo "ERROR: Backup archive is missing or empty: $OUT_FILE" >&2
  exit 1
fi

COMPLETED=1

find "$BACKUP_DIR" -maxdepth 1 -type f -name 'iot-club-*.gz' -mtime +"$RETENTION_DAYS" -delete

SIZE="$(du -h "$OUT_FILE" | cut -f1)"
echo "Backup complete: $OUT_FILE ($SIZE)"
