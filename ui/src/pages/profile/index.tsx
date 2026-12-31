import { useCallback, useEffect, useState } from "react";
import { App, Button, Card, Input, Modal, Tag, Tooltip } from "antd";
import { CopyIcon, KeyIcon, HelpCircleIcon } from "tdesign-icons-react";
import dayjs from "dayjs";

import { useAuth } from "@/auth/AuthContext";
import { fetchMe, sendBindEmailCode } from "@/api/auth";
import { ChangePasswordModal } from "@/components/auth/ChangePasswordModal";

/* ------------------------------------------------------------------ */
/*  个人中心：参考「账号信息」版式——基本信息（头像 + 两栏字段）、        */
/*  登录方式（方法｜说明｜值 + 操作）。只展示真实存在的数据与能力。        */
/* ------------------------------------------------------------------ */

/** 基本信息里的单个字段：上标签、下值（两栏排布）。 */
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
    return (
        <div className="flex flex-col gap-1 py-2">
            <span className="flex items-center gap-1 text-[13px] text-(--muted-foreground)">
                {label}
                {hint && (
                    <Tooltip title={hint}>
                        <HelpCircleIcon className="size-[13px]" />
                    </Tooltip>
                )}
            </span>
            <span className="flex items-center gap-1.5 text-[14px] text-(--pk-text)">{children}</span>
        </div>
    );
}

/** 登录方式行：方法名 + 说明 + 值 + 操作。 */
function LoginRow({
    name,
    desc,
    value,
    action,
}: {
    name: string;
    desc: string;
    value: React.ReactNode;
    action?: React.ReactNode;
}) {
    return (
        <div className="flex items-center gap-4 border-b border-(--pk-border) py-3.5 last:border-b-0">
            <span className="w-[92px] shrink-0 text-[14px] text-(--pk-text)">{name}</span>
            <span className="w-[200px] shrink-0 text-[13px] text-(--muted-foreground)">{desc}</span>
            <span className="flex flex-1 items-center gap-3 text-[14px] text-(--pk-text)">
                {value}
                {action}
            </span>
        </div>
    );
}

const EMAIL_RE = /^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$/;

