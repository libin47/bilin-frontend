import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link, useNavigate, useOutletContext } from "react-router";

import { GameTile } from "../components/game-tile";
import {
  GeoMap,
  type GeoBoundary,
  type MapRoute,
  type RegionStat,
} from "../components/geo-map";
import { SmartImage } from "../components/smart-image";
import { SocialIcon, socialHref, socialLabel } from "../components/social-icon";
import { api } from "../lib/api";
import type { components } from "../lib/schema";
import { pageMeta, rootConfig } from "../lib/seo";
import { storedTheme, themeIdFromChoice } from "../lib/theme";

type PublicHome = components["schemas"]["PublicHome"];
type HomeTheme = components["schemas"]["HomeTheme"];
type HomeInteraction = components["schemas"]["HomeInteraction"];
type SiteConfig = components["schemas"]["SiteConfig"];

async function fetchTheme(themeId: number): Promise<HomeTheme | null> {
  try {
    const { data } = await api.GET("/api/v1/home/themes/{theme_id}", {
      params: { path: { theme_id: themeId } },
    });
    return (data?.data ?? null) as HomeTheme | null;
  } catch {
    return null;
  }
}

export async function clientLoader() {
  try {
    const { data } = await api.GET("/api/v1/home");
    const home = (data?.data ?? null) as PublicHome | null;
    // 移动端只提供静态首页
    const isMobile =
      typeof window !== "undefined" && window.matchMedia("(max-width: 720px)").matches;
    let theme: HomeTheme | null = null;
    if (home && !isMobile) {
      const choice = storedTheme();
      let targetId: number | null = null;
      if (choice === "static") {
        targetId = null;
      } else if (themeIdFromChoice(choice)) {
        targetId = themeIdFromChoice(choice);
      } else if (home.mode === "image") {
        targetId = home.default_theme_id ?? null;
      }
      if (targetId) theme = await fetchTheme(targetId);
      if (!theme && choice !== "static" && home.mode === "image" && home.default_theme_id) {
        theme = await fetchTheme(home.default_theme_id);
      }
    }
    return { home, theme };
  } catch {
    return { home: null as PublicHome | null, theme: null as HomeTheme | null };
  }
}

export function meta({ matches }: { matches?: readonly { id?: string; loaderData?: unknown }[] }) {
  return pageMeta(rootConfig(matches));
}

function dateText(value?: string | null) {
  return value ? value.slice(0, 10) : "";
}

function tripDateRange(start?: string | null, end?: string | null) {
  const fmt = (value?: string | null) =>
    value ? value.slice(0, 10).replace(/-/g, ".") : "";
  if (!start && !end) return "未记时间";
  if (start && end) return `${fmt(start)} — ${fmt(end)}`;
  if (start) return `${fmt(start)} 至今`;
  return `未知 — ${fmt(end)}`;
}

function dateTimeParts(value?: string | null) {
  if (!value) return { day: "", clock: "" };
  const text = value.replace("T", " ");
  const [day = "", clock = ""] = text.split(" ");
  return { day, clock: clock.slice(0, 5) };
}

