#!/usr/bin/env bash
# 在 198.2.219.56 部署/升级 YunCai 后端（db + migrate + api + tax）
# 用法: bash deploy/yuncai-deploy-on-56.sh <IMAGE_TAG>
set -euo pipefail

SRC=/opt/yuncai-src
RUNTIME=/opt/yuncai-runtime
BACKUP_DIR=/www/backup/yuncai
TAG="${1:-}"

if [ -z "$TAG" ]; then
  echo "用法: $0 <IMAGE_TAG>" >&2
  exit 2
fi

if [ ! -f "$RUNTIME/.env" ]; then
  echo "缺少 $RUNTIME/.env" >&2
  exit 1
fi

mkdir -p "$RUNTIME" "$BACKUP_DIR"
cp "$SRC/docker-compose.yml" "$RUNTIME/docker-compose.yml"
cp "$SRC/deploy/yuncai-compose.backend-56.override.yml" "$RUNTIME/backend-56.override.yml"

DC=(docker compose -p yuncai --env-file "$RUNTIME/.env" -f "$RUNTIME/docker-compose.yml" -f "$RUNTIME/backend-56.override.yml" --profile tax)

# 1) 若数据库已在运行，先备份
if "${DC[@]}" ps --status running --services 2>/dev/null | grep -qx db; then
  echo "[deploy-56] backing up database ..."
  "${DC[@]}" exec -T db pg_dump -U yuncai yuncai | gzip > "$BACKUP_DIR/yuncai-$(date +%F_%H%M%S).sql.gz"
fi

# 2) 备份旧 tag 并更新 .env 中 YUNCAI_IMAGE_TAG
OLD_TAG="$(grep -E '^YUNCAI_IMAGE_TAG=' "$RUNTIME/.env" | tail -1 | cut -d= -f2- || true)"
echo "${OLD_TAG:-none}" > "$BACKUP_DIR/last_deploy_tag.txt"
python3 - "$RUNTIME/.env" "$TAG" <<'PY'
import re, sys
path, tag = sys.argv[1], sys.argv[2]
s = open(path, encoding='utf-8').read()
if re.search(r'(?m)^YUNCAI_IMAGE_TAG=', s):
    s = re.sub(r'(?m)^YUNCAI_IMAGE_TAG=.*$', 'YUNCAI_IMAGE_TAG=' + tag, s)
else:
    s = s.rstrip() + '\nYUNCAI_IMAGE_TAG=' + tag + '\n'
open(path, 'w', encoding='utf-8', newline='\n').write(s)
PY
chmod 600 "$RUNTIME/.env"

# 3) 校验配置
"${DC[@]}" config -q

# 4) 强制重新执行一次 migrate，再启动服务
"${DC[@]}" rm -sf migrate >/dev/null 2>&1 || true
"${DC[@]}" up -d --no-build db migrate api tax

# 5) 等待 migrate 退出并校验退出码
for i in $(seq 1 60); do
  status="$("${DC[@]}" ps -a --format '{{.Service}} {{.Status}}' | awk '$1=="migrate" {print $0}')"
  if echo "$status" | grep -q "Exited (0)"; then
    echo "[deploy-56] migrate OK"
    break
  elif echo "$status" | grep -q "Exited ([1-9]"; then
    echo "[deploy-56] migrate failed: $status" >&2
    "${DC[@]}" logs --tail=100 migrate >&2 || true
    exit 1
  fi
  sleep 1
  if [ "$i" = "60" ]; then
    echo "[deploy-56] migrate did not finish in time: $status" >&2
    "${DC[@]}" logs --tail=100 migrate >&2 || true
    exit 1
  fi
done

# 6) 健康检查
for i in $(seq 1 30); do
  if curl -fsS -m 3 http://10.66.0.1:8080/health >/dev/null 2>&1; then
    echo "[deploy-56] api health OK (tag=$TAG)"
    echo "$TAG" > "$BACKUP_DIR/current_backend_tag.txt"
    "${DC[@]}" ps -a
    exit 0
  fi
  sleep 1
done

echo "[deploy-56] api health check failed" >&2
"${DC[@]}" logs --tail=100 api >&2 || true
exit 1
