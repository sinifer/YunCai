import { useEffect, useRef, useState } from "react";
import { App, Button, Input, Modal } from "antd";
import type { InputRef } from "antd";
import { useLocation, useNavigate } from "react-router";
import { ArrowLeftIcon, BrowseOffIcon, BrowseIcon } from "tdesign-icons-react";

import { resetPassword, sendEmailCode, verifyRegisterPassword as verifyRegisterPasswordApi } from "@/api/auth";
import { useAuth } from "@/auth/AuthContext";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { getSiteConfig } from "@/lib/site-config";

/* ============================================================
 * 独立登录页
 *
 * 官网首页由 public/home.html 静态稿承担（生产 nginx 把 / 直接指向它），
 * 登录不再用弹窗，改为 /login 独立页面。表单逻辑（登录 / 注册 / 找回密码 /
 * 设置密码）沿用原登录弹窗；登录成功后的跳转交给路由守卫 RedirectIfAuthed
 * 依据 location.state.from 统一处理，这里不自行导航，避免与守卫互相覆盖。
 *
 * 视觉沿用全站 token（--card / --foreground / --muted-foreground / --brand…），
 * 跟随主题色与明暗，不再有第二套硬编码配色。
 * ============================================================ */

const C = {
  ink: "var(--foreground)",
  sub: "var(--muted-foreground)",
  faint: "var(--icon-muted)",
  brand: "var(--brand)",
  field: "var(--muted)",
  disabled: "var(--muted)",
  line: "var(--border)",
  danger: "var(--danger)",
};

/** 登录页输入框统一外观：52px 高、大圆角、填充底色，与全站主题 token 一致。 */
const INPUT_CLASS = "!h-[52px] !rounded-xl !px-4 !text-[15px] !font-normal";
const EMAIL_RE = /^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$/;

type LoginStep = "login" | "register" | "set-password" | "reset-password";

