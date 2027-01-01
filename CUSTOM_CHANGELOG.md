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

## 2026-12-31 · 基线 v1.9.12 · 迭代 5：注册需验证 sinifer 登录密码（前后端双重门禁）

- **feat(auth)**：新增 `RegisterGuardService`（`src/YunCai/Modules/Identity/Application/RegisterGuardService.cs`），按配置 `YunCai:RegisterVerifyUsername`（默认 `sinifer`，56 `.env` 为 `YUNCAI_REGISTER_VERIFY_USERNAME=sinifer`）查找账号并用 `PasswordHasher` 校验其登录密码；空密码/不匹配分别抛出 `请输入注册验证密码。`/`验证密码不正确。`。
- **feat(api)**：
  - `AuthController` 新增匿名接口 `POST /api/Auth/verify-register-password`（`register-verify` 限流：每 IP 10 次 / 5 分钟），供登录页弹框先验证 sinifer 密码。
  - `POST /api/Auth/register` 的 `RegisterRequest` 新增必填语义字段 `verifyPassword`，`RegisterCommandHandler` 在创建账号前强制调用 `RegisterGuardService.ValidateOrThrow`，防止绕过前端直接注册。
  - `POST /api/Auth/login-by-phone` 首次自动建号前同样要求 `verifyPassword`（`PhoneLoginCommandHandler`），封堵短信登录自动建号绕过路径。
  - `appsettings.json` 新增 `YunCai:RegisterVerifyUsername=sinifer`；`deploy/yuncai-compose.backend-56.override.yml` 显式传入环境变量。
- **feat(ui)**：登录页 `ui/src/pages/login/index.tsx` 点击「立即注册」不再直接进入注册表单，而是弹出 antd Modal 要求输入 sinifer 登录密码；调用 `/api/auth/verify-register-password` 成功后才进入注册步骤并保存已验证密码，注册提交时一并传给 `/api/auth/register`；验证失败在弹框内提示；返回登录/离开注册步骤清空已验证状态，`canSubmit` 要求已验证密码。`ui/src/api/auth.ts`、`ui/src/auth/AuthContext.tsx` 同步签名调整。
- **构建部署**：56 执行 `bash deploy/yuncai-build-on-56.sh all` 生成 tag `20261231-042432-f2f7138`（api/web/tax）；`bash deploy/yuncai-deploy-on-56.sh 20261231-042432-f2f7138` 完成 56 后端部署（migrate Exited 0、api/tax Up、health Healthy）；20 执行 `bash yuncai-deploy-web-20.sh 20261231-042432-f2f7138` 完成前端更新。
- **验收**：`https://zb.imsg.nl/` → 302 `/login` → 200；部署产物 JS 含「验证注册密码」「请输入 sinifer 账号的登录密码」；`POST /api/Auth/register` 未传 `verifyPassword` 返回 400「请输入注册验证密码。」，传错返回 400「验证密码不正确。」；`POST /api/Auth/verify-register-password` 传错返回 400；`/api/health` Healthy；数据库 `sinifer` 账号（phone `13750016085`）存在、启用且已设置密码哈希。
- **commit**：`f2f7138`（已推送 `origin/custom`）。

## 2026-12-31 · 基线 v1.9.12 · 迭代 6：品牌更名为「账本」、登录页清理与 CoreCode 生成新 logo

- **feat(brand)**：
  - 登录页注册验证弹框文案去掉 `sinifer` 字样：说明改为「请输入登录密码，验证通过后才能注册新账号。」，占位符改为「请输入登录密码」，空值提示改为「请输入登录密码」，注册步骤提示改为「已通过密码验证，请填写手机号与登录密码」；后端仍校验 sinifer 账号密码。
  - 删除登录页「登录即表示已阅读并同意 用户服务协议 和 隐私政策」整段（不再使用 `Link`），删除右上角 GitHub 入口（`LogoGithubFilledIcon` 与 GitHub 链接；官方站点模式下仅保留品牌与「返回官网」）。
  - 标题与 logo 品牌文字由「云财」改为「账本」：`ui/index.html` `<title>账本</title>`；`BrandLogo.tsx` 的 `BrandLockup` 中文名改「账本」、英文 `YUNCAI` 改 `ZHANGBEN`；登录页顶部/卡片、协议页顶部品牌文字均改为「账本」。
