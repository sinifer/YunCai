# CUSTOM_CHANGELOG · YunCai 定制迭代记录

> 格式：`日期 | 基线 tag | 变更说明 | 对应 commit`
> 规则：所有二次修改提交到 `custom` 分支，不改 `main`（`main` 跟随上游 `datawalkcloud/YunCai`）；每次修改源码或逻辑后必须 commit + push `origin custom`、更新本文件并同步对话记忆文件（FACT.md / JOURNAL）。
> 上游基线：`datawalkcloud/YunCai` `v1.9.12`（commit `1d06e67`，2026-12-30 拉取）。
> 部署形态（方案 C）：56（198.2.219.56）承载后端全栈（PostgreSQL 17 + API + migrate + tax 税局 Chromium）；20（193.22.152.20）只承载 web 前端入口（nginx 静态站点 + `/api` 反代）；两机通过 WireGuard `10.66.0.0/24`（56=`10.66.0.1`、20=`10.66.0.2`）互联；对外域名 `zb.imsg.nl`。

## 2026-12-31 · 基线 v1.9.12 · 迭代 1：初始化定制分支与方案 C 分离部署脚本

- **chore(fork)**：fork `datawalkcloud/YunCai` → `sinifer/YunCai`，基于 `v1.9.12` 建立 `custom` 分支；56 源码 `/opt/yuncai-src`，origin=`git@github-yuncai:sinifer/YunCai.git`（deploy key `/root/.ssh/id_ed25519_yuncai_56` 读写），upstream=`https://github.com/datawalkcloud/YunCai.git` 仅 fetch（push URL=`no_push`）。
- **chore(deploy)**：新增 `deploy/` 脚本与文档：
  - `yuncai-build-on-56.sh [all|api|web|tax]`：按 `日期-短commit` 生成 tag 构建 `yuncai-api` / `yuncai-web` / `yuncai-tax` 镜像，导出 `/opt/yuncai-builds/yuncai-web-<tag>.tar.gz`、`latest-web-tag.txt`、`BUILD_INFO.txt`，保留最近 5 个 web 包。
  - `yuncai-deploy-on-56.sh <tag>`：同步 compose、备份 PostgreSQL 到 `/www/backup/yuncai/`、更新 `/opt/yuncai-runtime/.env` 的 `YUNCAI_IMAGE_TAG`、强制重跑 `migrate`、启动 `db/api/tax`，校验 `migrate Exited (0)` 与 `http://10.66.0.1:8080/health`。
  - `yuncai-deploy-web-20.sh [tag]`：20 从 `ezbk-build` 拉取 web 镜像 tar、`docker load`、更新 `/www/wwwroot/yuncai/.env`、启动 `yuncai-web` 容器并检查 `127.0.0.1:8088` 与 `/api/health`。
  - `yuncai-compose.backend-56.override.yml`：API 仅绑定 WireGuard `10.66.0.1:8080`，api/db 限 2G、tax 限 4G。
  - `yuncai-compose.web-20.yml` + `web-20-nginx.conf`：20 web 容器 host 网络、监听 `127.0.0.1:8088`、`/api/` 反代 `http://10.66.0.1:8080/`。
  - `.gitignore` 放行 `deploy/`（`.env` 等机密仍不入库）；新增 `CUSTOM_CHANGELOG.md`、`UPGRADE_CHECKLIST.md`。
- **部署**：WireGuard 56 `10.66.0.1/24` ↔ 20 `10.66.0.2/24`（UDP 51820，开机自启）；56 安装 Docker 29.1.3 / Compose 2.40.3；首次构建 tag `20261231-032641-042a038`（api 1.21G / tax 2.1G 含 Chromium / web 103MB）并部署：56 容器 db healthy、migrate Exited(0)、api、tax；20 web 容器；宝塔新增站点 `zb.imsg.nl`（site.db id 11）与反代扩展；`http://zb.imsg.nl/`、`/login`、`/api/health`（Healthy）验收通过。
- **commit**：`042a038`（已推送 `origin/custom`）。

## 2026-12-31 · 基线 v1.9.12 · 迭代 2：20 前端入口根路径返回 SPA

- **fix(web-20)**：`deploy/web-20-nginx.conf` 的 `location = /` 由 `try_files /home.html =404;` 改为 `try_files /index.html =404;`，私有化部署访问 `zb.imsg.nl/` 直接进入云财 SPA 登录页，不再显示官方营销首页；配合 `.env` 中 `YUNCAI_SHOW_OFFICIAL_SITE=false`、反馈 URL 与官方 ICP 置空。已同步到 20 `/www/wwwroot/yuncai/web-20-nginx.conf` 并重启 `yuncai-web-web-1`，`/` 返回 `<title>云财</title>`，`/api/health` Healthy。
- **commit**：`a4a20e8`（已推送 `origin/custom`）；无需重建镜像。

## 2026-12-31 · 基线 v1.9.12 · 迭代 3：完善迭代记录规范

- **docs(changelog)**：将 `CUSTOM_CHANGELOG.md` 规范为与 ezBookkeeping 一致的迭代记录格式（日期/基线 tag/改动摘要/commit hash/部署 tag），并明确日后规则：凡对 YunCai 原文件或逻辑做更改，默认同步 git 迭代记录（`custom` 分支 commit + push + 更新本文件）与对话记忆文件，无需再询问；上游升级按 `UPGRADE_CHECKLIST.md` 执行。
- **commit**：本次提交（docs 记录本身）。

## 2026-12-31 · 基线 v1.9.12 · 迭代 4：访问根路径重定向到 /login

- **fix(web-20)**：`deploy/web-20-nginx.conf` 的 `location = /` 由 `try_files /index.html =404;` 改为 `return 302 /login;`，并在 server 块添加 `absolute_redirect off;`，避免 web 容器 host 网络监听 `127.0.0.1:8088` 时 Nginx 自动生成带 `:8088` 的绝对 Location。已同步到 20 `/www/wwwroot/yuncai/web-20-nginx.conf` 并重启 `yuncai-web-web-1`；验证 `https://zb.imsg.nl/` → `HTTP/2 302`、`location: /login`，跟随跳转到 `https://zb.imsg.nl/login` 返回 200，`https://zb.imsg.nl/api/health` 返回 Healthy。
- **commit**：`3bb0de3`（根路径跳转初版，已推送）、`c1c68c6`（相对重定向修复，已推送 `origin/custom`）。
