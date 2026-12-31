#!/usr/bin/env bash
# 在 193.22.152.20 部署/升级 YunCai 前端入口（web 容器）
# 用法: bash deploy/yuncai-deploy-web-20.sh [IMAGE_TAG]
# 不带参数时自动从 56 的 /opt/yuncai-builds/latest-web-tag.txt 取最新 tag。
set -euo pipefail

RUNTIME=/www/wwwroot/yuncai
BUILD_HOST="${EZBK_BUILD_HOST:-ezbk-build}"
TAG="${1:-}"

cd "$RUNTIME"

if [ -z "$TAG" ]; then
  TAG="$(ssh "$BUILD_HOST" 'cat /opt/yuncai-builds/latest-web-tag.txt')"
fi
if [ -z "$TAG" ]; then
  echo "无法获取最新 web tag" >&2
  exit 1
fi

echo "[deploy-web-20] fetching web image tag=$TAG ..."
scp -q "$BUILD_HOST:/opt/yuncai-builds/yuncai-web-$TAG.tar.gz" "/tmp/yuncai-web-$TAG.tar.gz"
gunzip -c "/tmp/yuncai-web-$TAG.tar.gz" | docker load
rm -f "/tmp/yuncai-web-$TAG.tar.gz"

if [ ! -f "$RUNTIME/.env" ]; then
  cp "$RUNTIME/.env.example" "$RUNTIME/.env"
  chmod 600 "$RUNTIME/.env"
fi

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

docker compose -p yuncai-web --env-file "$RUNTIME/.env" -f "$RUNTIME/docker-compose.web.yml" up -d --no-build

echo "[deploy-web-20] checking ..."
for i in $(seq 1 20); do
  if curl -fsS -m 3 http://127.0.0.1:8088/ >/dev/null 2>&1 && curl -fsS -m 5 http://127.0.0.1:8088/api/health >/dev/null 2>&1; then
    echo "[deploy-web-20] web OK (tag=$TAG)"
    curl -fsS -m 5 http://127.0.0.1:8088/api/health; echo
    exit 0
  fi
  sleep 1
done

echo "[deploy-web-20] check failed" >&2
docker logs --tail 80 yuncai-web-web-1 2>/dev/null || docker compose -p yuncai-web --env-file "$RUNTIME/.env" -f "$RUNTIME/docker-compose.web.yml" logs --tail 80 >&2 || true
exit 1
