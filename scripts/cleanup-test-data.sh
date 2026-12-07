#!/usr/bin/env bash
# Xoá dữ liệu vé sinh ra bởi kiểm thử tự động (tsearch-*, ac15-*, tcrud-*, tbook-*, ttier-*, tbkview-*, drace-*)
set -euo pipefail
cd "$(dirname "$0")/.."

if docker info >/dev/null 2>&1; then
  DOCKER_CMD=(docker)
else
  DOCKER_CMD=(sudo docker)
fi

"${DOCKER_CMD[@]}" compose exec -T postgres psql -U "${POSTGRES_USER:-postgres}" -d tickets_db -c \
  "DELETE FROM tickets WHERE event LIKE 'tsearch-%' OR event LIKE 'ac15-%' OR event LIKE 'tcrud-%' OR event LIKE 'tbook-%' OR event LIKE 'ttier-%' OR event LIKE 'tbkview-%' OR event LIKE 'drace-%' OR category LIKE 'tsearch-%' OR category LIKE 'ac15-%';"

"${DOCKER_CMD[@]}" compose exec -T redis redis-cli FLUSHALL
echo "Đã xoá dữ liệu kiểm thử và làm mới cache Redis."
