import { useEffect, useRef, useState } from "react";
import {
  isRouteErrorResponse,
  Link,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLocation,
  useNavigate,
  useRevalidator,
} from "react-router";

import type { Route } from "./+types/root";
import { GlobalSearch } from "./components/global-search";
import { SiteLoader } from "./components/site-loader";
import { api } from "./lib/api";
import type { components } from "./lib/schema";
import { storedTheme, THEME_STORAGE_KEY } from "./lib/theme";
import "./app.css";

export type SiteConfig = components["schemas"]["SiteConfig"];
type PageListItem = components["schemas"]["PageListItem"];
type User = components["schemas"]["User"];
type BlogCategory = components["schemas"]["BlogCategory"];
type BlogMeta = components["schemas"]["BlogMeta"];
type Album = components["schemas"]["Album"];
type VolumeBrief = components["schemas"]["VolumeBrief"];
type ThemeBrief = components["schemas"]["HomeThemeBrief"];
type TripBrief = components["schemas"]["TripBrief"];
type FootprintBrief = {
  id?: number;
  title?: string | null;
  tile_name?: string | null;
  city?: string;
};

export async function clientLoader() {
  try {
    const [
      configResult,
      pagesResult,
      meResult,
      categoriesResult,
      albumsResult,
      volumeResult,
      blogResult,
      footprintResult,
      tripResult,
    ] = await Promise.all([
      api.GET("/api/v1/site/config"),
      api.GET("/api/v1/pages"),
      api.GET("/api/v1/auth/me"),
      api.GET("/api/v1/blog/categories"),
      api.GET("/api/v1/albums"),
      api.GET("/api/v1/volumes/latest"),
      api.GET("/api/v1/blogs", { params: { query: { page: 1, page_size: 1 } } }),
      api.GET("/api/v1/footprints", { params: { query: { page: 1, page_size: 1 } } }),
      api.GET("/api/v1/trips", { params: { query: { page: 1, page_size: 1 } } }),
    ]);
    const latestVolume = (volumeResult.data?.data?.volume ?? null) as VolumeBrief | null;
    const latestBlog =
      ((blogResult.data?.data?.items ?? [])[0] as BlogMeta | undefined) ?? null;
    const latestFootprint =
      ((footprintResult.data?.data?.items ?? [])[0] as FootprintBrief | undefined) ??
      null;
    const latestTrip =
      ((tripResult.data?.data?.items ?? [])[0] as TripBrief | undefined) ?? null;
    return {
      config: (configResult.data?.data ?? null) as SiteConfig | null,
      pages: (pagesResult.data?.data ?? []) as PageListItem[],
      user: meResult.error ? null : ((meResult.data?.data ?? null) as User | null),
      categories: (categoriesResult.data?.data ?? []) as BlogCategory[],
      albums: (albumsResult.data?.data ?? []) as Album[],
      latestVolume,
      latestBlog,
      latestFootprint,
      latestTrip,
    };
  } catch {
    return {
      config: null as SiteConfig | null,
      pages: [] as PageListItem[],
      user: null as User | null,
      categories: [] as BlogCategory[],
      albums: [] as Album[],
      latestVolume: null as VolumeBrief | null,
      latestBlog: null as BlogMeta | null,
      latestFootprint: null as FootprintBrief | null,
      latestTrip: null as TripBrief | null,
    };
  }
}

export function HydrateFallback() {
  return <SiteLoader />;
}

export function links() {
  return [
    {
      rel: "icon",
      href: "/favicon.svg",
      type: "image/svg+xml",
    },
  ];
}

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

