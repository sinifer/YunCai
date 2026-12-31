# CUSTOM_CHANGELOG · YunCai 定制部署记录

> 说明：所有二次修改提交到 `custom` 分支，不改 `main`（`main` 用于跟随上游 `datawalkcloud/YunCai`）。
> 部署形态（方案 C）：56（198.2.219.56）承载后端全栈（PostgreSQL + API + migrate + tax 税局 Chromium）；20（193.22.152.20）只承载 web 前端入口（nginx 静态站点 + `/api` 反代），两机通过 WireGuard（10.66.0.0/24）互联。

## 2026-12-31 · 初始化定制部署（方案 C）

- Fork `datawalkcloud/YunCai` → `sinifer/YunCai`，建立 `custom` 分支，upstream 仅 fetch 禁止 push。
- 新增 `deploy/` 构建部署脚本：
  - `yuncai-build-on-56.sh`：56 构建 `yuncai-api` / `yuncai-web` / `yuncai-tax` 镜像，生成 `/opt/yuncai-builds/yuncai-web-<tag>.tar.gz` 与 `BUILD_INFO.txt`。
  - `yuncai-deploy-on-56.sh`：56 同步 compose 覆盖配置、备份 PostgreSQL、更新 `.env` 镜像 tag、执行 `migrate` 并启动 db/api/tax。
  - `yuncai-deploy-web-20.sh`：20 从 56 拉取 `web` 镜像 tar、`docker load`、更新 `.env` 并启动 web 容器。
  - `yuncai-compose.backend-56.override.yml`：56 后端 Compose 覆盖（API 仅绑定 WireGuard IP `10.66.0.1:8080`，内存限制）。
  - `yuncai-compose.web-20.yml` + `web-20-nginx.conf`：20 的 web 容器（host 网络，监听 `127.0.0.1:8088`，`/api/` 反代到 `http://10.66.0.1:8080/`）。
- WireGuard 隧道：56 `10.66.0.1/24`，20 `10.66.0.2/24`，56 监听 UDP 51820。
- 对外域名：`zb.imsg.nl` → 20 宝塔 Nginx 反代到 `127.0.0.1:8088`（HTTPS 在宝塔侧终止）。
- 运行目录：56 源码 `/opt/yuncai-src`、产物 `/opt/yuncai-builds`、运行 `/opt/yuncai-runtime`；20 前端 `/www/wwwroot/yuncai`；备份 `/www/backup/yuncai`（56）。
- 私有化调整：20 的 `web-20-nginx.conf` 将根路径 `/` 改为返回 SPA `index.html`（不再显示官方营销首页 `home.html`），配合 `YUNCAI_SHOW_OFFICIAL_SITE=false`。
