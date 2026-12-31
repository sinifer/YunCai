# YunCai 上游升级检查清单

每次合并上游 `datawalkcloud/YunCai` 新版本前逐项确认：

## 1. 代码合并

- [ ] 56 上 `git fetch upstream --tags`
- [ ] 从 `custom` 建 `upgrade/vX.Y.Z` 分支，合并上游 tag（`git merge vX.Y.Z` 或按上游分支）
- [ ] 解决冲突后本地/56 编译：`dotnet build src/YunCai.slnx`、`cd ui && npm run build`
- [ ] 检查 `ui/src/apis-gen/` 是否需要重新生成（后端 DTO 变更时在本地运行 `cd ui && npm run gen`）
- [ ] 合回 `custom` 分支并 push origin custom

## 2. 配置与数据库

- [ ] 对比上游 `.env.example`、`docker-compose.yml`、`Dockerfile` 是否有新增环境变量/端口/服务
- [ ] 把变更同步到 56 的 `/opt/yuncai-runtime/.env`（保留随机密钥）与 compose override
- [ ] 升级前备份 PostgreSQL：
      `docker compose -p yuncai --env-file /opt/yuncai-runtime/.env -f /opt/yuncai-runtime/docker-compose.yml -f /opt/yuncai-runtime/backend-56.override.yml exec -T db pg_dump -U yuncai yuncai | gzip > /www/backup/yuncai/yuncai-<日期>.sql.gz`
- [ ] 确认 `migrate` 容器在升级后 `Exited (0)`；失败则不要强行启动新 API
- [ ] 若上游更新了 `web` 前端，重新构建并部署 20 的 web 镜像
- [ ] 若上游更新了 `tax` 税局服务（含 Playwright/Chromium），重新构建 `yuncai-tax` 镜像，确认 56 内存充足

## 3. 部署后验收

- [ ] 56：`curl -fsS http://10.66.0.1:8080/health` 返回 Healthy
- [ ] 20：`curl -fsS http://127.0.0.1:8088/` 返回 HTML，`curl -fsS http://127.0.0.1:8088/api/health` 返回 Healthy
- [ ] 公网：`curl -fsS https://zb.imsg.nl/api/health` 返回 Healthy
- [ ] 页面登录、账套、凭证、报表、智能报税入口正常
- [ ] 回滚：保留上一个镜像 tag，必要时改 `.env` 的 `YUNCAI_IMAGE_TAG` 后重启；数据库迁移不可自动回滚，需用备份恢复

## 4. 自定义改动文件清单（合并上游时重点对照）

- `deploy/`：方案 C 构建/部署脚本与 20 nginx 配置（`yuncai-build-on-56.sh`、`yuncai-deploy-on-56.sh`、`yuncai-deploy-web-20.sh`、`yuncai-compose.backend-56.override.yml`、`yuncai-compose.web-20.yml`、`web-20-nginx.conf`）
- `src/YunCai/Modules/Identity/Application/RegisterGuardService.cs`：注册门禁服务
- `src/YunCai/Modules/Identity/Application/AuthDtos.cs`、`RegisterCommandHandler.cs`、`PhoneLoginCommandHandler.cs`：注册/首次自动建号校验 `verifyPassword`
- `src/YunCai/Modules/Identity/Api/AuthController.cs`：`verify-register-password` 接口与注册/手机登录门禁
- `src/YunCai/Program.cs`：注入 `RegisterGuardService`、限流策略 `register-verify`
- `src/YunCai/appsettings.json`：`YunCai:RegisterVerifyUsername`
- `ui/src/pages/login/index.tsx`、`ui/src/api/auth.ts`、`ui/src/auth/AuthContext.tsx`：登录页「立即注册」密码弹框、去协议文案与 GitHub 入口
- `ui/src/components/brand/BrandLogo.tsx`、`ui/src/assets/logo-zhangben.png`、`ui/public/favicon.png`、`ui/index.html`、`ui/src/pages/legal/index.tsx`：账本品牌字标与 CoreCode 生成的新 logo
- `src/YunCai/Modules/Identity/Application/EmailOptions.cs`、`IEmailSender.cs`、`EmailCodeService.cs`、`Modules/Identity/Infrastructure/Email/*`、`Migrations/20261231093122_AddUserEmail.*`：邮箱验证码/邮箱登录/绑定邮箱
- `ui/src/pages/profile/index.tsx`：个人中心邮箱展示与绑定/更换邮箱