function NavDrop({
  label,
  align = "left",
  className,
  to,
  children,
}: {
  label: React.ReactNode;
  align?: "left" | "right";
  className?: string;
  to?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);

  function close() {
    setOpen(false);
    const active = document.activeElement;
    if (active instanceof HTMLElement && wrapper.current?.contains(active)) {
      active.blur();
    }
  }

  return (
    <div
      ref={wrapper}
      className={`nav-drop${align === "left" ? " nav-drop-left" : ""}${
        className ? ` ${className}` : ""
      }${open ? " open" : ""}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null;
        if (!next || !wrapper.current?.contains(next)) setOpen(false);
      }}
      onClick={(event) => {
        const target = event.target as HTMLElement | null;
        if (target?.closest(".nav-drop-list a, .nav-drop-list button")) close();
      }}
    >
      {to ? (
        <Link
          to={to}
          className="nav-item nav-link nav-trigger"
          aria-expanded={open}
        >
          {label}
        </Link>
      ) : (
        <button
          type="button"
          className="nav-item nav-link nav-trigger"
          aria-expanded={open}
        >
          {label}
        </button>
      )}
      <div className="nav-drop-list">{children}</div>
    </div>
  );
}

function aboutTarget(config: SiteConfig | null) {
  const path = config?.site.about_default_path?.trim();
  return path ? `/about/${path}` : "/about";
}

function NavBlog({
  categories,
  latestBlog,
}: {
  categories: BlogCategory[];
  latestBlog: BlogMeta | null;
}) {
  return (
    <NavDrop label="随笔" to="/blog">
      {latestBlog ? (
        <Link to={`/blog/${latestBlog.category_id ?? 0}/book?blog=${latestBlog.id}`}>
          最新随笔
        </Link>
      ) : (
        <span className="nav-drop-disabled">最新随笔</span>
      )}
      <Link to="/blog/timeline">时间线</Link>
      <Link to="/blog">随笔书架</Link>
      {categories.length > 0 ? <div className="nav-drop-divider" /> : null}
      {categories.map((category) => (
        <Link key={category.id} to={`/blog/${category.id}/book`}>
          {category.name}
        </Link>
      ))}
    </NavDrop>
  );
}

function NavAlbum({
  albums,
  latestVolume,
}: {
  albums: Album[];
  latestVolume: VolumeBrief | null;
}) {
  return (
    <NavDrop label="相册" to="/albums">
      {latestVolume ? (
        <Link to={`/albums/${latestVolume.album_id}/${latestVolume.id}`}>
          最新卷 · {latestVolume.name}
        </Link>
      ) : (
        <span className="nav-drop-disabled">最新卷</span>
      )}
      <Link to="/albums">相册总览</Link>
      {albums.length > 0 ? <div className="nav-drop-divider" /> : null}
      {albums.map((album) => (
        <Link key={album.id} to={`/albums/${album.id}`}>
          {album.name}
        </Link>
      ))}
    </NavDrop>
  );
}

function NavFootprint({
  latestFootprint,
  latestTrip,
}: {
  latestFootprint: FootprintBrief | null;
  latestTrip: TripBrief | null;
}) {
  const footprintName =
    latestFootprint?.title ||
    latestFootprint?.tile_name ||
    latestFootprint?.city ||
    "最新足迹";
  return (
    <NavDrop label="足迹" to="/footprints">
      {latestFootprint?.id ? (
        <Link to={`/footprints/${latestFootprint.id}`}>最新足迹 · {footprintName}</Link>
      ) : (
        <span className="nav-drop-disabled">最新足迹</span>
      )}
      {latestTrip?.id ? (
        <Link to={`/trips/${latestTrip.id}`}>最新行程 · {latestTrip.name}</Link>
      ) : (
        <span className="nav-drop-disabled">最新行程</span>
      )}
      <Link to="/footprints">足迹总览</Link>
    </NavDrop>
  );
}

function formatVersion(value?: string | null) {
  const text = value?.trim();
  if (!text) return "未知";
  return /^v/i.test(text) ? text : `v${text}`;
}

function versionText(apiVersion?: string | null) {
  return `前端 ${formatVersion(__APP_VERSION__)} · API ${formatVersion(apiVersion)}`;
}

function NavMore({ about, version }: { about: string; version: string }) {
  return (
    <NavDrop label="更多">
      <Link to={about}>关于</Link>
      <Link to="/collections">收藏</Link>
      <Link to="/sites">站点</Link>
      <Link to="/friends">友链</Link>
      <Link to="/time-machine">时光机</Link>
      <div className="nav-drop-divider" />
      <div className="nav-drop-version" aria-label="版本信息">
        {version}
      </div>
    </NavDrop>
  );
}

const themeIcon = (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="nav-icon">
    <circle cx="12" cy="12" r="4.4" fill="none" stroke="currentColor" strokeWidth="1.7" />
    <path
      d="M12 2.6v2.2M12 19.2v2.2M4.2 4.2l1.6 1.6M18.2 18.2l1.6 1.6M2.6 12h2.2M19.2 12h2.2M4.2 19.8l1.6-1.6M18.2 5.8l1.6-1.6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
    />
  </svg>
);

function applyTheme(value: string) {
  window.localStorage.setItem(THEME_STORAGE_KEY, value);
  window.location.href = "/";
}

async function logoutAndReload() {
  try {
    await api.POST("/api/v1/auth/logout");
  } finally {
    window.location.href = "/";
  }
}

function NavTheme({ themes }: { themes: ThemeBrief[] }) {
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    setCurrent(storedTheme());
  }, []);

  return (
    <NavDrop label={themeIcon} align="right" className="nav-theme">
      <div className="nav-drop-note">首页主题</div>
      <button
        type="button"
        className={current === "static" ? "active" : ""}
        onClick={() => applyTheme("static")}
      >
        静态首页
      </button>
      {themes.length > 0 ? <div className="nav-drop-divider" /> : null}
      {themes.map((theme) => (
        <button
          key={theme.id}
          type="button"
          className={current === `theme:${theme.id}` ? "active" : ""}
          onClick={() => applyTheme(`theme:${theme.id}`)}
        >
          {theme.name}
          {theme.is_default ? "（默认）" : ""}
        </button>
      ))}
    </NavDrop>
  );
}

const searchIcon = (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="nav-icon">
    <circle cx="11" cy="11" r="6.4" fill="none" stroke="currentColor" strokeWidth="1.8" />
    <path d="m16 16 4.4 4.4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

const menuIcon = (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="nav-icon">
    <path
      d="M4 7.2h16M4 12h16M4 16.8h16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);

// 移动端：没有悬停，主题切换改为点击展开；移动端仅提供静态首页
function MobileThemeMenu() {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    setCurrent(storedTheme());
  }, []);

  return (
    <div className="mobile-theme">
      <button
        type="button"
        className="mobile-icon-btn"
        aria-label="切换首页主题"
        aria-expanded={open}
        onClick={() => {
          setCurrent(storedTheme());
          setOpen((value) => !value);
        }}
      >
        {themeIcon}
      </button>
      {open ? (
        <div className="mobile-theme-layer" onClick={() => setOpen(false)}>
          <div className="mobile-theme-panel" onClick={(event) => event.stopPropagation()}>
            <div className="nav-drop-note">首页主题</div>
            <button
              type="button"
              className={current === "static" ? "active" : ""}
              onClick={() => applyTheme("static")}
            >
              静态首页
            </button>
            <p className="mobile-theme-note">移动端仅提供静态首页</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function NavUserMenu({ user }: { user: User }) {
  const revalidator = useRevalidator();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await api.POST("/api/v1/auth/logout");
      await revalidator.revalidate();
      navigate("/");
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <NavDrop
      label={
        <>
          {user.avatar_url ? (
            <img className="nav-user-avatar" src={user.avatar_url} alt="" />
          ) : (
            <span className="nav-user-badge">
              {(user.nickname ?? "我").slice(0, 1)}
            </span>
          )}
          <span className="nav-user-name">{user.nickname}</span>
        </>
      }
      align="right"
      className="nav-user-menu"
    >
      <div className="nav-drop-note">
        {user.email}
        {user.status === "approved" ? " · 已审核" : user.status === "pending" ? " · 待审核" : ""}
      </div>
      <Link to="/me">个人中心</Link>
      <Link to="/me#profile">修改信息</Link>
      <Link to="/me#password">修改密码</Link>
      {user.status === "approved" ? <Link to="/friends">申请友链</Link> : null}
      <div className="nav-drop-divider" />
      <button type="button" onClick={logout} disabled={loggingOut}>
        {loggingOut ? "退出中…" : "退出登录"}
      </button>
    </NavDrop>
  );
}

function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="search-overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="search-dialog" onClick={(event) => event.stopPropagation()}>
        <header>
          <p className="eyebrow">SEARCH</p>
          <button type="button" className="search-close" onClick={onClose} aria-label="关闭搜索">
            ×
          </button>
        </header>
        <GlobalSearch autoFocus onNavigate={onClose} />
      </div>
    </div>
  );
}

export default function App({ loaderData }: Route.ComponentProps) {
  const config = loaderData?.config ?? null;
  const glowRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const [loaderLeaving, setLoaderLeaving] = useState(true);

  useEffect(() => {
    if (!loaderLeaving) return;
    const timer = window.setTimeout(() => setLoaderLeaving(false), 1400);
    return () => window.clearTimeout(timer);
  }, [loaderLeaving]);
  const onGames =
    location.pathname === "/games" || location.pathname.startsWith("/games/");
  const onShuoshuo =
    location.pathname === "/shuoshuo" || location.pathname.startsWith("/shuoshuo/");
  const onAlbums =
    location.pathname === "/albums" || location.pathname.startsWith("/albums/");
  const onFootprints =
    location.pathname === "/footprints" ||
    location.pathname.startsWith("/footprints/") ||
    location.pathname === "/trips" ||
    location.pathname.startsWith("/trips/");

  useEffect(() => {
    if (!onGames) return;
    function handlePointer(event: PointerEvent) {
      if (event.pointerType === "touch") return;
      const node = glowRef.current;
      if (!node) return;
      node.style.setProperty("--mx", `${event.clientX}px`);
      node.style.setProperty("--my", `${event.clientY}px`);
    }
    window.addEventListener("pointermove", handlePointer);
    return () => window.removeEventListener("pointermove", handlePointer);
  }, [onGames]);
  const user = loaderData?.user ?? null;
  const categories = loaderData?.categories ?? [];
  const albums = (loaderData?.albums ?? []).filter(
    (album) => !album.is_system && album.name !== "系统相册",
  );
  const latestVolume = loaderData?.latestVolume ?? null;
  const latestBlog = loaderData?.latestBlog ?? null;
  const latestFootprint = loaderData?.latestFootprint ?? null;
  const latestTrip = loaderData?.latestTrip ?? null;
  const aboutLink = aboutTarget(config);
  const version = versionText(config?.api_version);
  const themes = (config?.home?.themes ?? []) as unknown as ThemeBrief[];
  const title = config?.site.front_title || "守望者的麦田";
  const iconHref = config?.site.icon_url || config?.site.logo_url || "/favicon.svg";
  const year = new Date().getFullYear();
  const copyright = config?.site.copyright?.trim() || `© ${year} ${title}`;
  const policeRecord = config?.site.police_record?.trim() ?? "";
  const policeDigits = policeRecord.replace(/\D/g, "");
  const policeHref = policeDigits
    ? `https://beian.mps.gov.cn/#/query/webSearch?code=${policeDigits}`
    : "https://beian.mps.gov.cn/";
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const existing = document.querySelector('link[rel="icon"]');
    const link =
      (existing as HTMLLinkElement | null) ?? document.createElement("link");
    link.rel = "icon";
    link.href = iconHref;
    link.dataset.siteIcon = "true";
    if (!existing) document.head.appendChild(link);
  }, [iconHref]);

  useEffect(() => {
    const path = location.pathname;
    if (!path || path.startsWith("/api")) return;
    void api
      .POST("/api/v1/visits", { body: { path } })
      .catch(() => undefined);
  }, [location.pathname]);

  const isHome = location.pathname === "/";
  const isEssay =
    location.pathname === "/blog" ||
    location.pathname.startsWith("/blog/") ||
    location.pathname === "/timeline";

  return (
    <div
      className={`site-shell${isHome ? " on-home" : ""}${isEssay ? " on-essay" : ""}${onShuoshuo ? " on-shuoshuo" : ""}${onGames ? " on-games" : ""}${onAlbums ? " on-albums" : ""}${onFootprints ? " on-footprints" : ""}`}
    >
      {loaderLeaving ? (
        <SiteLoader leaving onDone={() => setLoaderLeaving(false)} />
      ) : null}
      {onGames ? (
        <div className="games-backdrop" aria-hidden="true">
          <div className="games-grid" />
          <div className="games-glow" ref={glowRef} />
          <div className="games-scan-beam" />
          <div className="games-scanlines" />
        </div>
      ) : null}
      <header className="site-header">
        <div className="nav-left">
          <Link to="/" className="brand">
            {config?.site.logo_url ? (
              <img src={config.site.logo_url} alt="" className="brand-logo" />
            ) : null}
            <span>{title}</span>
          </Link>
          <NavTheme themes={themes} />
        </div>

        <nav className="site-nav" aria-label="内容导航">
          <Link className="nav-item nav-link" to="/shuoshuo">
            说说
          </Link>
          <NavBlog categories={categories} latestBlog={latestBlog} />
          <NavAlbum albums={albums} latestVolume={latestVolume} />
          <NavFootprint
            latestFootprint={latestFootprint}
            latestTrip={latestTrip}
          />
          <Link className="nav-item nav-link" to="/games">
            游戏
          </Link>
          <NavMore about={aboutLink} version={version} />
          {user ? (
            <NavUserMenu user={user} />
          ) : (
            <Link className="nav-item nav-link" to="/login">
              登录
            </Link>
          )}
        </nav>

        <div className="nav-right">
          <button
            type="button"
            className="nav-icon-btn"
            title="搜索"
            aria-label="搜索"
            onClick={() => setSearchOpen(true)}
          >
            {searchIcon}
          </button>
        </div>
      </header>

      <header className="mobile-header">
        <div className="mobile-bar">
          <Link to="/" className="brand mobile-brand">
            {config?.site.logo_url ? (
              <img src={config.site.logo_url} alt="" className="brand-logo" />
            ) : null}
            <span>{title}</span>
          </Link>
          <MobileThemeMenu />
          <button
            type="button"
            className="mobile-icon-btn"
            aria-label="搜索"
            onClick={() => setSearchOpen(true)}
          >
            {searchIcon}
          </button>
          <button
            type="button"
            className="mobile-icon-btn mobile-menu-btn"
            aria-label="展开导航"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >
            {menuIcon}
          </button>
        </div>
      </header>

      {menuOpen ? (
        <div
          className="mobile-drawer-layer"
          role="dialog"
          aria-modal="true"
          onClick={() => setMenuOpen(false)}
        >
          <nav
            className="mobile-drawer"
            aria-label="站点导航"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mobile-drawer-head">
              <span>导航</span>
              <button
                type="button"
                className="mobile-drawer-close"
                onClick={() => setMenuOpen(false)}
                aria-label="收起导航"
              >
                ×
              </button>
            </div>
            <div className="mobile-drawer-body">
              <Link className="mobile-drawer-primary" to="/shuoshuo">
                说说
              </Link>

              <div className="mobile-drawer-group">
                <Link className="mobile-drawer-primary" to="/blog">
                  随笔
                </Link>
                <div className="mobile-drawer-sub">
                  {latestBlog ? (
                    <Link to={`/blog/${latestBlog.category_id ?? 0}/book?blog=${latestBlog.id}`}>
                      最新随笔
                    </Link>
                  ) : null}
                  <Link to="/blog/timeline">时间线</Link>
                  <Link to="/blog">随笔书架</Link>
                </div>
              </div>

              <div className="mobile-drawer-group">
                <Link className="mobile-drawer-primary" to="/albums">
                  相册
                </Link>
                <div className="mobile-drawer-sub">
                  {latestVolume ? (
                    <Link to={`/albums/${latestVolume.album_id}/${latestVolume.id}`}>
                      最新卷 · {latestVolume.name}
                    </Link>
                  ) : null}
                  <Link to="/albums">相册总览</Link>
                </div>
              </div>

              <div className="mobile-drawer-group">
                <Link className="mobile-drawer-primary" to="/footprints">
                  足迹
                </Link>
                <div className="mobile-drawer-sub">
                  {latestFootprint?.id ? (
                    <Link to={`/footprints/${latestFootprint.id}`}>
                      最新足迹 ·{" "}
                      {latestFootprint.title ||
                        latestFootprint.tile_name ||
                        latestFootprint.city ||
                        "查看"}
                    </Link>
                  ) : null}
                  {latestTrip?.id ? (
                    <Link to={`/trips/${latestTrip.id}`}>
                      最新行程 · {latestTrip.name}
                    </Link>
                  ) : null}
                  <Link to="/footprints">足迹总览</Link>
                </div>
              </div>

              <Link className="mobile-drawer-primary" to="/games">
                游戏
              </Link>

              <div className="mobile-drawer-group">
                <span className="mobile-drawer-primary is-static">更多</span>
                <div className="mobile-drawer-sub">
                  <Link to={aboutLink}>关于</Link>
                  <Link to="/collections">收藏</Link>
                  <Link to="/sites">站点</Link>
                  <Link to="/friends">友链</Link>
                  <Link to="/time-machine">时光机</Link>
                </div>
                <div className="mobile-drawer-version" aria-label="版本信息">
                  {version}
                </div>
              </div>

              {user ? (
                <div className="mobile-drawer-group">
                  <span className="mobile-drawer-primary is-static">
                    {user.nickname || "个人中心"}
                  </span>
                  <div className="mobile-drawer-sub">
                    <Link to="/me">个人中心</Link>
                    <Link to="/me#profile">修改信息</Link>
                    <Link to="/me#password">修改密码</Link>
                    {user.status === "approved" ? <Link to="/friends">申请友链</Link> : null}
                  </div>
                  <button
                    type="button"
                    className="mobile-drawer-logout"
                    onClick={() => void logoutAndReload()}
                  >
                    退出登录
                  </button>
                </div>
              ) : (
                <Link className="mobile-drawer-primary" to="/login">
                  登录
                </Link>
              )}
            </div>
          </nav>
        </div>
      ) : null}

      <main className="site-main">
        <Outlet context={{ config }} />
      </main>

      <footer className="site-footer">
        <p className="footer-copy">{copyright}</p>
        {config?.site.icp || policeRecord ? (
          <p className="footer-links">
            {config?.site.icp ? (
              <a href="https://beian.miit.gov.cn/" target="_blank" rel="noreferrer noopener">
                {config.site.icp}
              </a>
            ) : null}
            {config?.site.icp && policeRecord ? <span className="footer-dot">·</span> : null}
            {policeRecord ? (
              <a href={policeHref} target="_blank" rel="noreferrer noopener">
                {policeRecord}
              </a>
            ) : null}
          </p>
        ) : null}
      </footer>

      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const isNotFound = isRouteErrorResponse(error) && error.status === 404;
  const title = isNotFound ? "页面走丢了" : "页面暂时无法打开";
  const rawMessage = error instanceof Error ? error.message : "";
  const description = isNotFound
    ? "你访问的地址不存在，或者内容已经移动。可以回到首页，或去随笔里继续逛逛。"
    : /failed to fetch|network|load failed/i.test(rawMessage)
      ? "网络连接似乎不太稳定，请检查网络后重试。"
      : rawMessage || "发生了未知错误，请稍后再试。";
  return (
    <div className="site-shell error-shell">
      <main className="state error-state">
        <div className="error-card">
          <p className="eyebrow">{isNotFound ? "404 NOT FOUND" : "ERROR"}</p>
          {isNotFound ? (
            <div className="error-code" aria-hidden="true">
              404
            </div>
          ) : null}
          <h1>{title}</h1>
          <p>{description}</p>
          <div className="error-actions">
            <Link className="error-primary" to="/">
              回到首页
            </Link>
            <Link to="/blog">浏览随笔</Link>
            <Link to="/albums">看看相册</Link>
          </div>
        </div>
      </main>
    </div>
  );
}
