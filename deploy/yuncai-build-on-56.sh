#!/usr/bin/env bash
# 在 198.2.219.56 构建 YunCai 镜像
# 用法: bash deploy/yuncai-build-on-56.sh [all|api|web|tax]
set -euo pipefail

SRC=/opt/yuncai-src
OUT=/opt/yuncai-builds
ENV_FILE=/opt/yuncai-runtime/.env
MODE="${1:-all}"

cd "$SRC"

if [ ! -f "$ENV_FILE" ]; then
  echo "[build-56] 缺少 $ENV_FILE（需先准备 56 运行环境 .env）" >&2
  exit 1
fi

if [ -n "$(git status --porcelain)" ]; then
  echo "[build-56] 工作区不干净，请先提交或清理：" >&2
  git status --short >&2
  exit 1
fi

TAG="$(date +%Y%m%d-%H%M%S)-$(git rev-parse --short HEAD)"
export YUNCAI_IMAGE_TAG="$TAG"

case "$MODE" in
  all) TARGETS=(api web tax); COMPOSE_ARGS=(--profile tax) ;;
  api) TARGETS=(api); COMPOSE_ARGS=() ;;
  web) TARGETS=(web); COMPOSE_ARGS=() ;;
  tax) TARGETS=(tax); COMPOSE_ARGS=(--profile tax) ;;
  *) echo "用法: $0 [all|api|web|tax]" >&2; exit 2 ;;
esac

mkdir -p "$OUT"

echo "[build-56] building: ${TARGETS[*]} tag=$TAG"
docker compose --env-file "$ENV_FILE" "${COMPOSE_ARGS[@]}" build "${TARGETS[@]}"

if [[ " ${TARGETS[*]} " == *" web "* ]]; then
  echo "[build-56] saving web image ..."
  docker save "yuncai-web:$TAG" | gzip > "$OUT/yuncai-web-$TAG.tar.gz"
  ln -sfn "yuncai-web-$TAG.tar.gz" "$OUT/yuncai-web-latest.tar.gz"
  echo "$TAG" > "$OUT/latest-web-tag.txt"
fi

# 保留最近 5 个 web 镜像发布包
ls -1t "$OUT"/yuncai-web-*.tar.gz 2>/dev/null | tail -n +6 | xargs -r rm -f

cat > "$OUT/BUILD_INFO.txt" <<EOF
branch=$(git rev-parse --abbrev-ref HEAD)
commit=$(git rev-parse --short HEAD)
dirty=0
tag=$TAG
mode=$MODE
built_at=$(date -u '+%Y-%m-%d %H:%M:%S UTC')
images=${TARGETS[*]}
EOF

cat "$OUT/BUILD_INFO.txt"
echo "[build-56] done. web artifact: $OUT/yuncai-web-$TAG.tar.gz"
