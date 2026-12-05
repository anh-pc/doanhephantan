#!/usr/bin/env bash
# Dừng đột ngột 1 replica của ticket-service để kiểm tra failover
set -euo pipefail
if docker info >/dev/null 2>&1; then
  DOCKER_CMD=(docker)
else
  DOCKER_CMD=(sudo docker)
fi
CID=$("${DOCKER_CMD[@]}" compose ps -q ticket-service | head -n 1)
echo "Dừng container: $("${DOCKER_CMD[@]}" inspect -f '{{.Name}}' "$CID")"
"${DOCKER_CMD[@]}" stop "$CID"
