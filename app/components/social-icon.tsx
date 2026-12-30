import type { ReactNode } from "react";

const GLYPHS: Record<string, ReactNode> = {
  qq: (
    <>
      <ellipse cx="12" cy="14.6" rx="6.2" ry="6.4" />
      <circle cx="12" cy="7.4" r="3.9" />
      <circle cx="10.3" cy="7.1" r="0.9" fill="var(--panel)" stroke="none" />
      <circle cx="13.7" cy="7.1" r="0.9" fill="var(--panel)" stroke="none" />
      <path d="M8.6 18.4c-.9 1.3-1.7 2-.9 2.5.7.4 1.9-.4 2.7-1.1M15.4 18.4c.9 1.3 1.7 2 .9 2.5-.7.4-1.9-.4-2.7-1.1" />
    </>
  ),
  wechat: (
    <>
      <path d="M9.6 4.4c3.6 0 6.4 2.3 6.4 5.2 0 2.9-2.8 5.2-6.4 5.2-.7 0-1.4-.1-2-.3L5 15.6l.7-2.3C4.6 12.3 4 11 4 9.6c0-2.9 2.6-5.2 5.6-5.2Z" />
      <path d="M14.4 9.4c3.1 0 5.6 2.1 5.6 4.7 0 1.2-.6 2.3-1.6 3.2l.6 2.1-2.3-1c-.5.1-1.1.2-1.7.2-3.1 0-5.6-2.1-5.6-4.7" />
      <circle cx="8" cy="9.2" r="0.9" fill="var(--panel)" stroke="none" />
      <circle cx="11.6" cy="9.2" r="0.9" fill="var(--panel)" stroke="none" />
      <circle cx="13.4" cy="13.9" r="0.8" fill="var(--panel)" stroke="none" />
      <circle cx="16.4" cy="13.9" r="0.8" fill="var(--panel)" stroke="none" />
    </>
  ),
  weibo: (
    <>
      <path d="M10.2 19c-3.6 0-6.4-1.8-6.4-4.1 0-1.3.9-2.7 2.4-3.9 2-1.6 4.3-2.4 5.2-1.6.4.3.4.9.2 1.6-.1.4.4.5.8.5 2.4.4 4 1.6 4 3.4 0 2.3-2.8 4.1-6.2 4.1Z" />
      <circle cx="10.4" cy="14.6" r="2.6" fill="var(--panel)" stroke="none" />
      <circle cx="10.4" cy="14.6" r="1.1" />
      <path d="M15.6 6.2c1.6-.3 3.2.7 3.4 2.4M15.2 3.6c2.4-.4 4.9 1.1 5.2 3.6" />
    </>
  ),
  douyin: (
    <>
      <path d="M13.6 3.4c.5 2 1.9 3.3 4 3.5v2.7c-1.6 0-3-.5-4.1-1.4v6.1c0 4-3.2 6.3-6.2 6.3-2.4 0-4.4-1.6-4.4-3.9 0-2.5 2.2-4.5 5.2-4.5.4 0 .7 0 1 .1v3c-.3-.1-.7-.2-1-.2-1.2 0-2.1.7-2.1 1.7 0 1 .8 1.7 1.9 1.7 1.4 0 2.6-.9 2.6-2.9V3.4Z" />
    </>
  ),
  steam: (
    <>
      <circle cx="12" cy="12" r="8.4" />
      <circle cx="14.8" cy="9.2" r="2.6" fill="var(--panel)" stroke="none" />
      <circle cx="14.8" cy="9.2" r="1.2" />
      <circle cx="8.8" cy="14.8" r="1.6" fill="var(--panel)" stroke="none" />
      <path d="M3.9 14.2 7.5 15.7M8.8 14.8l3.4-3.4" />
    </>
  ),
  github: (
    <>
      <path d="M15.2 20v-2.3c0-.8-.3-1.4-.7-1.7 2.3-.3 4.1-1.2 4.1-4.4 0-1-.3-1.9-.9-2.5.1-.3.4-1.2-.1-2.4 0 0-.9-.3-2.9 1.1a9.6 9.6 0 0 0-5.2 0C6.6 6.4 5.7 6.7 5.7 6.7c-.5 1.2-.2 2.1-.1 2.4-.6.6-.9 1.5-.9 2.5 0 3.2 1.8 4.1 4.1 4.4-.4.3-.7.9-.7 1.7V20" />
      <path d="M9.1 17.6c-1 .4-1.8.1-2.4-.9" />
    </>
  ),
  bilibili: (
    <>
      <rect x="3.4" y="7.2" width="17.2" height="11.4" rx="3" />
      <path d="m7 4.4 2.6 2.6M17 4.4l-2.6 2.6M8.4 11.4v2.4M15.6 11.4v2.4" />
    </>
  ),
  twitter: (
    <>
      <path d="M20 6.4a6 6 0 0 1-1.7.5 3 3 0 0 0 1.3-1.7 6 6 0 0 1-1.9.8A3 3 0 0 0 12.6 9c0 .2 0 .5.1.7A8.5 8.5 0 0 1 6.5 6.6a3 3 0 0 0 .9 4 3 3 0 0 1-1.4-.4 3 3 0 0 0 2.4 3 3 3 0 0 1-1.4.1 3 3 0 0 0 2.8 2.1A6 6 0 0 1 5 17a8.4 8.4 0 0 0 4.6 1.3c5.5 0 8.6-4.6 8.6-8.6v-.4A6 6 0 0 0 20 6.4Z" />
    </>
  ),
  telegram: (
    <>
      <path d="M4 11.4 19.4 5c.7-.3 1.3.2 1.1 1l-2.6 12c-.2.8-.8 1-1.4.6l-3.8-2.8-1.9 1.9c-.3.3-.6.4-.9.4l.4-3.5 6.6-5.9c.3-.3 0-.5-.4-.2l-8 5-3.4-1.1c-.8-.2-.8-.8-.1-1Z" />
    </>
  ),
  zhihu: (
    <>
      <path d="M5 4.6h14v3.2H5zM6.4 9.4h11.2M8 9.4v10l4-3.4 4 3.4v-10" />
    </>
  ),
  email: (
    <>
      <rect x="3.2" y="6" width="17.6" height="12" rx="2.4" />
      <path d="m4.4 7.6 7.6 5.6 7.6-5.6" />
    </>
  ),
  website: (
    <>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M3.6 12h16.8M12 3.6c2.4 2.3 3.6 5.2 3.6 8.4s-1.2 6.1-3.6 8.4c-2.4-2.3-3.6-5.2-3.6-8.4S9.6 5.9 12 3.6Z" />
    </>
  ),
};

