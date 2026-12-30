import { Link, useOutletContext } from "react-router";

import { GameTile } from "../components/game-tile";
import { api } from "../lib/api";
import type { components } from "../lib/schema";
import { pageMeta, rootConfig } from "../lib/seo";

type Game = components["schemas"]["GameBrief"];
type GameTag = components["schemas"]["GameTag"];
type SiteConfig = components["schemas"]["SiteConfig"];

const GAME_PAGE_SIZE = 12;
const FETCH_PAGE_SIZE = 100;
const FALLBACK_DESC = "正在玩的排在前面，其余按封存时间、启程时间倒序陈列。";
const GAME_STATUSES = ["unfinished", "playing", "wishlist", "completed"] as const;
type GameStatus = (typeof GAME_STATUSES)[number];

type GameQuery = {
  tag?: string;
  status?: GameStatus;
  excludeSpecial?: boolean;
};

async function fetchGamePages(
  query: GameQuery,
): Promise<{ items: Game[]; total: number }> {
  const items: Game[] = [];
  let page = 1;
  for (;;) {
    const { data } = await api.GET("/api/v1/games", {
      params: {
        query: {
          tag: query.tag,
          status: query.status,
          exclude_special: query.excludeSpecial,
          page,
          page_size: FETCH_PAGE_SIZE,
        },
      },
    });
    const payload = data?.data;
    const batch = (payload?.items ?? []) as Game[];
    items.push(...batch);
    const total = payload?.total ?? 0;
    if (batch.length === 0 || items.length >= total) {
      return { items, total };
    }
    page += 1;
  }
}

async function fetchGamePage(
  query: GameQuery & { page: number },
): Promise<{ items: Game[]; total: number }> {
  const { data } = await api.GET("/api/v1/games", {
    params: {
      query: {
        tag: query.tag,
        status: query.status,
        exclude_special: query.excludeSpecial,
        page: query.page,
        page_size: GAME_PAGE_SIZE,
      },
    },
  });
  const payload = data?.data;
  return {
    items: (payload?.items ?? []) as Game[],
    total: payload?.total ?? 0,
  };
}

export async function clientLoader({ request }: { request: Request }) {
  const url = new URL(request.url);
  const view = url.searchParams.get("view") === "timeline" ? "timeline" : "list";
  const tag = view === "list" ? url.searchParams.get("tag") ?? "" : "";
  const statusRaw = view === "list" ? url.searchParams.get("status") ?? "" : "";
  const status = (GAME_STATUSES as readonly string[]).includes(statusRaw)
    ? (statusRaw as GameStatus)
    : undefined;
  const pageRaw = Number(url.searchParams.get("page") ?? "1");
  const page =
    Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;

  const tagPromise = api.GET("/api/v1/games/tags");

  if (view === "timeline") {
    const [allGames, tagResult] = await Promise.all([
      fetchGamePages({}),
      tagPromise,
    ]);
    return {
      games: allGames.items,
      playingGames: allGames.items.filter((game) => game.status === "playing"),
      wishlistGames: allGames.items.filter((game) => game.status === "wishlist"),
      tags: (tagResult.data?.data?.items ?? []) as GameTag[],
      tag: "",
      status: "",
      page: 1,
      view,
      total: allGames.total,
      listTotal: allGames.total,
    };
  }

  if (status) {
    const [pageResult, tagResult] = await Promise.all([
      fetchGamePage({ tag: tag || undefined, status, page }),
      tagPromise,
    ]);
    return {
      games: pageResult.items,
      playingGames: [] as Game[],
      wishlistGames: [] as Game[],
      tags: (tagResult.data?.data?.items ?? []) as GameTag[],
      tag,
      status: statusRaw,
      page,
      view,
      total: pageResult.total,
      listTotal: pageResult.total,
    };
  }

  const [playing, wishlist, mainPage, tagResult] = await Promise.all([
    fetchGamePages({ tag: tag || undefined, status: "playing" }),
    fetchGamePages({ tag: tag || undefined, status: "wishlist" }),
    fetchGamePage({
      tag: tag || undefined,
      excludeSpecial: true,
      page,
    }),
    tagPromise,
  ]);
  return {
    games: mainPage.items,
    playingGames: playing.items,
    wishlistGames: wishlist.items,
    tags: (tagResult.data?.data?.items ?? []) as GameTag[],
    tag,
    status: statusRaw,
    page,
    view,
    total: mainPage.total + playing.total + wishlist.total,
    listTotal: mainPage.total,
  };
}