- **logo 生成与替换**：按「账本」含义编写提示词（极简扁平矢量 App 图标、透明背景、1:1、圆角方形徽标占画面约 88%、品牌蓝 #273CF3 底、居中白色账本图形含三条横线与右下书签、无文字/字母/中文/数字/渐变/阴影/纹理，26–36px 清晰可辨），在 CoreCode 创作台（`https://canvas.corecode.live/create?session=a5d82a75-94cf-4cce-8f73-c5163a06a3e4`，模型 `gpt-image-2.5-flare`，比例 1:1、1 张、透明背景）生成 1024×1024 PNG（原图 314,967 字节，保存到 `D:\hostdare_bt\_work\yuncai_logo\accounting_logo_raw.png`）；裁剪透明边距并缩放为 `ui/src/assets/logo-zhangben.png`（256×256 RGBA）与 `ui/public/favicon.png`（64×64）；`BrandLogo.tsx` 改为直接渲染该 PNG（保留 BrandMark/BrandLockup/BrandLogo 导出兼容），`ui/index.html` favicon 改为 `/favicon.png`。
- **构建部署**：仅前端变化，56 执行 `bash deploy/yuncai-build-on-56.sh web` 生成 tag `20261231-085039-e6df09a`；20 执行 `bash yuncai-deploy-web-20.sh 20261231-085039-e6df09a` 完成部署；56 后端保持 tag `20261231-042432-f2f7138` 未重启。
- **验收**：`https://zb.imsg.nl/login` 标题 `账本`、favicon.png 200；页面卡片显示新蓝色账簿 logo + 账本字标，右上角无 GitHub，底部无协议文案；点击「立即注册」弹框显示「请输入登录密码，验证通过后才能注册新账号。」及占位符「请输入登录密码」；`/api/health` Healthy。
- **commit**：`e6df09a`（已推送 `origin/custom`），随后 docs 提交记录本迭代。

## 2026-12-31 · 基线 v1.9.12 · 迭代 7：新增邮箱注册验证、邮箱登录、邮箱找回密码与邮箱绑定

- **feat(email-auth)**：
  - 数据库/模型：`User` 新增 `Email`（统一小写，唯一索引，最大 100）与 `EmailVerifiedAt`；新增 EF 迁移 `20261231093122_AddUserEmail`（`users.email`、`users.email_verified_at`、`IX_users_email`）；`UserDto` 返回 `email`/`emailVerified`；`UserRepository` 新增 `FindByEmail`，关键字搜索含邮箱。
  - 邮件验证码：新增 `EmailOptions`（配置节 `YunCai:Email`）、`IEmailSender`、`EmailCodeService`（6 位验证码，5 分钟有效，60 秒重发，按用途 register/reset/bind 分桶，日额度/失败次数限制，仅存内存缓存）；新增 `SmtpEmailSender`（System.Net.Mail + STARTTLS）、`MockEmailSender`（仅 Development）、`UnconfiguredEmailSender`。56 `.env` 新增 `YUNCAI_EMAIL_PROVIDER=Smtp`、`YUNCAI_SMTP_HOST=imsg-nl-smtp.dynu.com`、`YUNCAI_SMTP_PORT=2525`（56 出口 2525 可通，587 不可达）、`YUNCAI_SMTP_USE_STARTTLS=true`、`YUNCAI_SMTP_USERNAME=noreply@imsg.nl`、`YUNCAI_SMTP_PASSWORD`（仅存 56 `.env`）、`YUNCAI_SMTP_FROM_ADDRESS=noreply@imsg.nl`、`YUNCAI_SMTP_FROM_NAME=账本`；`deploy/yuncai-compose.backend-56.override.yml` 注入 `YunCai__Email__*` 环境变量。
  - 接口：新增 `POST /api/Auth/email-code`（匿名，限流 `email` 每 IP 10 次/10 分钟；purpose=register/reset，注册校验邮箱未占用、找回校验邮箱已注册）、`POST /api/Auth/bind-email-code`（登录用户发送绑定邮箱验证码）、`PUT /api/Auth/email`（登录用户验证码校验后绑定/更换邮箱）；`POST /api/Auth/register` 改为 `email + emailCode + password + verifyPassword`，校验邮箱验证码后创建用户名=邮箱的账号（`EmailVerifiedAt` 落库）；`POST /api/Auth/login` 优先按邮箱（不区分大小写）查找，兼容手机号/用户名历史账号，错误提示改为「邮箱或密码错误」；`POST /api/Auth/reset-password` 改为 `email + code + newPassword`，校验 reset 邮箱验证码后重置密码。
  - 前端：`ui/src/pages/login/index.tsx` 登录标题「手机号密码登录」→「邮箱密码登录」、输入框占位「请输入手机号」→「请输入邮箱」；注册标题「邮箱注册」，新增邮箱验证码输入与获取按钮；找回密码改为邮箱 + 邮箱验证码 + 新密码；保留「立即注册」sinifer 密码弹窗；`ui/src/api/auth.ts`、`ui/src/auth/AuthContext.tsx` 增加 `sendEmailCode`/`sendBindEmailCode`/`bindEmail` 并更新 register/resetPassword 参数；`ui/src/pages/profile/index.tsx` 显示邮箱及验证状态，新增「绑定邮箱/更换邮箱」弹窗（邮箱验证码）。
