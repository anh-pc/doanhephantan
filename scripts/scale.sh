#!/usr/bin/env bash
# Dùng: ./scripts/scale.sh 3   -> scale ticket-service lên N bản sao và nạp lại gateway (nhanh & không cần Internet)
set -euo pipefail
N="${1:-3}"
if docker info >/dev/null 2>&1; then
  DOCKER_CMD=(docker)
else
  DOCKER_CMD=(sudo docker)
fi
"${DOCKER_CMD[@]}" compose up -d --scale ticket-service="$N"
# Nginx chỉ phân giải DNS khi nạp cấu hình -> reload để nhận danh sách IP mới
"${DOCKER_CMD[@]}" compose exec -T gateway nginx -s reload
"${DOCKER_CMD[@]}" compose ps ticket-service