export function meta({ matches }: { matches?: readonly { id?: string; loaderData?: unknown }[] }) {
  return pageMeta(rootConfig(matches), {
    title: "游戏",
    description: "玩过的游戏与留下的评测。",
  });
}

function filterLink(tag: string, status: string, page = 1) {
  const params = new URLSearchParams();
  if (tag) params.set("tag", tag);
  if (status) params.set("status", status);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return `/games${query ? `?${query}` : ""}`;
}

function monthKey(value?: string | null) {
  if (!value) return "";
  const matched = value.slice(0, 7);
  return /^\d{4}-\d{2}$/.test(matched) ? matched : "";
}

function monthLabel(key: string) {
  return key.replace("-", ".");
}

export default function GamesPage({
  loaderData,
}: {
  loaderData: {
    games: Game[];
    playingGames: Game[];
    wishlistGames: Game[];
    tags: GameTag[];
    tag: string;
    status: string;
    page: number;
    view: string;
    total: number;
    listTotal: number;
  };
}) {
  const {
    games,
    playingGames,
    wishlistGames,
    tags,
    tag,
    status,
    page,
    view,
    total,
    listTotal,
  } = loaderData;
  const { config } = useOutletContext<{ config: SiteConfig | null }>();
  const desc = config?.site?.game_gallery_desc?.trim() || FALLBACK_DESC;

  const showPlayingSection = view === "list" && status === "" && playingGames.length > 0;
  const showWishlistSection = view === "list" && status === "" && wishlistGames.length > 0;
  const listGames = games;
  const totalPages = Math.max(1, Math.ceil(listTotal / GAME_PAGE_SIZE));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const pageGames = listGames;

  const statusFilters: { value: string; label: string }[] = [
    { value: "playing", label: "游戏中" },
    { value: "wishlist", label: "想玩" },
    { value: "completed", label: "已通关" },
    { value: "unfinished", label: "弃坑" },
  ];

  const timelineMonths: { key: string; games: Game[] }[] = [];
  if (view === "timeline") {
    const buckets = new Map<string, Game[]>();
    for (const game of games) {
      if (game.status === "playing" || game.status === "wishlist") continue;
      const key = monthKey(game.sealed_at);
      if (!key) continue;
      const bucket = buckets.get(key) ?? [];
      bucket.push(game);
      buckets.set(key, bucket);
    }
    for (const key of [...buckets.keys()].sort((a, b) => b.localeCompare(a))) {
      timelineMonths.push({ key, games: buckets.get(key) ?? [] });
    }
  }

  return (
    <div className="game-gallery">
      <header className="page-head game-gallery-head">
        <p className="eyebrow">GAME ARCHIVE</p>
        <h1>
          <span className="glitch" data-text="游戏展">
            游戏展
          </span>
        </h1>
        <p className="page-desc">{desc}</p>
        <div className="game-hud">
          <span className="cyber-chip">SYS.ONLINE</span>
          <span className="cyber-chip">LIB {total} TITLES</span>
          <span className="cyber-chip magenta">
            PLAYING {playingGames.length.toString().padStart(2, "0")}
          </span>
        </div>
      </header>

      <div className="game-view-switch" role="tablist" aria-label="游戏视图切换">
        <Link
          to="/games"
          className={`game-view-tab${view === "list" ? " active" : ""}`}
          role="tab"
          aria-selected={view === "list"}
        >
          默认视图
        </Link>
        <Link
          to="/games?view=timeline"
          className={`game-view-tab${view === "timeline" ? " active" : ""}`}
          role="tab"
          aria-selected={view === "timeline"}
        >
          时间轴视图
        </Link>
      </div>

      {view === "list" ? (
        <>
      <div className="game-filter-rows">
        <div className="game-filters game-tag-filters">
          <span className="game-filter-label">标签</span>
          <Link
            to={filterLink("", status)}
            className={`game-chip${tag ? "" : " active"}`}
          >
            全部
          </Link>
          {tags.map((item) => (
            <Link
              key={item.tag}
              to={filterLink(item.tag ?? "", status)}
              className={`game-chip${tag === item.tag ? " active" : ""}`}
            >
              {item.tag}
              <span>{item.count}</span>
            </Link>
          ))}
        </div>
        <div className="game-filters game-status-filters">
          <span className="game-filter-label">状态</span>
          {statusFilters.map((item) => (
            <Link
              key={item.value}
              to={filterLink(tag, status === item.value ? "" : item.value)}
              className={`game-chip${status === item.value ? " active" : ""}`}
            >
              {status === item.value ? "取消筛选" : `仅看${item.label}`}
            </Link>
          ))}
        </div>
      </div>

      {showPlayingSection ? (
        <section className="game-collection game-playing">
          <header className="game-collection-head">
            <p className="eyebrow">NOW PLAYING</p>
            <h2>
              <span className="glitch" data-text="正在游玩">
                正在游玩
              </span>
            </h2>
            <span className="game-collection-count">
              {playingGames.length} 款进行中
            </span>
          </header>
          <div className="game-grid">
            {playingGames.map((game) => (
              <GameTile key={game.id} game={game} showPeriod />
            ))}
          </div>
        </section>
      ) : null}

      {showWishlistSection ? (
        <section className="game-collection game-wishlist">
          <header className="game-collection-head">
            <p className="eyebrow">WISHLIST</p>
            <h2>
              <span className="glitch glitch-alt" data-text="想玩">
                想玩
              </span>
            </h2>
            <span className="game-collection-count">
              {wishlistGames.length} 款想玩
            </span>
          </header>
          <div className="game-grid">
            {wishlistGames.map((game) => (
              <GameTile key={game.id} game={game} />
            ))}
          </div>
        </section>
      ) : null}

      <section className="game-collection">
        <header className="game-collection-head">
          <p className="eyebrow">ARCHIVE LIST</p>
          <h2>
            <span className="glitch glitch-alt" data-text="游戏列表">
              游戏列表
            </span>
          </h2>
          <span className="game-collection-count">共 {listTotal} 款</span>
        </header>
        {listGames.length === 0 ? (
          <p className="empty">这个筛选下还没有游戏。</p>
        ) : (
          <div className="game-grid">
            {pageGames.map((game) => (
              <GameTile key={game.id} game={game} showPeriod />
            ))}
          </div>
        )}
      </section>

      {totalPages > 1 ? (
        <nav className="pager" aria-label="游戏分页">
          {currentPage > 1 ? (
            <Link
              className="pager-link"
              to={filterLink(tag, status, currentPage - 1)}
              rel="prev"
            >
              上一页
            </Link>
          ) : (
            <span className="pager-link disabled" aria-disabled="true">
              上一页
            </span>
          )}
          <span className="pager-info">
            第 {currentPage} / {totalPages} 页 · 共 {listTotal} 条
          </span>
          {currentPage < totalPages ? (
            <Link
              className="pager-link"
              to={filterLink(tag, status, currentPage + 1)}
              rel="next"
            >
              下一页
            </Link>
          ) : (
            <span className="pager-link disabled" aria-disabled="true">
              下一页
            </span>
          )}
        </nav>
      ) : null}
        </>
      ) : (
        <section className="game-timeline" aria-label="游戏时间轴">
          {playingGames.length === 0 && timelineMonths.length === 0 ? (
            <p className="empty">还没有游戏记录。</p>
          ) : (
            <div className="game-timeline-rail">
              <div className="game-timeline-row game-timeline-now">
                <div className="game-timeline-node">
                  <span className="game-timeline-dot" aria-hidden="true" />
                  <strong>现在</strong>
                  <small>正在游玩</small>
                </div>
                <div className="game-timeline-content">
                  {playingGames.length === 0 ? (
                    <p className="empty">此刻没有正在游玩的游戏。</p>
                  ) : (
                    <div className="game-grid">
                      {playingGames.map((game) => (
                        <GameTile key={game.id} game={game} showPeriod />
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {timelineMonths.map((month) => (
                <div key={month.key} className="game-timeline-row">
                  <div className="game-timeline-node">
                    <span className="game-timeline-dot" aria-hidden="true" />
                    <strong>{monthLabel(month.key)}</strong>
                    <small>{month.games.length} 款封存</small>
                  </div>
                  <div className="game-timeline-content">
                    <div className="game-grid">
                      {month.games.map((game) => (
                        <GameTile key={game.id} game={game} showPeriod />
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
