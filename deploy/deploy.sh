#!/usr/bin/env bash
set -euo pipefail

# Deploy IoT Club stack on oci-micro (~/apps/iot-club)
# Usage:
#   ./deploy/deploy.sh          # Pull prebuilt GHCR image (api + nginx)
#   ./deploy/deploy.sh --build  # Build image locally instead of pulling

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

BUILD_LOCAL=false

for arg in "$@"; do
  case "$arg" in
    --build)
      BUILD_LOCAL=true
      ;;
    -h|--help)
      echo "Usage: $0 [--build]"
      exit 0
      ;;
    *)
      echo "Unknown option: $arg" >&2
      exit 1
      ;;
  esac
done

if [ ! -f .env ]; then
  echo "Error: .env not found in $ROOT_DIR. Copy .env.production.example to .env first." >&2
  exit 1
fi

if ! docker network inspect proxy_net >/dev/null 2>&1; then
  echo "Creating shared external network proxy_net..."
  docker network create proxy_net
fi

if [ -d .git ]; then
  echo "Pulling latest repository changes..."
  git pull --ff-only
fi

if [ "$BUILD_LOCAL" = true ]; then
  echo "Building images locally..."
  docker compose build
else
  echo "Pulling prebuilt images..."
  docker compose pull
fi

echo "Starting containers..."
docker compose up -d --remove-orphans

echo "Waiting for health checks..."
wait_healthy() {
  local container="$1"
  local max_attempts=24
  local attempt=1
  while [ "$attempt" -le "$max_attempts" ]; do
    status="$(docker inspect --format='{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$container" 2>/dev/null || echo "missing")"
    if [ "$status" = "healthy" ]; then
      echo "  $container: healthy"
      return 0
    fi
    if [ "$status" = "unhealthy" ] || [ "$status" = "exited" ]; then
      echo "  $container: $status" >&2
      docker logs --tail 40 "$container" >&2 || true
      return 1
    fi
    sleep 5
    attempt=$((attempt + 1))
  done
  echo "  $container: timed out waiting for healthy status (last: $status)" >&2
  return 1
}

wait_healthy iot-club-api
wait_healthy iot-club-nginx

echo "Pruning dangling images..."
docker image prune -f

echo "Deploy complete."
docker compose ps