- **构建部署**：56 `bash deploy/yuncai-build-on-56.sh all` 生成 tag `20261231-093235-16e06cf`；`bash deploy/yuncai-deploy-on-56.sh 20261231-093235-16e06cf` 完成 migrate（Exited 0，新增 email 列/唯一索引）与 api/tax 部署；20 `bash yuncai-deploy-web-20.sh 20261231-093235-16e06cf` 完成前端部署。
- **验收**：数据库 `users.email`、`users.email_verified_at`、`IX_users_email` 已创建；线上 `/api/Auth/email-code` 非法邮箱/未注册找回返回 400，真实 SMTP 发送至 `noreply@imsg.nl` 返回 200（`success:true`）；用临时用户验证邮箱密码登录 200、错误密码 401「邮箱或密码错误」；临时 Mock API 端到端验证：发送注册验证码 → 错误 sinifer 密码 400 → 正确注册 200（emailVerified=true）→ 邮箱登录 200 → 发送找回验证码 → 重置密码 200 → 旧密码 401/新密码 200，全部通过并清理测试用户；线上登录页打包产物含「邮箱密码登录」「请输入邮箱」「邮箱注册」「邮箱验证码」等新文案；`/api/health` Healthy。
- **commit**：`16e06cf`（待本次 docs 提交后推送）。

## 2026-12-31 · 基线 v1.9.12 · 迭代 8：彻底移除手机号登录/短信验证码体系，并屏蔽未登录可见的官网营销/协议页面

- **refactor(auth)**：
  - 后端删除手机号登录与短信验证码整套链路：移除 `AuthController` 的 `POST /api/Auth/sms-code`、`POST /api/Auth/login-by-phone`、`SendSmsCodeRequest/SendSmsCodeResult/PhoneLoginCommand`、`PhoneLoginCommandHandler`、`SmsCodeService`、`SmsOptions`、`ISmsSender` 及 `Infrastructure/Sms/*`（Aliyun/Mock/Unconfigured）；移除 Program 中的短信服务注册与 `sms` 限流策略；`appsettings.json` 移除 `YunCai:Sms` 配置节；`LoginCommandHandler` 仅按邮箱（不区分大小写）查找账号，不再支持手机号/用户名兜底。
  - `StepUpService` 高危操作二次确认改为仅校验登录密码（移除手机验证码分支与 `StepUpRequest.SmsCode`）；前端 `ui/src/lib/step-up.tsx` 同步改为密码确认弹窗；`ui/src/api/security.ts` 的 `requestStepUpToken` 只接收 password。
  - 前端 `ui/src/api/auth.ts` 移除 `sendSmsCode`/`loginByPhone` 与 `SmsCodeResponse`（改名 `EmailCodeResponse`）；`AuthContext` 移除 `loginByPhone`；保持邮箱注册/邮箱验证码/邮箱登录/邮箱找回/绑定邮箱流程。
  - 个人中心 `ui/src/pages/profile/index.tsx` 删除「手机号」字段展示（保留业务成员/员工等业务手机号字段，不再作为登录账号）。
