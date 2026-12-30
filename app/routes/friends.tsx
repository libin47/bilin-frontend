import { useState } from "react";
import { Link } from "react-router";

import { api } from "../lib/api";
import type { components } from "../lib/schema";
import { pageMeta, rootConfig } from "../lib/seo";

type Friend = components["schemas"]["Friend"];
type Me = components["schemas"]["User"];

export async function clientLoader() {
  const [friends, me] = await Promise.all([
    api.GET("/api/v1/friends"),
    api.GET("/api/v1/auth/me"),
  ]);
  return {
    friends: (friends.data?.data ?? []) as Friend[],
    me: me.error ? null : ((me.data?.data ?? null) as Me | null),
  };
}

export function meta({ matches }: { matches?: readonly { id?: string; loaderData?: unknown }[] }) {
  return pageMeta(rootConfig(matches), {
    title: "朋友们",
    description: "一路同行的朋友们。",
  });
}

function initialOf(name?: string | null) {
  return (name || "友").slice(0, 1);
}

function displayUrl(url: string) {
  return url.replace(/^https?:\/\//, "");
}

export default function FriendsPage({
  loaderData,
}: {
  loaderData: { friends: Friend[]; me: Me | null };
}) {
  const { friends, me } = loaderData;
  const [open, setOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [form, setForm] = useState({
    nickname: me?.nickname ?? "",
    url: me?.homepage ?? "",
    avatar_url: "",
    email: me?.email ?? "",
    description: "",
  });

  function update(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setError("");
    try {
      const { error: failure } = await api.POST("/api/v1/friends/apply", {
        body: {
          nickname: form.nickname.trim(),
          url: form.url.trim(),
          avatar_url: form.avatar_url.trim() || null,
          email: form.email.trim() || null,
          description: form.description.trim() || null,
        },
      });
      if (failure) {
        setError((failure as { message?: string }).message ?? "提交失败");
        return;
      }
      setSubmitted(true);
    } catch {
      setError("网络异常，请稍后再试");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="friends-page">
      <header className="page-head">
        <p className="eyebrow">FRIENDS</p>
        <h1>朋友们</h1>
        <button
          type="button"
          className="friend-apply-btn"
          onClick={() => {
            setOpen(true);
            setSubmitted(false);
            setError("");
          }}
        >
          申请友链
        </button>
      </header>

      {friends.length === 0 ? (
        <p className="empty">还没有公开的友链。</p>
      ) : (
        <ul className="friend-grid">
          {friends.map((friend) => (
            <li key={friend.id}>
              <a
                className="friend-card"
                href={friend.url}
                target="_blank"
                rel="noreferrer noopener"
              >
                <span className="friend-avatar">
                  {friend.avatar_url ? (
                    <img src={friend.avatar_url} alt="" loading="lazy" />
                  ) : (
                    initialOf(friend.nickname)
                  )}
                </span>
                <span className="friend-body">
                  <strong>{friend.nickname}</strong>
                  <span className="friend-url">{displayUrl(friend.url)}</span>
                  {friend.description ? (
                    <span className="friend-desc">{friend.description}</span>
                  ) : null}
                </span>
                <span className="friend-arrow" aria-hidden="true">
                  ↗
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}

      {open ? (
        <div className="friend-modal-backdrop" role="dialog" aria-modal="true">
          <div className="friend-modal">
            <button
              type="button"
              className="friend-modal-close"
              onClick={() => setOpen(false)}
              aria-label="关闭"
            >
              ×
            </button>
            {submitted ? (
              <div className="friend-success">
                <p className="eyebrow">LETTER SENT</p>
                <h2>申请已寄出</h2>
                <p>等主人读过之后，友链会出现在这一页。可以先回去逛逛。</p>
                <button type="button" className="auth-submit" onClick={() => setOpen(false)}>
                  好的
                </button>
              </div>
            ) : (
              <form className="friend-form" onSubmit={submit}>
                <p className="eyebrow">FRIEND LINK</p>
                <h2>写一封友链申请</h2>
                {!me ? (
                  <p className="friend-register-hint">
                    还没有账号？<Link to="/register">注册一个</Link>
                    ，登录后个人资料里的昵称与主页会自动带入申请表单。
                  </p>
                ) : null}
                <label className="auth-field">
                  <span>昵称</span>
                  <input
                    value={form.nickname}
                    onChange={(event) => update("nickname", event.target.value)}
                    placeholder="你的站点昵称"
                    required
                  />
                </label>
                <label className="auth-field">
                  <span>站点地址</span>
                  <input
                    value={form.url}
                    onChange={(event) => update("url", event.target.value)}
                    placeholder="https://example.com"
                    required
                  />
                </label>
                <label className="auth-field">
                  <span>头像地址（可选）</span>
                  <input
                    value={form.avatar_url}
                    onChange={(event) => update("avatar_url", event.target.value)}
                    placeholder="https://example.com/avatar.png"
                  />
                </label>
                <label className="auth-field">
                  <span>邮箱（可选）</span>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(event) => update("email", event.target.value)}
                    placeholder="you@example.com"
                  />
                </label>
                <label className="auth-field">
                  <span>一句话介绍（可选）</span>
                  <textarea
                    rows={3}
                    value={form.description}
                    onChange={(event) => update("description", event.target.value)}
                    placeholder="你的站点写些什么"
                  />
                </label>

                {error ? <p className="auth-error">{error}</p> : null}

                <button className="auth-submit" type="submit" disabled={sending}>
                  {sending ? "寄出中…" : "寄出申请"}
                </button>
              </form>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
