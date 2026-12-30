import { useState } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router";

import { AuthBackground } from "../components/auth-bg";
import { api } from "../lib/api";
import type { components } from "../lib/schema";
import { pageMeta, rootConfig } from "../lib/seo";

type SiteConfig = components["schemas"]["SiteConfig"];

export function meta({ matches }: { matches?: readonly { id?: string; loaderData?: unknown }[] }) {
  return pageMeta(rootConfig(matches), {
    title: "重置密码",
    publicPage: false,
  });
}

export default function ResetPasswordPage() {
  const { config } = useOutletContext<{ config: SiteConfig | null }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const guestBg = config?.login_backgrounds?.guest ?? null;

  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [debugToken, setDebugToken] = useState("");
  const [sending, setSending] = useState(false);
  const [requestError, setRequestError] = useState("");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetting, setResetting] = useState(false);
  const [confirmError, setConfirmError] = useState("");
  const [done, setDone] = useState(false);

  async function requestReset(event: React.FormEvent) {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setRequestError("");
    setDebugToken("");
    try {
      const { data, error } = await api.POST(
        "/api/v1/auth/password/reset/request",
        { body: { email: email.trim() } },
      );
      if (error || !data?.data?.sent) {
        setRequestError((error as { message?: string })?.message ?? "发送失败，请稍后再试");
        return;
      }
      setSent(true);
      setDebugToken(data.data.debug_token ?? "");
    } catch {
      setRequestError("网络异常，请稍后再试");
    } finally {
      setSending(false);
    }
  }

  async function confirmReset(event: React.FormEvent) {
    event.preventDefault();
    if (resetting) return;
    setConfirmError("");
    if (newPassword.length < 8) {
      setConfirmError("新密码至少 8 位");
      return;
    }
    if (newPassword !== confirmPassword) {
      setConfirmError("两次输入的新密码不一致");
      return;
    }
    setResetting(true);
    try {
      const { error } = await api.POST("/api/v1/auth/password/reset/confirm", {
        body: { token, new_password: newPassword },
      });
      if (error) {
        setConfirmError((error as { message?: string })?.message ?? "重置失败，链接可能已失效");
        return;
      }
      setNewPassword("");
      setConfirmPassword("");
      setDone(true);
    } catch {
      setConfirmError("网络异常，请稍后再试");
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className={`auth-shell login-shell${guestBg ? " has-bg" : ""}`}>
      <AuthBackground
        url={guestBg}
        color={config?.login_backgrounds?.guest_color}
        lqip={config?.login_backgrounds?.guest_lqip}
      />
      <div className="auth-card reset-card">
        {token ? (
          done ? (
            <>
              <p className="eyebrow">PASSWORD RESET</p>
              <h1>密码已重置</h1>
              <p className="auth-hint">新密码已生效，可以使用新密码重新登录了。</p>
              <Link className="auth-submit reset-link-btn" to="/login?next=/me">
                前往登录
              </Link>
              <p className="auth-links">
                <Link to="/">返回首页</Link>
              </p>
            </>
          ) : (
            <form className="reset-form" onSubmit={confirmReset}>
              <p className="eyebrow">NEW PASSWORD</p>
              <h1>设置新密码</h1>
              <p className="auth-hint">请输入至少 8 位的新密码，并再次确认。</p>

              <label className="auth-field">
                <span>新密码</span>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  placeholder="至少 8 位"
                  minLength={8}
                  autoComplete="new-password"
                  required
                />
              </label>
              <label className="auth-field">
                <span>确认新密码</span>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="再输入一次新密码"
                  minLength={8}
                  autoComplete="new-password"
                  required
                />
              </label>

              {confirmError ? <p className="auth-error">{confirmError}</p> : null}

              <button className="auth-submit" type="submit" disabled={resetting}>
                {resetting ? "提交中…" : "确认重置"}
              </button>

              <p className="auth-links">
                <button
                  type="button"
                  className="auth-text-btn"
                  onClick={() => {
                    setConfirmError("");
                    setSearchParams({});
                  }}
                >
                  重新发送重置邮件
                </button>
                <span>·</span>
                <Link to="/login">返回登录</Link>
              </p>
            </form>
          )
        ) : (
          <form className="reset-form" onSubmit={requestReset}>
            <p className="eyebrow">RESET PASSWORD</p>
            <h1>重置密码</h1>
            <p className="auth-hint">
              输入注册邮箱，我们会发送一封包含重置链接的邮件。请检查收件箱与垃圾邮件目录。
            </p>

            <label className="auth-field">
              <span>注册邮箱</span>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </label>

            {requestError ? <p className="auth-error">{requestError}</p> : null}

            {sent ? (
              <p className="auth-hint reset-sent">
                如果该邮箱已注册，我们已发送重置链接，请查收邮件并按提示操作。
              </p>
            ) : null}

            {debugToken ? (
              <div className="reset-debug">
                <p className="auth-hint">
                  开发模式：未发送真实邮件，可直接使用下方链接重置密码。
                </p>
                <Link
                  to={`/reset-password?token=${encodeURIComponent(debugToken)}`}
                  className="reset-debug-link"
                >
                  打开重置链接
                </Link>
              </div>
            ) : null}

            <button className="auth-submit" type="submit" disabled={sending}>
              {sending ? "发送中…" : sent ? "重新发送重置邮件" : "发送重置邮件"}
            </button>

            <p className="auth-links">
              <Link to="/login">返回登录</Link>
              <span>·</span>
              <Link to="/register">注册</Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
