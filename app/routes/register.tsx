import { useEffect, useState } from "react";
import { Link, useNavigate, useOutletContext, useRevalidator } from "react-router";

import { AuthBackground } from "../components/auth-bg";
import { api } from "../lib/api";
import type { components } from "../lib/schema";
import { pageMeta, rootConfig } from "../lib/seo";

type SiteConfig = components["schemas"]["SiteConfig"];

export function meta({ matches }: { matches?: readonly { id?: string; loaderData?: unknown }[] }) {
  return pageMeta(rootConfig(matches), { title: "注册", publicPage: false });
}

export default function RegisterPage() {
  const navigate = useNavigate();
  const revalidator = useRevalidator();
  const { config } = useOutletContext<{ config: SiteConfig | null }>();
  const guestBg = config?.login_backgrounds?.guest ?? null;
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [nickname, setNickname] = useState("");
  const [homepage, setHomepage] = useState("");
  const [bio, setBio] = useState("");
  const [applyFriend, setApplyFriend] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [sending, setSending] = useState(false);
  const [debugCode, setDebugCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setTimeout(() => setCountdown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [countdown]);

  async function sendCode() {
    const target = email.trim();
    if (!target || sending || countdown > 0) return;
    setSending(true);
    setError("");
    setDebugCode("");
    try {
      const { data, error: failure } = await api.POST("/api/v1/auth/email/code", {
        body: { email: target, purpose: "register" },
      });
      if (failure) {
        setError((failure as { message?: string }).message ?? "验证码发送失败");
        return;
      }
      const result = data?.data as { debug_code?: string | null } | undefined;
      if (result?.debug_code) setDebugCode(result.debug_code);
      setCountdown(60);
    } catch {
      setError("网络异常，请稍后再试");
    } finally {
      setSending(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const { error: failure } = await api.POST("/api/v1/auth/register", {
        body: {
          email: email.trim(),
          password,
          code: code.trim(),
          nickname: nickname.trim() || null,
          homepage: homepage.trim() || null,
          bio: bio.trim() || null,
          apply_friend: applyFriend && !!homepage.trim(),
        },
      });
      if (failure) {
        setError((failure as { message?: string }).message ?? "注册失败");
        return;
      }
      await revalidator.revalidate();
      navigate("/me");
    } catch {
      setError("网络异常，请稍后再试");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={`auth-shell login-shell${guestBg ? " has-bg" : ""}`}>
      <AuthBackground
        url={guestBg}
        color={config?.login_backgrounds?.guest_color}
        lqip={config?.login_backgrounds?.guest_lqip}
      />
      <form className="auth-card" onSubmit={submit}>
        <p className="eyebrow">REGISTER</p>
        <h1>注册</h1>

        <label className="auth-field">
          <span>邮箱</span>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            required
          />
        </label>

        <label className="auth-field">
          <span>邮箱验证码</span>
          <span className="auth-code-row">
            <input
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="6 位验证码"
              maxLength={6}
              required
            />
            <button
              type="button"
              className="auth-code-btn"
              onClick={sendCode}
              disabled={sending || countdown > 0}
            >
              {countdown > 0 ? `${countdown}s` : sending ? "发送中…" : "发送验证码"}
            </button>
          </span>
        </label>
        {debugCode ? (
          <p className="auth-hint">开发模式验证码：{debugCode}</p>
        ) : null}

        <label className="auth-field">
          <span>密码</span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="至少 8 位"
            minLength={8}
            autoComplete="new-password"
            required
          />
        </label>

        <label className="auth-field">
          <span>昵称（可选）</span>
          <input
            value={nickname}
            onChange={(event) => setNickname(event.target.value)}
            placeholder="评论时显示的名字"
          />
        </label>

        <label className="auth-field">
          <span>个人主页（可选）</span>
          <input
            value={homepage}
            onChange={(event) => setHomepage(event.target.value)}
            placeholder="https://example.com"
          />
        </label>

        <label className="auth-field">
          <span>个人介绍（可选）</span>
          <textarea
            rows={3}
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            placeholder="一句话介绍自己"
          />
        </label>

        <label className="auth-check">
          <input
            type="checkbox"
            checked={applyFriend}
            onChange={(event) => setApplyFriend(event.target.checked)}
          />
          <span>同时申请友链（需要填写个人主页）</span>
        </label>

        {error ? <p className="auth-error">{error}</p> : null}

        <button className="auth-submit" type="submit" disabled={loading}>
          {loading ? "注册中…" : "注册"}
        </button>

        <p className="auth-links">
          已有账号？<Link to="/login">去登录</Link>
        </p>
      </form>
    </div>
  );
}