- **fix(public-pages)**：
  - 删除 `ui/public/home.html`（云财官方营销首页）、`ui/public/wechat-qr.jpg`、`ui/public/icons.svg`、`ui/public/robots.txt`、`ui/public/sitemap.xml`、`ui/public/favicon.svg`、`ui/public/downloads/README.md` 以及 `ui/src/pages/legal/index.tsx`（服务条款/隐私政策页面，旧路由 `/terms`、`/privacy` 均改为跳转 `/login`）。
  - `ui/src/router/index.tsx`：移除 `HomeReload` 与法律页引用，`/`、`/terms`、`/privacy` 均重定向 `/login`；保留受保护的 `/app`、账套页面、`/admin`、`/invite/:token` 与公开的 `/login`。
  - `ui/nginx.conf` 与 `deploy/web-20-nginx.conf`：根路径 `location = /` 返回 302 `/login`；显式屏蔽 `/home.html`、`/wechat-qr.jpg`、`/icons.svg`、`/robots.txt`、`/sitemap.xml`、`/favicon.svg`、`/downloads/README.md`（404）及 `/terms`、`/privacy`（302 `/login`）。
- **构建部署**：56 `bash deploy/yuncai-build-on-56.sh all` → tag `20261231-101219-7a21af2`；56 `bash deploy/yuncai-deploy-on-56.sh 20261231-101219-7a21af2`（migrate OK、api/tax Up、health OK）；20 `bash yuncai-deploy-web-20.sh 20261231-101219-7a21af2`，并同步 `/www/wwwroot/yuncai/web-20-nginx.conf`、强制重建 web 容器。
- **验收**：`/` 302 `/login`，`/login` 200；`/home.html`、`/wechat-qr.jpg`、`/icons.svg`、`/robots.txt`、`/sitemap.xml`、`/favicon.svg`、`/downloads/README.md` 均 404；`/terms`、`/privacy` 302 `/login`；`POST /api/Auth/sms-code`、`POST /api/Auth/login-by-phone` 均 404；手机号调用 `/api/Auth/login` 返回 401「邮箱或密码错误」；`/api/health` Healthy；数据库确认 `me@imsg.nl` 已由用户验证（email_verified_at 非空）。
- **commit**：`7a21af2`（待本次 docs 提交后推送）。

## 2027-01-01 · 基线 v1.9.12 · 迭代 9：报税助手插件 1.1.5 适配 zb.imsg.nl（修复检测不到插件）

- **fix(tax-extension)**：根因是 `yuncai-tax-extension-1.1.4.zip` 的 `manifest.json` 中 `host_permissions`、`externally_connectable.matches`、`content_scripts`（`webBridge.js`/`invoiceGuide.js`）只包含 `https://yuncai.datawalk.cn/*`，未包含 `https://zb.imsg.nl/*`；扩展虽在 Brave 启用但不会在账本页面注入桥接脚本，前端 `probeExtension` 收不到 `YUNCAI_EXTENSION_READY`。
  - 生成 `ui/public/downloads/yuncai-tax-extension-1.1.5.zip`（移除旧 1.1.4）：manifest 版本 1.1.5；`host_permissions`、`externally_connectable.matches`、`webBridge.js` 内容脚本 matches 均加入 `https://zb.imsg.nl/*`；`background.js` 中 3 处 `sender.origin` 校验改为接受 `https://zb.imsg.nl` 与 `https://yuncai.datawalk.cn`；背景/弹窗默认 API 与站点地址改为 `https://zb.imsg.nl/api`、`https://zb.imsg.nl`；`popup.html/popup.js` 同步默认值。
  - `ui/src/lib/tax-extension-download.ts` `OFFLINE_PACKAGE_VERSION` 改为 `1.1.5`；node 语法检查通过；构建后 `downloads/yuncai-tax-extension-1.1.5.zip`（125,968 字节）已托管，前端产物引用 `1.1.5`。
- **构建部署**：仅前端变更，56 `bash deploy/yuncai-build-on-56.sh web` → tag `20270101-010622-6a3d3b4`；20 `bash yuncai-deploy-web-20.sh 20270101-010622-6a3d3b4`；后端保持 tag `20261231-101219-7a21af2` 未重启。
- **验收**：`https://zb.imsg.nl/downloads/yuncai-tax-extension-1.1.5.zip` HTTP 200（125,968 字节）；web 容器 `assets/index-UB84cMvR.js` 含 `1.1.5`；zip manifest/content_scripts/externally_connectable 已含 `https://zb.imsg.nl/*`。
- **commit**：`6a3d3b4`（已推送 `origin/custom`），随后 docs 提交记录本迭代。