export default function LoginPage() {
  const { message } = App.useApp();
  const { login, register, setPassword: setAccountPassword, needsPasswordSetup } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const from = (location.state as { from?: string } | null)?.from ?? "/app";
  const navigatedRef = useRef(false);

  /** 登录成功后跳回来源页；一次会话只跳一次，避免与路由守卫重复导航。 */
  const goAfterLogin = () => {
    if (navigatedRef.current) return;
    navigatedRef.current = true;
    navigate(from, { replace: true });
  };

  const [step, setStep] = useState<LoginStep>("login");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [verifiedRegisterPassword, setVerifiedRegisterPassword] = useState("");
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [verifyPasswordInput, setVerifyPasswordInput] = useState("");
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifyingPassword, setVerifyingPassword] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const [countdown, setCountdown] = useState(0);

  const pwdRef = useRef<InputRef | null>(null);
  const emailRef = useRef<InputRef | null>(null);
  const codeRef = useRef<InputRef | null>(null);
  const newPwdRef = useRef<InputRef | null>(null);

  const emailValid = EMAIL_RE.test(email.trim());
  const resetReady =
    emailValid && code.trim().length === 6 && newPassword.length >= 8 && confirmPassword.length > 0;
  const canSubmit =
    !submitting &&
    (step === "set-password"
      ? newPassword.length >= 8 && confirmPassword.length > 0
      : step === "register"
        ? emailValid &&
          code.trim().length === 6 &&
          newPassword.length >= 8 &&
          confirmPassword.length > 0 &&
          verifiedRegisterPassword.length > 0
        : step === "reset-password"
          ? resetReady
          : emailValid && password.length > 0);

  // 挂载时重置表单并聚焦当前步骤的第一个输入框。
  // needsPasswordSetup 变化时也要重跑：首次登录成功后立刻切到设置密码步骤。
  useEffect(() => {
    setStep(needsPasswordSetup ? "set-password" : "login");
    setEmail("");
    setPassword("");
    setCode("");
    setNewPassword("");
    setConfirmPassword("");
    setCountdown(0);
    setSendingCode(false);
    setError(null);
    setHint(null);
    setSubmitting(false);
    setShowPwd(false);
    const t = window.setTimeout(
      () => (needsPasswordSetup ? newPwdRef : emailRef).current?.focus(),
      120,
    );
    return () => window.clearTimeout(t);
  }, [needsPasswordSetup]);

  // 验证码重发倒计时
  useEffect(() => {
    if (countdown <= 0) return;
    const t = window.setTimeout(() => setCountdown((v) => v - 1), 1000);
    return () => window.clearTimeout(t);
  }, [countdown]);

  // Esc 在子步骤（找回密码 / 注册）退回登录步骤；设置密码步骤必须先设完，不允许中途退出。
  useEffect(() => {
    if (step === "set-password" || step === "login") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") enterStep("login");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step]);

  function enterStep(next: LoginStep) {
    setStep(next);
    setError(null);
    setHint(null);
    setNewPassword("");
    setConfirmPassword("");
    setCode("");
    setCountdown(0);
    setSendingCode(false);
    if (next !== "register") {
      setVerifiedRegisterPassword("");
    }
    window.setTimeout(
      () => (next === "reset-password" || next === "register" ? emailRef : newPwdRef).current?.focus(),
      0,
    );
  }

  async function handleSendEmailCode() {
    if (!emailValid) {
      setError("请输入正确的邮箱地址");
      return;
    }
    setError(null);
    setHint(null);
    setSendingCode(true);
    try {
      const purpose = step === "reset-password" ? "reset" : "register";
      const res = await sendEmailCode(email.trim(), purpose);
      setCountdown(res.retrySeconds > 0 ? res.retrySeconds : 60);
      setHint(res.message || "验证码已发送至邮箱");
      message.success(res.message || "验证码已发送至邮箱");
    } catch (err) {
      const text = err instanceof Error ? err.message : "验证码发送失败，请重试";
      setError(text);
      message.error(text);
    } finally {
      setSendingCode(false);
    }
  }

  async function handleSubmit() {
    if (!canSubmit) return;
    setError(null);
    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);

      // 首次验证码登录自动建的号还没有密码：留在弹窗里补设，设完才进后台。
      if (user.hasPassword === false) {
        setStep("set-password");
        setNewPassword("");
        setConfirmPassword("");
        setSubmitting(false);
        window.setTimeout(() => newPwdRef.current?.focus(), 0);
        return;
      }

      goAfterLogin();
    } catch (err) {
      setError(err instanceof Error ? err.message : "登录失败，请重试");
      setSubmitting(false);
      pwdRef.current?.focus();
    }
  }

  async function handleSetupSubmit() {
    if (!canSubmit) return;
    if (newPassword.length < 8) {
      setError("密码至少 8 位");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("两次输入的密码不一致");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await setAccountPassword(newPassword);
      goAfterLogin();
    } catch (err) {
      setError(err instanceof Error ? err.message : "密码设置失败，请重试");
      setSubmitting(false);
    }
  }

  function openRegisterVerifyModal() {
    setVerifyPasswordInput("");
    setVerifyError(null);
    setVerifyModalOpen(true);
  }

  async function handleVerifyRegisterPassword() {
    if (verifyingPassword) return;
    if (!verifyPasswordInput) {
      setVerifyError("请输入登录密码");
      return;
    }
    setVerifyError(null);
    setVerifyingPassword(true);
    try {
      await verifyRegisterPasswordApi(verifyPasswordInput);
      setVerifiedRegisterPassword(verifyPasswordInput);
      setVerifyModalOpen(false);
      setVerifyPasswordInput("");
      enterStep("register");
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : "验证密码不正确");
    } finally {
      setVerifyingPassword(false);
    }
  }

  async function handleRegisterSubmit() {
    if (!canSubmit) return;
    if (!verifiedRegisterPassword) {
      setError("请先验证登录密码");
      openRegisterVerifyModal();
      return;
    }
    if (newPassword.length < 8) {
      setError("密码至少 8 位");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("两次输入的密码不一致");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await register(email.trim(), code.trim(), newPassword, verifiedRegisterPassword);
      setVerifiedRegisterPassword("");
      goAfterLogin();
    } catch (err) {
      const text = err instanceof Error ? err.message : "注册失败，请重试";
      setError(text);
      setSubmitting(false);
      if (text.includes("验证密码")) {
        setVerifiedRegisterPassword("");
        openRegisterVerifyModal();
        return;
      }
      emailRef.current?.focus();
    }
  }

  async function handleResetSubmit() {
    if (!canSubmit) return;
    if (newPassword.length < 8) {
      setError("密码至少 8 位");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("两次输入的密码不一致");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await resetPassword(email.trim(), code.trim(), newPassword);
      setStep("login");
      setPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setCode("");
      setCountdown(0);
      setHint("密码已重置，请使用新密码登录");
      window.setTimeout(() => pwdRef.current?.focus(), 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "密码重置失败，请重试");
    } finally {
      setSubmitting(false);
    }
  }

  const { showOfficialSite, icp } = getSiteConfig();

  return (
    <div
      className="relative flex min-h-svh flex-col overflow-hidden bg-(--card) font-sans text-(--foreground) antialiased"
      style={{
        backgroundImage: [
          "radial-gradient(58% 46% at 10% -6%, color-mix(in srgb, var(--seed-primary) 9%, transparent) 0%, transparent 100%)",
          "radial-gradient(52% 42% at 96% 104%, color-mix(in srgb, var(--seed-primary) 6%, transparent) 0%, transparent 100%)",
        ].join(","),
      }}
    >
      {showOfficialSite && (
        <header className="relative z-10 flex items-center justify-between px-6 py-5 sm:px-10">
          <a href="/" className="inline-flex items-center gap-2.5" aria-label="账本首页">
            <BrandLogo size={26} />
            <span className="text-[15px] font-semibold tracking-tight" style={{ color: C.ink }}>
              账本
            </span>
          </a>
          <a
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12.5px] font-normal transition-colors hover:bg-(--muted)"
            style={{ color: C.sub, borderColor: C.line }}
          >
            <ArrowLeftIcon />
            返回官网
          </a>
        </header>
      )}

      <main className="flex flex-1 items-center justify-center px-5 pb-16">
        <div
          className="w-full max-w-[480px] rounded-2xl border border-(--border) bg-(--card) px-8 py-12 sm:px-12 sm:py-14"
          style={{ boxShadow: "0 24px 60px -20px rgba(10,20,16,.12)" }}
        >
          <div className="flex items-center justify-center gap-2.5">
            <BrandLogo size={36} />
            <span className="text-[16px] font-medium tracking-tight" style={{ color: C.ink }}>
              账本
            </span>
          </div>

          <h2 className="mt-9 text-center text-[21px] font-medium" style={{ color: C.ink }}>
            {step === "set-password"
              ? "设置登录密码"
              : step === "reset-password"
                ? "找回密码"
                : step === "register"
                  ? "邮箱注册"
                  : "邮箱密码登录"}
          </h2>

          {step === "set-password" && (
            <p className="mt-3 text-center text-[12.5px] font-normal" style={{ color: C.sub }}>
              首次登录请先设置密码，之后可用邮箱 + 密码登录
            </p>
          )}

          {step === "reset-password" && (
            <p className="mt-3 text-center text-[12.5px] font-normal" style={{ color: C.sub }}>
              通过注册邮箱的邮箱验证码重置登录密码
            </p>
          )}

          {step === "register" && (
            <p className="mt-3 text-center text-[12.5px] font-normal" style={{ color: C.sub }}>
              已通过密码验证，请填写邮箱、邮箱验证码与登录密码
            </p>
          )}

          <form
            className="mt-6 flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void (
                step === "set-password"
                  ? handleSetupSubmit()
                  : step === "reset-password"
                    ? handleResetSubmit()
                    : step === "register"
                      ? handleRegisterSubmit()
                      : handleSubmit()
              );
            }}
          >
            {step === "set-password" ? (
              <>
                <Input.Password
                  ref={newPwdRef}
                  variant="filled"
                  className={INPUT_CLASS}
                  style={{ background: C.field, color: C.ink }}
                  visibilityToggle={{ visible: showPwd, onVisibleChange: setShowPwd }}
                  iconRender={(visible) => (visible ? <BrowseIcon /> : <BrowseOffIcon />)}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  maxLength={64}
                  placeholder="设置登录密码（至少 8 位）"
                />

                <Input
                  variant="filled"
                  className={INPUT_CLASS}
                  style={{ background: C.field, color: C.ink }}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  type={showPwd ? "text" : "password"}
                  autoComplete="new-password"
                  maxLength={64}
                  placeholder="再次输入密码"
                />
              </>
            ) : step === "reset-password" ? (
              <>
                <Input
                  ref={emailRef}
                  variant="filled"
                  className={INPUT_CLASS}
                  style={{ background: C.field, color: C.ink }}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  type="email"
                  autoComplete="email"
                  maxLength={100}
                  placeholder="请输入注册邮箱"
                />

                <div className="flex h-[52px] items-center gap-3 rounded-xl px-4" style={{ background: C.field }}>
                  <Input
                    ref={codeRef}
                    variant="borderless"
                    className="!h-full !min-w-0 !flex-1 !bg-transparent !p-0 !text-[15px] !font-normal !shadow-none"
                    style={{ color: C.ink }}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="邮箱验证码"
                  />
                  <Button
                    type="link"
                    size="small"
                    className="shrink-0 !h-auto !p-0 !text-[13px] !font-normal"
                    onClick={() => void handleSendEmailCode()}
                    disabled={countdown > 0 || sendingCode || !emailValid}
                  >
                    {countdown > 0 ? `${countdown}s 后重发` : sendingCode ? "发送中…" : "获取验证码"}
                  </Button>
                </div>

                <Input.Password
                  variant="filled"
                  className={INPUT_CLASS}
                  style={{ background: C.field, color: C.ink }}
                  visibilityToggle={{ visible: showPwd, onVisibleChange: setShowPwd }}
                  iconRender={(visible) => (visible ? <BrowseIcon /> : <BrowseOffIcon />)}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  maxLength={64}
                  placeholder="新密码（至少 8 位）"
                />

                <Input
                  variant="filled"
                  className={INPUT_CLASS}
                  style={{ background: C.field, color: C.ink }}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  type={showPwd ? "text" : "password"}
                  autoComplete="new-password"
                  maxLength={64}
                  placeholder="再次输入新密码"
                />

                <Button
                  type="link"
                  size="small"
                  className="self-start !h-auto !p-0 !text-[12.5px] !font-normal"
                  style={{ color: C.sub }}
                  onClick={() => enterStep("login")}
                >
                  返回登录
                </Button>
              </>
            ) : step === "register" ? (
              <>
                <Input
                  ref={emailRef}
                  variant="filled"
                  className={INPUT_CLASS}
                  style={{ background: C.field, color: C.ink }}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  type="email"
                  autoComplete="email"
                  maxLength={100}
                  placeholder="请输入邮箱"
                />

                <div className="flex h-[52px] items-center gap-3 rounded-xl px-4" style={{ background: C.field }}>
                  <Input
                    ref={codeRef}
                    variant="borderless"
                    className="!h-full !min-w-0 !flex-1 !bg-transparent !p-0 !text-[15px] !font-normal !shadow-none"
                    style={{ color: C.ink }}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="邮箱验证码"
                  />
                  <Button
                    type="link"
                    size="small"
                    className="shrink-0 !h-auto !p-0 !text-[13px] !font-normal"
                    onClick={() => void handleSendEmailCode()}
                    disabled={countdown > 0 || sendingCode || !emailValid}
                  >
                    {countdown > 0 ? `${countdown}s 后重发` : sendingCode ? "发送中…" : "获取验证码"}
                  </Button>
                </div>

                <Input.Password
                  ref={newPwdRef}
                  variant="filled"
                  className={INPUT_CLASS}
                  style={{ background: C.field, color: C.ink }}
                  visibilityToggle={{ visible: showPwd, onVisibleChange: setShowPwd }}
                  iconRender={(visible) => (visible ? <BrowseIcon /> : <BrowseOffIcon />)}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  maxLength={64}
                  placeholder="设置登录密码（至少 8 位）"
                />

                <Input
                  variant="filled"
                  className={INPUT_CLASS}
                  style={{ background: C.field, color: C.ink }}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  type={showPwd ? "text" : "password"}
                  autoComplete="new-password"
                  maxLength={64}
                  placeholder="再次输入密码"
                />

                <Button
                  type="link"
                  size="small"
                  className="self-start !h-auto !p-0 !text-[12.5px] !font-normal"
                  style={{ color: C.sub }}
                  onClick={() => enterStep("login")}
                >
                  已有账号？返回登录
                </Button>
              </>
            ) : (
              <>
                <Input
                  ref={emailRef}
                  variant="filled"
                  className={INPUT_CLASS}
                  style={{ background: C.field, color: C.ink }}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  type="email"
                  autoComplete="email"
                  maxLength={100}
                  placeholder="请输入邮箱"
                />

                <Input.Password
                  ref={pwdRef}
                  variant="filled"
                  className={INPUT_CLASS}
                  style={{ background: C.field, color: C.ink }}
                  visibilityToggle={{ visible: showPwd, onVisibleChange: setShowPwd }}
                  iconRender={(visible) => (visible ? <BrowseIcon /> : <BrowseOffIcon />)}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  placeholder="请输入密码"
                />

                <Button
                  type="link"
                  size="small"
                  className="self-end !h-auto !p-0 !text-[12.5px] !font-normal"
                  style={{ color: C.brand }}
                  onClick={() => enterStep("reset-password")}
                >
                  忘记密码？
                </Button>
              </>
            )}

            {error && (
              <p className="px-0.5 text-[12.5px] font-normal" style={{ color: C.danger }}>
                {error}
              </p>
            )}

            <Button
              type="primary"
              htmlType="submit"
              disabled={!canSubmit}
              loading={submitting}
              className="mt-2 !h-[52px] !w-full !rounded-xl !text-[16px] !font-medium !text-white"
              style={canSubmit ? { background: "var(--brand-fill)" } : { background: C.disabled, color: "var(--icon-muted)", cursor: "not-allowed" }}
            >
              {step === "set-password"
                ? submitting
                  ? "设置中…"
                  : "设置密码并进入"
                : step === "reset-password"
                  ? submitting
                    ? "重置中…"
                    : "重置密码"
                  : step === "register"
                    ? submitting
                      ? "注册中…"
                      : "注册并登录"
                    : submitting
                      ? "登录中…"
                      : "登录"}
            </Button>
          </form>

          {step === "login" && (
            <p className="mt-5 text-center text-[12.5px] font-normal" style={{ color: C.sub }}>
              还没有账号？
              <Button
                type="link"
                size="small"
                className="!h-auto !p-0 !text-[12.5px] !font-normal"
                style={{ color: C.brand }}
                onClick={openRegisterVerifyModal}
              >
                立即注册
              </Button>
            </p>
          )}

          {step === "login" && hint && (
            <p className="mt-5 text-center text-[12px] font-normal" style={{ color: C.brand }}>
              {hint}
            </p>
          )}
        </div>
      </main>

      <Modal
        open={verifyModalOpen}
        title="验证注册密码"
        okText="确认"
        cancelText="取消"
        confirmLoading={verifyingPassword}
        onOk={() => void handleVerifyRegisterPassword()}
        onCancel={() => {
          if (verifyingPassword) return;
          setVerifyModalOpen(false);
          setVerifyPasswordInput("");
          setVerifyError(null);
        }}
      >
        <p className="mb-3 text-[13px] font-normal" style={{ color: C.sub }}>
          请输入登录密码，验证通过后才能注册新账号。
        </p>
        <Input.Password
          variant="filled"
          className={INPUT_CLASS}
          style={{ background: C.field, color: C.ink }}
          value={verifyPasswordInput}
          onChange={(e) => setVerifyPasswordInput(e.target.value)}
          autoComplete="current-password"
          maxLength={128}
          placeholder="请输入登录密码"
          onPressEnter={() => void handleVerifyRegisterPassword()}
          autoFocus
        />
        {verifyError && (
          <p className="mt-2 text-[12.5px] font-normal" style={{ color: C.danger }}>
            {verifyError}
          </p>
        )}
      </Modal>

      {icp && (
        <footer className="relative z-10 flex justify-center px-6 pb-6">
          <a
            href="https://beian.miit.gov.cn/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[12.5px] font-normal transition-opacity hover:opacity-70"
            style={{ color: C.faint }}
          >
            {icp}
          </a>
        </footer>
      )}
    </div>
  );
}
