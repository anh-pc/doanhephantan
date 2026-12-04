#!/usr/bin/env bash
# Xoá dữ liệu vé sinh ra bởi kiểm thử tự động (tsearch-*, ac15-*, tcrud-*, tbook-*, ttier-*)
set -euo pipefail
cd "$(dirname "$0")/.."

sudo docker compose exec -T postgres psql -U "${POSTGRES_USER:-postgres}" -d tickets_db -c \
  "DELETE FROM tickets WHERE event LIKE 'tsearch-%' OR event LIKE 'ac15-%' OR event LIKE 'tcrud-%' OR event LIKE 'tbook-%' OR event LIKE 'ttier-%' OR category LIKE 'tsearch-%' OR category LIKE 'ac15-%';"

sudo docker compose exec -T redis redis-cli FLUSHALL
echo "Đã xoá dữ liệu kiểm thử và làm mới cache Redis."
