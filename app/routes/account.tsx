import { useEffect, useRef, useState } from "react";
import {
  Link,
  redirect,
  useLocation,
  useNavigate,
  useRevalidator,
} from "react-router";

import { api } from "../lib/api";
import type { components } from "../lib/schema";
import { pageMeta, rootConfig } from "../lib/seo";

type User = components["schemas"]["User"];

const STATUS_TEXT: Record<string, string> = {
  pending: "待审核",
  approved: "已审核通过",
  rejected: "未通过审核",
  disabled: "已停用",
};

const STATUS_NOTE: Record<string, string> = {
  pending: "账号正在等待主人审核；审核通过后可上传头像并解锁完整阅读权限。",
  approved: "账号已通过审核，可以使用头像、评论与完整阅读权限。",
  rejected: "注册申请未通过，如有疑问可以联系主人。",
  disabled: "账号已停用，如有疑问可以联系主人。",
};

export async function clientLoader() {
  const { data, error } = await api.GET("/api/v1/auth/me");
  if (error || !data?.data) {
    throw redirect("/login?next=%2Fme");
  }
  return { user: data.data as User };
}

export function meta({ matches }: { matches?: readonly { id?: string; loaderData?: unknown }[] }) {
  return pageMeta(rootConfig(matches), {
    title: "个人中心",
    publicPage: false,
  });
}

