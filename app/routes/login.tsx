import { useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useOutletContext,
  useRevalidator,
} from "react-router";

import { AuthBackground } from "../components/auth-bg";
import { api } from "../lib/api";
import type { components } from "../lib/schema";
import { pageMeta, rootConfig } from "../lib/seo";

type SiteConfig = components["schemas"]["SiteConfig"];

export function meta({ matches }: { matches?: readonly { id?: string; loaderData?: unknown }[] }) {
  return pageMeta(rootConfig(matches), { title: "登录", publicPage: false });
}

function resolveNext(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/";
  if (/^\/(login|register|reset-password)(?:$|[/?#])/.test(raw)) return "/";
  return raw;
}

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const revalidator = useRevalidator();
  const { config } = useOutletContext<{ config: SiteConfig | null }>();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const next = resolveNext(new URLSearchParams(location.search).get("next"));
  const guestBg = config?.login_backgrounds?.guest ?? null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const { error: failure } = await api.POST("/api/v1/auth/login", {
        body: { email: email.trim(), password },
      });
      if (failure) {
        setError((failure as { message?: string }).message ?? "登录失败，请检查邮箱与密码");
        return;
      }
      await revalidator.revalidate();
      navigate(next, { replace: true });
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
        <p className="eyebrow">LOGIN</p>
        <h1>登录</h1>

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
          <span>密码</span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="密码"
            autoComplete="current-password"
            required
          />
        </label>

        {error ? <p className="auth-error">{error}</p> : null}

        <button className="auth-submit" type="submit" disabled={loading}>
          {loading ? "登录中…" : "登录"}
        </button>

        <p className="auth-links">
          <Link to="/register">注册</Link>
          <span>·</span>
          <Link to="/reset-password">忘记密码</Link>
        </p>
      </form>
    </div>
  );
}