const quickIcons = {
  shuoshuo: (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="quick-icon">
      <path d="M5 5.6h14a1.4 1.4 0 0 1 1.4 1.4v8.4a1.4 1.4 0 0 1-1.4 1.4h-6.6L8 20.4v-3.6H5A1.4 1.4 0 0 1 3.6 15.4V7A1.4 1.4 0 0 1 5 5.6Z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M7.6 9.4h8.8M7.6 12.8h5.6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  ),
  collection: (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="quick-icon">
      <path d="M6 4.4h12a1 1 0 0 1 1 1v14.8l-3.4-2.4-3.6 2.4-3.6-2.4L5 20.2V5.4a1 1 0 0 1 1-1Z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M8.8 8.4h6.4M8.8 11.6h4.4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  ),
  site: (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="quick-icon">
      <circle cx="12" cy="12" r="8.4" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M3.8 12h16.4M12 3.6a13 13 0 0 1 0 16.8M12 3.6a13 13 0 0 0 0 16.8" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  ),
  about: (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="quick-icon">
      <circle cx="12" cy="12" r="8.4" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M12 10.6v5.2M12 7.6h.1" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  ),
  blog: (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="quick-icon">
      <path d="M5 19.2 4.4 15l9.3-9.3 3.9 3.9L8.3 18.9 5 19.2Z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="m13.1 6.4 3.9 3.9" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  ),
  album: (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="quick-icon">
      <rect x="3.6" y="5" width="16.8" height="14" rx="2.4" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="9" cy="10" r="1.6" fill="currentColor" />
      <path d="m5.4 17 4.5-4.4 3 2.8 3.2-3.4 3 3.2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  ),
  game: (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="quick-icon">
      <path d="M7.4 8h9.2c2.4 0 4.2 2 4.4 4.4l.3 3c.2 1.9-1.9 2.9-3.2 1.5l-1.8-1.9H7.7l-1.8 1.9C4.6 18.3 2.5 17.3 2.7 15.4l.3-3C3.2 10 5 8 7.4 8Z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M8 11.4v3M6.5 12.9h3M15.4 11.8h.1M17.4 13.8h.1" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  ),
  footprint: (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="quick-icon">
      <path d="M12 21c4-4.4 6-7.5 6-10a6 6 0 1 0-12 0c0 2.5 2 5.6 6 10Z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="12" cy="10.6" r="2.1" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  ),
  friends: (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="quick-icon">
      <circle cx="9.2" cy="9" r="3.1" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M3.6 19c.5-3 2.8-4.7 5.6-4.7S14.3 16 14.8 19" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M15.2 6.3a3 3 0 0 1 0 5.9M17.4 14.6c2 .5 3.3 2 3.6 4.4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  ),
};

const TRIP_COLORS = ["#a9741f", "#3f7d6a", "#9a4a7a"];

function StaticHome({
  home,
  config,
}: {
  home: PublicHome | null;
  config: SiteConfig | null;
}) {
  const owner = config?.owner ?? null;
  const [background, setBackground] = useState<{
    url: string;
    color?: string | null;
    lqip?: string | null;
  } | null>(null);
  const [bgLoaded, setBgLoaded] = useState(false);
  const [boundary, setBoundary] = useState<GeoBoundary | null>(null);
  const [regions, setRegions] = useState<RegionStat[]>([]);

  useEffect(() => {
    setBgLoaded(false);
    const items = (home?.backgrounds ?? []).filter(
      (item): item is typeof item & { url: string } => Boolean(item.url),
    );
    if (items.length === 0) {
      setBackground(null);
      return;
    }
    const picked = items[Math.floor(Math.random() * items.length)];
    setBackground({
      url: picked.url,
      color: picked.dominant_color,
      lqip: picked.lqip,
    });
  }, [home]);

  const trips = home?.latest_trips ?? [];
  const hasTripPoints = trips.some((trip) => (trip.footprints ?? []).length > 0);

  useEffect(() => {
    if (!hasTripPoints) return;
    let alive = true;
    api
      .GET("/api/v1/map/overview")
      .then(({ data }) => {
        if (!alive || !data?.data) return;
        const overview = data.data as {
          boundary?: GeoBoundary;
          regions?: RegionStat[];
        };
        setBoundary(overview.boundary ?? null);
        setRegions(overview.regions ?? []);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [hasTripPoints]);

  const aboutPath = config?.site?.about_default_path?.trim();
  const aboutLink = aboutPath ? `/about/${aboutPath}` : "/about";
  const quickLinks = [
    { label: "说说", icon: quickIcons.shuoshuo, to: "/shuoshuo" },
    { label: "随笔", icon: quickIcons.blog, to: "/blog" },
    { label: "相册", icon: quickIcons.album, to: "/albums" },
    { label: "游戏", icon: quickIcons.game, to: "/games" },
    { label: "足迹", icon: quickIcons.footprint, to: "/footprints" },
    { label: "关于", icon: quickIcons.about, to: aboutLink },
  ];

  const routes: MapRoute[] = trips.map((trip, index) => ({
    id: trip.id ?? `trip-${index}`,
    colorIndex: index,
    points: trip.footprints ?? [],
  }));
  const markers = trips.flatMap((trip, index) =>
    (trip.footprints ?? []).map((point) => ({
      id: point.id,
      lat: point.lat,
      lng: point.lng,
      type: point.type,
      colorIndex: index,
    })),
  );

  return (
    <div className={`home home-static${background ? " has-bg" : ""}`}>
      {background ? (
        <div
          className="home-static-bg"
          style={{ backgroundColor: background.color || undefined }}
          aria-hidden="true"
        >
          {background.lqip && !bgLoaded ? (
            <img className="home-static-bg-lqip" src={background.lqip} alt="" />
          ) : null}
          <img
            className={`home-static-bg-image${bgLoaded ? " is-loaded" : ""}`}
            src={background.url}
            alt=""
            onLoad={() => setBgLoaded(true)}
            onError={() => setBgLoaded(true)}
          />
        </div>
      ) : null}

      <section className="hero home-hero">
        <div className="hero-text">
          <p className="eyebrow">WIND WATCHER</p>
          <h1>{owner?.nickname || "守望者的麦田"}</h1>
          <p className="bio">
            {owner?.bio || "在麦田里写字、拍照、打游戏，也记录走过的路。"}
          </p>
          {owner?.socials?.length ? (
            <ul className="socials">
              {owner.socials.map((item) => {
                const href = socialHref(item.platform ?? "", item.value ?? "");
                const icon = <SocialIcon platform={item.platform ?? ""} />;
                const label = socialLabel(item.platform);
                return (
                  <li key={`${item.platform}-${item.value}`}>
                    {href ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noreferrer noopener"
                        title={`${label}：${item.value}`}
                        aria-label={label}
                        className="social-icon-link"
                      >
                        {icon}
                      </a>
                    ) : (
                      <span
                        title={`${label}：${item.value}`}
                        aria-label={label}
                        className="social-icon-link static"
                      >
                        {icon}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : null}
          {home?.motto ? <blockquote className="motto">“{home.motto}”</blockquote> : null}
          <div className="quick">
            {quickLinks.map((link) => (
              <Link key={link.label} to={link.to} className="quick-link">
                {link.icon}
                <span>{link.label}</span>
              </Link>
            ))}
          </div>
        </div>
        <div className="hero-avatar">
          {owner?.avatar_url ? (
            <img src={owner.avatar_url} alt={owner.nickname ?? "头像"} />
          ) : (
            <span>{(owner?.nickname ?? "B").slice(0, 1)}</span>
          )}
        </div>
      </section>

      <section className="home-sections">
        <article className="home-block home-panel home-shuoshuo-block">
          <header>
            <h2>
              <span className="section-icon">{quickIcons.shuoshuo}</span>
              说说
            </h2>
            <Link to="/shuoshuo">全部</Link>
          </header>
          {(home?.latest_shuoshuo ?? []).length === 0 ? (
            <p className="empty">还没有写下第一条说说。</p>
          ) : (
            <div className="home-shuoshuo-timeline">
              {(home?.latest_shuoshuo ?? []).slice(0, 5).map((item) => {
                const { day, clock } = dateTimeParts(item.created_at);
                return (
                  <Link
                    key={item.id}
                    to={`/shuoshuo?id=${item.id}`}
                    className="home-shuoshuo-item"
                  >
                    <time dateTime={item.created_at ?? undefined}>
                      <span>{day}</span>
                      {clock ? <small>{clock}</small> : null}
                    </time>
                    <p>{item.content}</p>
                  </Link>
                );
              })}
            </div>
          )}
        </article>

        <article className="home-block home-panel home-blog-block">
          <header>
            <h2>
              <span className="section-icon">{quickIcons.blog}</span>
              随笔
            </h2>
            <Link to="/blog">全部</Link>
          </header>
          {(home?.latest_blogs ?? []).length === 0 ? (
            <p className="empty">还没有写下第一篇随笔。</p>
          ) : (
            <div className="home-blog-cards">
              {(home?.latest_blogs ?? []).map((blog) => (
                <Link
                  key={blog.id}
                  to={`/blog/${blog.category_id ?? 0}/book?blog=${blog.id}`}
                  className={`home-blog-card${blog.cover_url ? " has-art" : ""}`}
                >
                  <div className="home-blog-card-body">
                    <h3>
                      {blog.title}
                      {blog.restricted ? <em className="home-badge">受限</em> : null}
                    </h3>
                    <p className="home-blog-card-meta">
                      {blog.category_name ?? "未分类"} · {dateText(blog.created_at)}
                    </p>
                    <p className="home-blog-card-summary">{blog.summary}</p>
                  </div>
                  {blog.cover_url ? (
                    <span className="home-blog-card-art" aria-hidden="true">
                      <SmartImage
                        src={blog.cover_url}
                        color={blog.cover_color}
                        lqip={blog.cover_lqip}
                        className="fill"
                      />
                    </span>
                  ) : null}
                </Link>
              ))}
            </div>
          )}
        </article>

        <article className="home-block home-panel home-album-block">
          <header>
            <h2>
              <span className="section-icon">{quickIcons.album}</span>
              相册
            </h2>
            <Link to="/albums">全部</Link>
          </header>
          {(home?.latest_volumes ?? []).length === 0 ? (
            <p className="empty">相册里还没有新的卷。</p>
          ) : (
            <div className="home-album-grid">
              {(home?.latest_volumes ?? []).slice(0, 6).map((volume) => (
                <Link
                  key={volume.id}
                  to={`/albums/${volume.album_id ?? 0}/${volume.id}`}
                  className="home-album-tile"
                >
                  <span className="home-album-art">
                    {volume.cover_url ? (
                      <SmartImage
                        src={volume.cover_url}
                        color={volume.cover_color}
                        lqip={volume.cover_lqip}
                        className="fill"
                      />
                    ) : (
                      <span>{volume.name?.slice(0, 1)}</span>
                    )}
                  </span>
                  <span className="home-album-caption">
                    <strong>{volume.name}</strong>
                    <small>
                      {volume.album_name} · {dateText(volume.updated_at)}
                    </small>
                  </span>
                </Link>
              ))}
            </div>
          )}
        </article>

        <article className="home-block home-panel home-game-block">
          <header>
            <h2>
              <span className="section-icon">{quickIcons.game}</span>
              游戏
            </h2>
            <Link to="/games">全部</Link>
          </header>
          {(home?.latest_games ?? []).length === 0 ? (
            <p className="empty">还没有封存游戏。</p>
          ) : (
            <div className="home-game-grid">
              {(home?.latest_games ?? []).slice(0, 6).map((game) => (
                <GameTile key={game.id} game={game} />
              ))}
            </div>
          )}
        </article>

        <article className="home-block home-panel home-trip-block">
          <header>
            <h2>
              <span className="section-icon">{quickIcons.footprint}</span>
              足迹
            </h2>
            <Link to="/footprints">全部</Link>
          </header>
          {trips.length === 0 ? (
            <p className="empty">还没有记录行程。</p>
          ) : (
            <>
              <div className="home-trip-list">
                {trips.map((trip, index) => (
                  <Link
                    key={trip.id}
                    to={`/trips/${trip.id}`}
                    className="home-trip-ticket"
                    style={
                      {
                        "--trip-color": TRIP_COLORS[index % 3],
                      } as CSSProperties
                    }
                  >
                    <span className="home-trip-ticket-no">Trip</span>
                    <strong className="home-trip-ticket-name">{trip.name}</strong>
                    <span className="home-trip-ticket-date">
                      {tripDateRange(trip.start_date, trip.end_date)}
                    </span>
                    <span className="home-trip-ticket-stops">
                      {trip.footprint_count} 站
                    </span>
                  </Link>
                ))}
              </div>
              <div className="home-trip-map">
                {markers.length > 0 ? (
                  <GeoMap
                    boundary={boundary}
                    regions={regions}
                    footprints={markers}
                    routes={routes}
                    compact
                  />
                ) : (
                  <p className="empty">这些行程还没有带坐标的足迹。</p>
                )}
              </div>
            </>
          )}
        </article>

        <div className="home-side-stack">
          <article className="home-block home-panel home-collection-block">
            <header>
              <h2>
                <span className="section-icon">{quickIcons.collection}</span>
                奇珍异宝
              </h2>
              <Link to="/collections">全部</Link>
            </header>
            {(home?.latest_collections ?? []).length === 0 ? (
              <p className="empty">还没有收藏。</p>
            ) : (
              <ul className="home-link-list">
                {(home?.latest_collections ?? []).slice(0, 3).map((item) => (
                  <li key={item.id}>
                    <a href={item.url} target="_blank" rel="noreferrer noopener">
                      <span className="home-link-art">
                        {item.cover_url ? (
                          <SmartImage
                            src={item.cover_url}
                            color={item.cover_color}
                            lqip={item.cover_lqip}
                            className="fill"
                            alt=""
                          />
                        ) : (
                          (item.name ?? "?").slice(0, 1)
                        )}
                      </span>
                      <span className="home-link-body">
                        <strong>{item.name}</strong>
                        {item.description ? <small>{item.description}</small> : null}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </article>

          <article className="home-block home-panel home-site-block">
            <header>
              <h2>
                <span className="section-icon">{quickIcons.site}</span>
                我的站点
              </h2>
              <Link to="/sites">全部</Link>
            </header>
            {(home?.latest_sites ?? []).length === 0 ? (
              <p className="empty">还没有站点。</p>
            ) : (
              <ul className="home-link-list">
                {(home?.latest_sites ?? []).slice(0, 3).map((item) => (
                  <li key={item.id}>
                    <a href={item.url} target="_blank" rel="noreferrer noopener">
                      <span className="home-link-art">
                        {item.cover_url ? (
                          <SmartImage
                            src={item.cover_url}
                            color={item.cover_color}
                            lqip={item.cover_lqip}
                            className="fill"
                            alt=""
                          />
                        ) : (
                          (item.name ?? "?").slice(0, 1)
                        )}
                      </span>
                      <span className="home-link-body">
                        <strong>{item.name}</strong>
                        {item.description ? <small>{item.description}</small> : null}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </article>
        </div>

        <article className="home-block home-panel home-friend-block">
          <header>
            <h2>
              <span className="section-icon">{quickIcons.friends}</span>
              朋友们
            </h2>
            <Link to="/friends">全部</Link>
          </header>
          {(home?.friends ?? []).length === 0 ? (
            <p className="empty">还没有公开的友链。</p>
          ) : (
            <ul className="home-friend-row">
              {(home?.friends ?? []).map((friend) => (
                <li key={friend.id}>
                  <a href={friend.url} target="_blank" rel="noreferrer noopener">
                    <span className="home-friend-avatar">
                      {friend.avatar_url ? (
                        <img src={friend.avatar_url} alt="" loading="lazy" />
                      ) : (
                        friend.nickname?.slice(0, 1)
                      )}
                    </span>
                    <span className="home-friend-body">
                      <span className="home-friend-name">{friend.nickname}</span>
                      {friend.description ? (
                        <span className="home-friend-desc">{friend.description}</span>
                      ) : null}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="home-block home-panel home-about-block">
          <header>
            <h2>
              <span className="section-icon">{quickIcons.about}</span>
              关于
            </h2>
            <Link to="/about">全部</Link>
          </header>
          {(home?.pages ?? []).length === 0 ? (
            <p className="empty">还没有关于页面。</p>
          ) : (
            <div className="home-about-pages">
              {(home?.pages ?? []).map((page) => (
                <Link key={page.id} to={`/about/${page.path}`} className="home-about-link">
                  <span className="home-about-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <path
                        d="M7 3.8h6.4L18 8.4v10.8a1.2 1.2 0 0 1-1.2 1.2H7A1.2 1.2 0 0 1 5.8 19.2V5A1.2 1.2 0 0 1 7 3.8Z"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M13.2 4v4.6H18M8.6 12.4h6.8M8.6 15.8h4.6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <span className="home-about-body">
                    <span className="home-about-title">{page.title}</span>
                    {page.summary?.trim() ? (
                      <span className="home-about-summary">{page.summary}</span>
                    ) : null}
                  </span>
                  <span className="home-about-arrow" aria-hidden="true">
                    →
                  </span>
                </Link>
              ))}
            </div>
          )}
        </article>
      </section>
    </div>
  );
}

type AlphaMask = {
  width: number;
  height: number;
  alpha: Uint8Array;
};

const ALPHA_MASK_MAX_SIZE = 1024;
const ALPHA_HIT_THRESHOLD = 16;
const alphaMaskCache = new Map<string, AlphaMask | null>();
const alphaMaskPending = new Map<string, Promise<AlphaMask | null>>();

function alphaMaskUrl(item: HomeInteraction) {
  return item.image_url || item.display_image_url || item.click_image_url || null;
}

function loadAlphaMask(url: string): Promise<AlphaMask | null> {
  if (alphaMaskCache.has(url)) {
    return Promise.resolve(alphaMaskCache.get(url) ?? null);
  }
  const pending = alphaMaskPending.get(url);
  if (pending) return pending;

  const promise = new Promise<AlphaMask | null>((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.onload = () => {
      try {
        const naturalWidth = image.naturalWidth;
        const naturalHeight = image.naturalHeight;
        if (!naturalWidth || !naturalHeight) {
          alphaMaskCache.set(url, null);
          resolve(null);
          return;
        }
        const ratio = Math.min(
          1,
          ALPHA_MASK_MAX_SIZE / Math.max(naturalWidth, naturalHeight),
        );
        const width = Math.max(1, Math.round(naturalWidth * ratio));
        const height = Math.max(1, Math.round(naturalHeight * ratio));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) {
          alphaMaskCache.set(url, null);
          resolve(null);
          return;
        }
        context.clearRect(0, 0, width, height);
        context.drawImage(image, 0, 0, width, height);
        const pixels = context.getImageData(0, 0, width, height).data;
        const alpha = new Uint8Array(width * height);
        for (let index = 0; index < alpha.length; index += 1) {
          alpha[index] = pixels[index * 4 + 3];
        }
        const mask = { width, height, alpha };
        alphaMaskCache.set(url, mask);
        resolve(mask);
      } catch {
        alphaMaskCache.set(url, null);
        resolve(null);
      }
    };
    image.onerror = () => {
      alphaMaskCache.set(url, null);
      resolve(null);
    };
    image.src = url;
  }).finally(() => {
    alphaMaskPending.delete(url);
  });

  alphaMaskPending.set(url, promise);
  return promise;
}

function isAlphaHit(item: HomeInteraction, rect: DOMRect, clientX: number, clientY: number) {
  const url = alphaMaskUrl(item);
  if (!url) return true;
  const mask = alphaMaskCache.get(url);
  if (!mask) return true;
  const u = (clientX - rect.left) / rect.width;
  const v = (clientY - rect.top) / rect.height;
  if (u < 0 || u > 1 || v < 0 || v > 1) return false;
  const boxAspect = rect.width / rect.height;
  const maskAspect = mask.width / mask.height;
  let imageU = u;
  let imageV = v;
  if (maskAspect > boxAspect) {
    imageU = (u - 0.5) * (boxAspect / maskAspect) + 0.5;
  } else if (maskAspect < boxAspect) {
    imageV = (v - 0.5) * (maskAspect / boxAspect) + 0.5;
  }
  if (imageU < 0 || imageU > 1 || imageV < 0 || imageV > 1) return false;
  const x = Math.min(mask.width - 1, Math.max(0, Math.floor(imageU * mask.width)));
  const y = Math.min(mask.height - 1, Math.max(0, Math.floor(imageV * mask.height)));
  return mask.alpha[y * mask.width + x] >= ALPHA_HIT_THRESHOLD;
}

function ImageBoard({
  theme,
  onPopup,
  full = false,
}: {
  theme: HomeTheme;
  onPopup: (item: HomeInteraction) => void;
  full?: boolean;
}) {
  const navigate = useNavigate();
  const [clicked, setClicked] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [bgLoaded, setBgLoaded] = useState(false);
  const timers = useRef<number[]>([]);
  const bgRef = useRef<HTMLImageElement>(null);
  const hotspotRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const interactions = theme.interactions ?? [];

  useEffect(() => {
    return () => {
      timers.current.forEach((timer) => window.clearTimeout(timer));
      timers.current = [];
    };
  }, []);

  useEffect(() => {
    const image = bgRef.current;
    if (image?.complete && image.naturalWidth > 0) {
      setBgLoaded(true);
      return;
    }
    setBgLoaded(false);
  }, [theme.board_url]);

  useEffect(() => {
    setHovered(null);
    interactions.forEach((item) => {
      const url = alphaMaskUrl(item);
      if (url) void loadAlphaMask(url);
    });
  }, [theme.id, theme.interactions]);

  function activate(item: HomeInteraction, index: number) {
    setClicked(index);
    const delay = item.delay_ms ?? 300;
    const timer = window.setTimeout(() => {
      setClicked(null);
      if (item.action === "popup") {
        onPopup(item);
        return;
      }
      if (!item.link) return;
      if (item.action === "external") {
        window.open(item.link, "_blank", "noopener,noreferrer");
      } else if (item.action === "internal") {
        navigate(item.link);
      }
    }, delay);
    timers.current.push(timer);
  }

  function findHotspotAt(clientX: number, clientY: number) {
    for (let index = interactions.length - 1; index >= 0; index -= 1) {
      const item = interactions[index];
      const button = hotspotRefs.current[index];
      if (!item || !button) continue;
      const rect = button.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (
        clientX < rect.left ||
        clientX > rect.right ||
        clientY < rect.top ||
        clientY > rect.bottom
      ) {
        continue;
      }
      if (isAlphaHit(item, rect, clientX, clientY)) return index;
    }
    return null;
  }

  function handleFramePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "touch") return;
    const next = findHotspotAt(event.clientX, event.clientY);
    setHovered((current) => (current === next ? current : next));
  }

  function handleFramePointerLeave() {
    setHovered(null);
  }

  function handleFrameClick(event: React.MouseEvent<HTMLDivElement>) {
    const index = findHotspotAt(event.clientX, event.clientY);
    if (index === null) return;
    const item = interactions[index];
    if (!item) return;
    event.stopPropagation();
    activate(item, index);
  }

  const boardColor = theme.board_color || "#191816";

  return (
    <div
      className={`image-board${full ? " image-board--full" : ""}`}
      style={{ "--board-color": boardColor } as CSSProperties}
    >
      <div
        className={`image-board-frame${hovered !== null ? " is-hotspot-hover" : ""}`}
        onPointerMove={handleFramePointerMove}
        onPointerLeave={handleFramePointerLeave}
        onClick={handleFrameClick}
      >
        {theme.board_url ? (
          <>
            {theme.board_lqip && !bgLoaded ? (
              <img
                className="image-board-lqip"
                src={theme.board_lqip}
                alt=""
                aria-hidden="true"
              />
            ) : null}
            <img
              ref={bgRef}
              className={`image-board-bg${bgLoaded ? " is-loaded" : ""}`}
              src={theme.board_url}
              alt={theme.name ?? "图片首页"}
              onLoad={() => setBgLoaded(true)}
              onError={() => setBgLoaded(true)}
            />
            {full ? (
              <>
                <span className="image-board-fade top" aria-hidden="true" />
                <span className="image-board-fade bottom" aria-hidden="true" />
              </>
            ) : null}
          </>
        ) : (
          <div className="image-board-empty">主题还没有上传底板图片</div>
        )}
        {interactions.map((item, index) => {
          const imageWidth =
            item.image_width ?? item.display_image_width ?? item.click_image_width;
          const imageHeight =
            item.image_height ?? item.display_image_height ?? item.click_image_height;
          const scale = item.scale ?? 1;
          const widthPercent =
            theme.board_width && imageWidth
              ? (imageWidth / theme.board_width) * scale * 100
              : 20 * scale;
          return (
          <button
            key={`${theme.id}-${index}`}
            ref={(node) => {
              hotspotRefs.current[index] = node;
            }}
            type="button"
            className={`hotspot${hovered === index ? " is-hovered" : ""}${
              clicked === index ? " clicked" : ""
            }`}
            style={{
              left: `${item.x ?? 50}%`,
              top: `${item.y ?? 50}%`,
              width: `${widthPercent}%`,
              aspectRatio:
                imageWidth && imageHeight ? `${imageWidth} / ${imageHeight}` : "1 / 1",
              transform: "translate(-50%, -50%)",
            }}
            onClick={(event) => {
              event.stopPropagation();
              activate(item, index);
            }}
            onFocus={() => setHovered(index)}
            onBlur={() => setHovered((current) => (current === index ? null : current))}
            aria-label={`交互点 ${index + 1}`}
          >
            {item.image_url ? (
              <SmartImage
                className="hotspot-image base-image"
                src={item.image_url}
                loading="eager"
              />
            ) : null}
            {item.display_image_url ? (
              <SmartImage
                className="hotspot-image hover-image"
                src={item.display_image_url}
              />
            ) : null}
            {item.click_image_url ? (
              <SmartImage
                className="hotspot-image click-image"
                src={item.click_image_url}
              />
            ) : null}
          </button>
          );
        })}
      </div>
    </div>
  );
}

type PopupEntry = {
  imageUrl: string | null;
  imageColor?: string | null;
  imageLqip?: string | null;
  theme: HomeTheme | null;
};

function ImageHome({ theme }: { theme: HomeTheme }) {
  const [popups, setPopups] = useState<PopupEntry[]>([]);

  useEffect(() => {
    const shell = document.querySelector(".site-shell");
    shell?.classList.add("image-home-mode");
    return () => shell?.classList.remove("image-home-mode");
  }, []);

  async function openPopup(item: HomeInteraction) {
    let nested: HomeTheme | null = null;
    const numeric = Number(item.link);
    if (item.link && Number.isInteger(numeric) && numeric > 0) {
      nested = await fetchTheme(numeric);
    }
    const chosen = item.click_image_url
      ? {
          url: item.click_image_url,
          color: item.click_image_color,
          lqip: item.click_image_lqip,
        }
      : item.display_image_url
        ? {
            url: item.display_image_url,
            color: item.display_image_color,
            lqip: item.display_image_lqip,
          }
        : {
            url: item.image_url ?? null,
            color: item.image_color,
            lqip: item.image_lqip,
          };
    setPopups((current) => [
      ...current,
      {
        imageUrl: chosen.url,
        imageColor: chosen.color,
        imageLqip: chosen.lqip,
        theme: nested,
      },
    ]);
  }

  const top = popups[popups.length - 1];

  return (
    <div className="image-home">
      <ImageBoard theme={theme} onPopup={openPopup} full />
      <p className="image-home-hint">
        {theme.name} · 把鼠标移到发光区域，点击进入
      </p>

      {top ? (
        <div className="image-popup-layer" onClick={() => setPopups([])}>
          <div className="image-popup" onClick={(event) => event.stopPropagation()}>
            {top.theme ? (
              <ImageBoard theme={top.theme} onPopup={openPopup} />
            ) : top.imageUrl ? (
              <SmartImage
                className="image-popup-image"
                src={top.imageUrl}
                color={top.imageColor}
                lqip={top.imageLqip}
                loading="eager"
              />
            ) : (
              <p className="image-popup-empty">这个交互点还没有配置弹出图片</p>
            )}
            <button
              type="button"
              className="image-popup-close"
              onClick={() => setPopups([])}
              aria-label="关闭弹窗"
            >
              ×
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function Home({
  loaderData,
}: {
  loaderData: { home: PublicHome | null; theme: HomeTheme | null };
}) {
  const { config } = useOutletContext<{ config: SiteConfig | null }>();
  const { home, theme } = loaderData;
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(max-width: 720px)").matches,
  );

  useEffect(() => {
    const query = window.matchMedia("(max-width: 720px)");
    const sync = () => setIsMobile(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  return !isMobile && theme ? (
    <ImageHome theme={theme} />
  ) : (
    <StaticHome home={home} config={config} />
  );
}