export default function ProfilePage() {
    const { user, token, updateDisplayName, bindEmail } = useAuth();
    const { message } = App.useApp();
    const [pwdOpen, setPwdOpen] = useState(false);
    const [emailOpen, setEmailOpen] = useState(false);
    const [emailDraft, setEmailDraft] = useState("");
    const [emailCode, setEmailCode] = useState("");
    const [sendingEmailCode, setSendingEmailCode] = useState(false);
    const [emailSaving, setEmailSaving] = useState(false);
    const [emailCountdown, setEmailCountdown] = useState(0);
    const [refreshing, setRefreshing] = useState(false);
    const [editingName, setEditingName] = useState(false);
    const [nameDraft, setNameDraft] = useState("");
    const [nameSaving, setNameSaving] = useState(false);

    const startEditName = useCallback(() => {
        setNameDraft(user?.displayName ?? "");
        setEditingName(true);
    }, [user?.displayName]);

    const saveName = useCallback(async () => {
        const name = nameDraft.trim();
        if (!name) {
            message.warning("昵称不能为空。");
            return;
        }
        setNameSaving(true);
        try {
            await updateDisplayName(name);
            message.success("昵称已更新");
            setEditingName(false);
        } catch (err) {
            message.error(err instanceof Error ? err.message : "保存失败，请重试。");
        } finally {
            setNameSaving(false);
        }
    }, [nameDraft, updateDisplayName, message]);

    useEffect(() => {
        if (emailCountdown <= 0) return;
        const t = window.setTimeout(() => setEmailCountdown((v) => v - 1), 1000);
        return () => window.clearTimeout(t);
    }, [emailCountdown]);

    const openBindEmail = useCallback(() => {
        setEmailDraft(user?.email ?? "");
        setEmailCode("");
        setEmailCountdown(0);
        setEmailOpen(true);
    }, [user?.email]);

    const sendBindCode = useCallback(async () => {
        if (!token) return;
        if (!EMAIL_RE.test(emailDraft.trim())) {
            message.warning("请输入正确的邮箱地址");
            return;
        }
        setSendingEmailCode(true);
        try {
            const res = await sendBindEmailCode(token, emailDraft.trim());
            setEmailCountdown(res.retrySeconds > 0 ? res.retrySeconds : 60);
            message.success(res.message || "验证码已发送至邮箱");
        } catch (err) {
            message.error(err instanceof Error ? err.message : "验证码发送失败，请重试");
        } finally {
            setSendingEmailCode(false);
        }
    }, [token, emailDraft, message]);

    const saveBindEmail = useCallback(async () => {
        if (!EMAIL_RE.test(emailDraft.trim())) {
            message.warning("请输入正确的邮箱地址");
            return;
        }
        if (emailCode.trim().length !== 6) {
            message.warning("请输入 6 位邮箱验证码");
            return;
        }
        setEmailSaving(true);
        try {
            await bindEmail(emailDraft.trim(), emailCode.trim());
            message.success("邮箱已绑定");
            setEmailOpen(false);
        } catch (err) {
            message.error(err instanceof Error ? err.message : "绑定邮箱失败，请重试");
        } finally {
            setEmailSaving(false);
        }
    }, [emailDraft, emailCode, bindEmail, message]);

    const reload = useCallback(async () => {
        if (!token) return;
        setRefreshing(true);
        try {
            await fetchMe(token);
            message.success("账号信息已刷新");
        } catch (err) {
            message.error(err instanceof Error ? err.message : "刷新失败，请重试。");
        } finally {
            setRefreshing(false);
        }
    }, [token, message]);

    const copy = useCallback(
        (v?: string | null) => {
            if (!v) return;
            navigator.clipboard?.writeText(v).then(
                () => message.success("已复制"),
                () => message.error("复制失败"),
            );
        },
        [message],
    );

    const fmt = (v?: string | null) => (v ? dayjs(v).format("YYYY-MM-DD HH:mm:ss") : "—");
    const initial = (user?.displayName || user?.username || "—").slice(0, 1);

    return (
        <div className="flex flex-col gap-4">
            {/* 基本信息 */}
            <Card
                variant="borderless"
                styles={{ header: { borderBottom: "none" } }}
                title={<span className="text-[15px] font-semibold">基本信息</span>}
                extra={
                    <Button type="link" size="small" loading={refreshing} onClick={() => void reload()}>
                        刷新
                    </Button>
                }
            >
                <div className="flex flex-col gap-6 sm:flex-row">
                    {/* 头像 */}
                    <div className="flex shrink-0 items-start">
                        <span className="flex size-[72px] items-center justify-center rounded-full bg-(--pk-brand) text-[30px] font-medium text-white">
                            {initial}
                        </span>
                    </div>
                    {/* 两栏字段 */}
                    <div className="grid min-w-0 flex-1 grid-cols-1 gap-x-10 sm:grid-cols-2">
                        <Field label="账号昵称">
                            {editingName ? (
                                <>
                                    <Input
                                        autoFocus
                                        size="small"
                                        maxLength={100}
                                        value={nameDraft}
                                        style={{ width: 180 }}
                                        onChange={(e) => setNameDraft(e.target.value)}
                                        onPressEnter={() => void saveName()}
                                        disabled={nameSaving}
                                    />
                                    <Button type="link" size="small" className="px-0" loading={nameSaving} onClick={() => void saveName()}>
                                        保存
                                    </Button>
                                    <Button type="link" size="small" className="px-0" disabled={nameSaving} onClick={() => setEditingName(false)}>
                                        取消
                                    </Button>
                                </>
                            ) : (
                                <>
                                    {user?.displayName || "—"}
                                    <Button type="link" size="small" className="px-0" onClick={startEditName}>
                                        修改
                                    </Button>
                                </>
                            )}
                        </Field>
                        <Field label="认证状态">{user?.isActive === false ? <span className="text-(--pk-red)">已停用</span> : <span className="text-(--pk-green)">正常</span>}</Field>
                        <Field label="账号ID" hint="系统内唯一标识">
                            {user?.id || "—"}
                            {user?.id && (
                                <Button
                                    type="text"
                                    size="small"
                                    className="!h-auto !p-0 text-(--muted-foreground) hover:!text-(--pk-brand-text)"
                                    icon={<CopyIcon className="size-[14px]" />}
                                    onClick={() => copy(user?.id)}
                                    aria-label="复制账号ID"
                                />
                            )}
                        </Field>
                        <Field label="身份">{user?.isSystemAdmin ? <Tag color="blue">系统管理员</Tag> : "普通用户"}</Field>
                        <Field label="邮箱">{user?.email || "—"}</Field>
                        <Field label="手机号">{user?.phone || "—"}</Field>
                        <Field label="注册时间">{fmt(user?.createdAt)}</Field>
                        <Field label="最后登录">{fmt(user?.lastLoginAt)}</Field>
                    </div>
                </div>
            </Card>

            {/* 登录方式 */}
            <Card variant="borderless" styles={{ header: { borderBottom: "none" } }} title={<span className="text-[15px] font-semibold">登录方式</span>}>
                <p className="-mt-1 mb-2 text-[13px] text-(--muted-foreground)">账号支持以下登录方式，邮箱即登录账号。</p>
                <LoginRow
                    name="邮箱"
                    desc="支持邮箱密码登录与找回密码"
                    value={
                        user?.email ? (
                            <>
                                {user.email}
                                {user.emailVerified && <Tag color="green">已验证</Tag>}
                            </>
                        ) : (
                            "未绑定"
                        )
                    }
                    action={
                        <Button type="link" size="small" className="px-0" onClick={openBindEmail}>
                            {user?.email ? "更换邮箱" : "绑定邮箱"}
                        </Button>
                    }
                />
                <LoginRow
                    name="密码"
                    desc="支持账号密码登录"
                    value={user?.hasPassword ? "已设置" : "未设置"}
                    action={
                        <Button type="link" size="small" className="px-0" icon={<KeyIcon />} onClick={() => setPwdOpen(true)}>
                            {user?.hasPassword ? "修改密码" : "设置密码"}
                        </Button>
                    }
                />
            </Card>

            <ChangePasswordModal open={pwdOpen} onClose={() => setPwdOpen(false)} />

            <Modal
                open={emailOpen}
                title={user?.email ? "更换邮箱" : "绑定邮箱"}
                okText="保存"
                cancelText="取消"
                confirmLoading={emailSaving}
                onOk={() => void saveBindEmail()}
                onCancel={() => {
                    if (emailSaving) return;
                    setEmailOpen(false);
                }}
            >
                <p className="mb-3 text-[13px]" style={{ color: "var(--muted-foreground)" }}>
                    验证码将发送至该邮箱，验证通过后可用于邮箱登录与找回密码。
                </p>
                <Input
                    value={emailDraft}
                    onChange={(e) => setEmailDraft(e.target.value)}
                    type="email"
                    maxLength={100}
                    placeholder="请输入邮箱"
                    autoComplete="email"
                />
                <div className="mt-3 flex items-center gap-2">
                    <Input
                        value={emailCode}
                        onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        inputMode="numeric"
                        maxLength={6}
                        placeholder="邮箱验证码"
                    />
                    <Button
                        onClick={() => void sendBindCode()}
                        loading={sendingEmailCode}
                        disabled={emailCountdown > 0 || !EMAIL_RE.test(emailDraft.trim())}
                    >
                        {emailCountdown > 0 ? `${emailCountdown}s 后重发` : "获取验证码"}
                    </Button>
                </div>
            </Modal>
        </div>
    );
}