const LABELS: Record<string, string> = {
  qq: "QQ",
  wechat: "微信",
  weibo: "微博",
  douyin: "抖音",
  steam: "Steam",
  github: "GitHub",
  bilibili: "哔哩哔哩",
  twitter: "X",
  x: "X",
  telegram: "Telegram",
  zhihu: "知乎",
  xiaohongshu: "小红书",
  email: "邮箱",
  website: "个人主页",
};

export function socialLabel(platform?: string | null) {
  if (!platform) return "社交账号";
  return LABELS[platform] ?? platform;
}

export function socialHref(platform: string, value: string): string | null {
  const text = value.trim();
  if (!text) return null;
  if (/^https?:\/\//i.test(text)) return text;
  switch (platform) {
    case "email":
      return `mailto:${text}`;
    case "qq":
      return /^\d+$/.test(text) ? `https://user.qzone.qq.com/${text}` : null;
    case "weibo":
      return `https://weibo.com/${text.replace(/^@/, "")}`;
    case "douyin":
      return `https://www.douyin.com/user/${text}`;
    case "steam":
      return `https://steamcommunity.com/id/${text}`;
    case "github":
      return `https://github.com/${text}`;
    case "bilibili":
      return `https://space.bilibili.com/${text}`;
    case "zhihu":
      return `https://www.zhihu.com/people/${text}`;
    default:
      return null;
  }
}

export function SocialIcon({ platform }: { platform: string }) {
  const glyph = GLYPHS[platform] ?? GLYPHS.website;
  return (
    <svg
      viewBox="0 0 24 24"
      className="social-icon"
      role="img"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {glyph}
    </svg>
  );
}