export default function AccountPage({
  loaderData,
}: {
  loaderData: { user: User };
}) {
  const { user: initialUser } = loaderData;
  const navigate = useNavigate();
  const location = useLocation();
  const revalidator = useRevalidator();
  const fileInput = useRef<HTMLInputElement>(null);

  const [user, setUser] = useState<User>(initialUser);
  const [nickname, setNickname] = useState(initialUser.nickname ?? "");
  const [bio, setBio] = useState(initialUser.bio ?? "");
  const [homepage, setHomepage] = useState(initialUser.homepage ?? "");
  const [profileError, setProfileError] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const [toast, setToast] = useState("");
  const toastTimer = useRef<number | null>(null);

  const status = user.status ?? "pending";
  const canEditAvatar = status === "approved";

  useEffect(() => {
    setUser(initialUser);
    setNickname(initialUser.nickname ?? "");
    setBio(initialUser.bio ?? "");
    setHomepage(initialUser.homepage ?? "");
  }, [initialUser]);

  useEffect(() => {
    if (!location.hash) return;
    const timer = window.setTimeout(() => {
      document
        .querySelector(location.hash)
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [location.hash]);

  useEffect(
    () => () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  function notify(message: string) {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 2600);
  }

  function applyUser(next: User) {
    setUser(next);
    setNickname(next.nickname ?? "");
    setBio(next.bio ?? "");
    setHomepage(next.homepage ?? "");
  }

  async function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    if (profileSaving) return;
    setProfileSaving(true);
    setProfileError("");
    try {
      const { data, error } = await api.PATCH("/api/v1/auth/me", {
        body: {
          nickname: nickname.trim() || undefined,
          bio: bio.trim() || null,
          homepage: homepage.trim() || null,
        },
      });
      if (error || !data?.data) {
        setProfileError((error as { message?: string })?.message ?? "保存失败");
        return;
      }
      applyUser(data.data as User);
      await revalidator.revalidate();
      notify("资料已保存");
    } catch {
      setProfileError("网络异常，请稍后再试");
    } finally {
      setProfileSaving(false);
    }
  }

  async function uploadAvatar(file: File) {
    if (avatarUploading) return;
    if (!/^image\//.test(file.type)) {
      setProfileError("请选择图片文件");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setProfileError("头像图片不能超过 5MB");
      return;
    }
    setAvatarUploading(true);
    setProfileError("");
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("purpose", "avatar");
      const base = import.meta.env.VITE_API_BASE_URL ?? "";
      const response = await fetch(`${base}/api/v1/images/upload`, {
        method: "POST",
        body: form,
        credentials: "include",
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || payload?.code !== 0 || !payload?.data?.hash) {
        setProfileError(payload?.message ?? "头像上传失败");
        return;
      }
      const { data, error } = await api.PATCH("/api/v1/auth/me", {
        body: { avatar_hash: payload.data.hash as string },
      });
      if (error || !data?.data) {
        setProfileError((error as { message?: string })?.message ?? "头像保存失败");
        return;
      }
      applyUser(data.data as User);
      await revalidator.revalidate();
      notify("头像已更新");
    } catch {
      setProfileError("网络异常，头像上传失败");
    } finally {
      setAvatarUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function removeAvatar() {
    if (avatarUploading) return;
    setAvatarUploading(true);
    setProfileError("");
    try {
      const { data, error } = await api.PATCH("/api/v1/auth/me", {
        body: { avatar_hash: null },
      });
      if (error || !data?.data) {
        setProfileError((error as { message?: string })?.message ?? "移除头像失败");
        return;
      }
      applyUser(data.data as User);
      await revalidator.revalidate();
      notify("头像已移除");
    } catch {
      setProfileError("网络异常，请稍后再试");
    } finally {
      setAvatarUploading(false);
    }
  }

  async function changePassword(event: React.FormEvent) {
    event.preventDefault();
    if (passwordSaving) return;
    setPasswordError("");
    if (newPassword.length < 8) {
      setPasswordError("新密码至少 8 位");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("两次输入的新密码不一致");
      return;
    }
    setPasswordSaving(true);
    try {
      const { error } = await api.POST("/api/v1/auth/password/change", {
        body: { old_password: oldPassword, new_password: newPassword },
      });
      if (error) {
        setPasswordError((error as { message?: string })?.message ?? "修改失败");
        return;
      }
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      notify("密码已修改，当前会话保持登录");
    } catch {
      setPasswordError("网络异常，请稍后再试");
    } finally {
      setPasswordSaving(false);
    }
  }

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await api.POST("/api/v1/auth/logout");
      await revalidator.revalidate();
      navigate("/");
    } catch {
      setLoggingOut(false);
    }
  }

  return (
    <div className="account-page">
      <header className="page-head">
        <p className="eyebrow">ACCOUNT</p>
        <h1>个人中心</h1>
      </header>

      <section className="account-status" aria-label="账号状态">
        <div>
          <strong>{user.nickname || user.email}</strong>
          <span>{user.email}</span>
        </div>
        <span className={`account-status-badge ${status}`}>
          {STATUS_TEXT[status] ?? status}
        </span>
        <p>{STATUS_NOTE[status] ?? "账号状态未知。"}</p>
      </section>

      <section className="account-card" id="profile">
        <div className="account-card-head">
          <h2>修改资料</h2>
        </div>

        <div className="account-avatar-row">
          <span className="account-avatar">
            {user.avatar_url ? (
              <img src={user.avatar_url} alt="当前头像" />
            ) : (
              <span>{(user.nickname || user.email || "我").slice(0, 1)}</span>
            )}
          </span>
          <div className="account-avatar-actions">
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void uploadAvatar(file);
              }}
            />
            <button
              type="button"
              className="auth-submit account-btn"
              disabled={!canEditAvatar || avatarUploading}
              onClick={() => fileInput.current?.click()}
            >
              {avatarUploading ? "处理中…" : user.avatar_url ? "更换头像" : "上传头像"}
            </button>
            {user.avatar_url ? (
              <button
                type="button"
                className="account-btn ghost"
                disabled={!canEditAvatar || avatarUploading}
                onClick={removeAvatar}
              >
                移除头像
              </button>
            ) : null}
            {!canEditAvatar ? (
              <p className="auth-hint">账号审核通过后才能上传头像。</p>
            ) : (
              <p className="auth-hint">支持 JPG / PNG / WebP，不超过 5MB。</p>
            )}
          </div>
        </div>

        <form className="account-form" onSubmit={saveProfile}>
          <label className="auth-field">
            <span>邮箱（不可修改）</span>
            <input value={user.email ?? ""} readOnly disabled />
          </label>
          <label className="auth-field">
            <span>昵称</span>
            <input
              value={nickname}
              onChange={(event) => setNickname(event.target.value)}
              placeholder="展示在导航和评论中的名字"
              maxLength={32}
            />
          </label>
          <label className="auth-field">
            <span>个人主页</span>
            <input
              value={homepage}
              onChange={(event) => setHomepage(event.target.value)}
              placeholder="https://example.com"
              type="url"
            />
          </label>
          <label className="auth-field">
            <span>个人介绍</span>
            <textarea
              rows={3}
              value={bio}
              onChange={(event) => setBio(event.target.value)}
              placeholder="一句话介绍自己"
            />
          </label>
          {profileError ? <p className="auth-error">{profileError}</p> : null}
          <button className="auth-submit account-submit" type="submit" disabled={profileSaving}>
            {profileSaving ? "保存中…" : "保存资料"}
          </button>
        </form>
      </section>

      <section className="account-card" id="password">
        <div className="account-card-head">
          <h2>修改密码</h2>
        </div>
        <form className="account-form" onSubmit={changePassword}>
          <label className="auth-field">
            <span>当前密码</span>
            <input
              type="password"
              value={oldPassword}
              onChange={(event) => setOldPassword(event.target.value)}
              autoComplete="current-password"
              placeholder="输入当前密码"
              required
            />
          </label>
          <label className="auth-field">
            <span>新密码</span>
            <input
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              autoComplete="new-password"
              placeholder="至少 8 位"
              minLength={8}
              required
            />
          </label>
          <label className="auth-field">
            <span>确认新密码</span>
            <input
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              autoComplete="new-password"
              placeholder="再输入一次新密码"
              minLength={8}
              required
            />
          </label>
          {passwordError ? <p className="auth-error">{passwordError}</p> : null}
          <button className="auth-submit account-submit" type="submit" disabled={passwordSaving}>
            {passwordSaving ? "修改中…" : "修改密码"}
          </button>
        </form>
      </section>

      <section className="account-card account-logout">
        <div className="account-card-head">
          <h2>退出与帮助</h2>
          <p>
            忘记密码可以在 <Link to="/reset-password">重置密码</Link> 页面通过邮箱重置。
          </p>
        </div>
        <button
          type="button"
          className="account-btn danger"
          onClick={logout}
          disabled={loggingOut}
        >
          {loggingOut ? "退出中…" : "退出登录"}
        </button>
      </section>

      {toast ? (
        <p className="account-toast" role="status">
          {toast}
        </p>
      ) : null}
    </div>
  );
}
