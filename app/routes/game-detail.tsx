import { useRef, useState } from "react";
import { Link } from "react-router";

import { CommentSection } from "../components/comment-section";
import { GameTile, gamePeriod } from "../components/game-tile";
import { SmartImage } from "../components/smart-image";
import { api } from "../lib/api";
import { Markdown } from "../lib/markdown";
import type { components } from "../lib/schema";
import { pageMeta, rootConfig, summarize } from "../lib/seo";

type GameDetail = components["schemas"]["GameDetail"];
type GameBrief = components["schemas"]["GameBrief"];
type ScoreItem = components["schemas"]["ScoreItem"];

async function fetchAllGames(): Promise<GameBrief[]> {
  const items: GameBrief[] = [];
  let page = 1;
  for (;;) {
    const { data } = await api.GET("/api/v1/games", {
      params: { query: { page, page_size: 100 } },
    });
    const payload = data?.data;
    const batch = (payload?.items ?? []) as GameBrief[];
    items.push(...batch);
    const total = payload?.total ?? 0;
    if (batch.length === 0 || items.length >= total) break;
    page += 1;
  }
  return items;
}

export async function clientLoader({
  params,
}: {
  params: Record<string, string | undefined>;
}) {
  const gameId = Number(params.gameId);
  const [detailResult, allGames] = await Promise.all([
    api.GET("/api/v1/games/{game_id}", {
      params: { path: { game_id: gameId } },
    }),
    fetchAllGames().catch(() => [] as GameBrief[]),
  ]);
  if (detailResult.error || !detailResult.data?.data) {
    throw new Response("游戏不存在", { status: 404 });
  }
  return {
    game: detailResult.data.data as GameDetail,
    allGames,
  };
}

export function meta({
  loaderData,
  matches,
}: {
  loaderData?: { game: GameDetail };
  matches?: readonly { id?: string; loaderData?: unknown }[];
}) {
  const game = loaderData?.game;
  const name = game?.name;
  return pageMeta(rootConfig(matches), {
    title: name ? `${name} · 游戏` : "游戏",
    description: summarize(game?.review_md) || (game?.review_title || ""),
  });
}

function statusText(game?: GameBrief | GameDetail | null) {
  if (game?.status === "playing") return "游戏中";
  if (game?.status === "wishlist") return "想玩";
  if (game?.completed) return "已通关";
  return "弃坑";
}

function statusClass(game?: GameBrief | GameDetail | null) {
  if (game?.status === "playing") return "playing";
  if (game?.status === "wishlist") return "wishlist";
  return game?.completed ? "done" : "unfinished";
}

function playtime(game?: GameBrief | GameDetail | null) {
  const hours =
    game?.playtime_hours ?? ((game?.playtime_minutes ?? 0) || 0) / 60;
  if (!hours || hours <= 0) return "未记录";
  const rounded = Math.round(hours * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} 小时`;
}

function ScoreRing({ score }: { score: number }) {
  const value = Math.max(0, Math.min(100, score ?? 0));
  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="game-score-ring" aria-label={`综合评分 ${value} 分`}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <defs>
          <linearGradient id="gameScoreRingGradient" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#00b8e6" />
            <stop offset="100%" stopColor="#ff2d95" />
          </linearGradient>
        </defs>
        <circle cx="60" cy="60" r={radius} className="game-score-ring-track" />
        <circle
          cx="60"
          cy="60"
          r={radius}
          className="game-score-ring-fill"
          stroke="url(#gameScoreRingGradient)"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - value / 100)}
          transform="rotate(-90 60 60)"
        />
      </svg>
      <div className="game-score-ring-value">
        <strong>{value}</strong>
        <span>综合评分</span>
      </div>
    </div>
  );
}

function radarPoint(cx: number, cy: number, radius: number, index: number, total: number) {
  const angle = (Math.PI * 2 * index) / total - Math.PI / 2;
  return {
    x: cx + radius * Math.cos(angle),
    y: cy + radius * Math.sin(angle),
  };
}

function ScoreRadar({ items }: { items: ScoreItem[] }) {
  const radarRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [tip, setTip] = useState<{
    index: number;
    x: number;
    y: number;
    below: boolean;
  } | null>(null);
  const active = tip?.index ?? null;
  const total = items.length;

  if (total < 3) {
    return (
      <div className="game-score-fallback">
        {items.map((item) => (
          <div key={item.name} className="game-score-fallback-row">
            <span>
              {item.name} <strong>{item.score}</strong>
            </span>
            {item.comment ? <p>{item.comment}</p> : null}
          </div>
        ))}
      </div>
    );
  }

  const cx = 140;
  const cy = 140;
  const radius = 84;
  const levels = [20, 40, 60, 80, 100];
  const dataPoints = items.map((item, index) => {
    const score = Math.max(0, Math.min(100, item.score ?? 0));
    return radarPoint(cx, cy, (score / 100) * radius, index, total);
  });
  const activeItem = active !== null ? items[active] : null;

  function showTip(index: number, event: React.MouseEvent) {
    const wrap = radarRef.current;
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    const rawX = event.clientX - rect.left;
    const rawY = event.clientY - rect.top;
    const limit = Math.max(88, rect.width - 88);
    const x = Math.min(Math.max(rawX, Math.min(88, rect.width / 2)), limit);
    setTip({ index, x, y: rawY, below: rawY < 96 });
  }

  function showTipAtPoint(index: number, point: { x: number; y: number }) {
    const wrap = radarRef.current;
    const svg = svgRef.current;
    if (!wrap || !svg) return;
    const wrapRect = wrap.getBoundingClientRect();
    const svgRect = svg.getBoundingClientRect();
    const rawX = svgRect.left - wrapRect.left + (point.x / 280) * svgRect.width;
    const rawY = svgRect.top - wrapRect.top + (point.y / 280) * svgRect.height;
    const limit = Math.max(88, wrapRect.width - 88);
    const x = Math.min(Math.max(rawX, Math.min(88, wrapRect.width / 2)), limit);
    setTip({ index, x, y: rawY, below: rawY < 96 });
  }

  return (
    <div className="game-radar" ref={radarRef}>
      <svg
        ref={svgRef}
        viewBox="0 0 280 280"
        className="game-radar-svg"
        role="img"
        aria-label="分项评分雷达图"
      >
        <defs>
          <linearGradient id="gameRadarFill" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#00b8e6" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#ff2d95" stopOpacity="0.38" />
          </linearGradient>
        </defs>
        {levels.map((level) => {
          const points = items
            .map((_, index) => {
              const point = radarPoint(cx, cy, (radius * level) / 100, index, total);
              return `${point.x},${point.y}`;
            })
            .join(" ");
          return <polygon key={level} points={points} className="game-radar-grid" />;
        })}
        {items.map((_, index) => {
          const point = radarPoint(cx, cy, radius, index, total);
          return (
            <line
              key={index}
              x1={cx}
              y1={cy}
              x2={point.x}
              y2={point.y}
              className="game-radar-axis"
            />
          );
        })}
        <polygon
          points={dataPoints.map((point) => `${point.x},${point.y}`).join(" ")}
          fill="url(#gameRadarFill)"
          className="game-radar-area"
        />
        {items.map((item, index) => {
          const point = dataPoints[index];
          const labelPoint = radarPoint(cx, cy, radius + 24, index, total);
          const anchor =
            Math.abs(labelPoint.x - cx) < 8 ? "middle" : labelPoint.x > cx ? "start" : "end";
          const isActive = active === index;
          return (
            <g
              key={item.name ?? index}
              className={`game-radar-node${isActive ? " is-active" : ""}`}
              tabIndex={0}
              onMouseEnter={(event) => showTip(index, event)}
              onMouseMove={(event) => showTip(index, event)}
              onMouseLeave={() => setTip(null)}
              onFocus={() => showTipAtPoint(index, point)}
              onBlur={() => setTip(null)}
            >
              <circle cx={point.x} cy={point.y} r={isActive ? 5 : 3.5} className="game-radar-dot" />
              <circle cx={point.x} cy={point.y} r={14} className="game-radar-hit" />
              <text
                x={labelPoint.x}
                y={labelPoint.y}
                textAnchor={anchor}
                dominantBaseline="middle"
                className="game-radar-label"
              >
                {item.name}
              </text>
            </g>
          );
        })}
      </svg>
      {tip && activeItem ? (
        <div
          className={`game-radar-tip${tip.below ? " is-below" : ""}`}
          style={{ left: `${tip.x}px`, top: `${tip.y}px` }}
          role="tooltip"
        >
          <strong>
            {activeItem.name} · {activeItem.score} 分
          </strong>
          <span>{activeItem.comment || "暂无描述"}</span>
        </div>
      ) : null}
    </div>
  );
}

export default function GameDetailPage({
  loaderData,
}: {
  loaderData: { game: GameDetail; allGames: GameBrief[] };
}) {
  const { game, allGames } = loaderData;
  const scoreItems = game.score_items ?? [];
  const gameIndex = allGames.findIndex((item) => item.id === game.id);
  const prevGames =
    gameIndex > 0 ? allGames.slice(Math.max(0, gameIndex - 3), gameIndex) : [];
  const nextGames =
    gameIndex >= 0 ? allGames.slice(gameIndex + 1, gameIndex + 4) : [];
  const nearbySlots: (GameBrief | GameDetail | null)[] = [
    ...Array.from({ length: Math.max(0, 3 - prevGames.length) }, () => null),
    ...prevGames,
    game,
    ...nextGames,
    ...Array.from({ length: Math.max(0, 3 - nextGames.length) }, () => null),
  ];
  const currentSlot = nearbySlots.findIndex((item) => item?.id === game.id);
  const banner = game.banner_url ?? game.cover_url ?? "";
  const bannerColor = game.banner_url
    ? game.banner_color
    : game.cover_color;
  const bannerLqip = game.banner_url ? game.banner_lqip : game.cover_lqip;
  const heroStyle = { backgroundColor: bannerColor || "#0b1622" };

  return (
    <article className="game-page">
      <header className="page-head">
        <Link to="/games" className="back-link">
          ← 返回游戏展
        </Link>
      </header>

      <nav className="game-nearby" aria-label="前后游戏">
        {nearbySlots.map((item, index) => {
          const isCurrent = item?.id === game.id;
          const isNear =
            currentSlot >= 0 ? Math.abs(index - currentSlot) <= 1 : index >= 2 && index <= 4;
          return (
            <div
              key={item?.id ?? `empty-${index}`}
              className={`game-nearby-slot${isCurrent ? " is-current" : ""}${
                item ? "" : " is-empty"
              }${isNear ? "" : " is-far"}`}
            >
              {item ? <GameTile game={item} showPeriod /> : <div className="game-nearby-empty" aria-hidden="true" />}
              {isCurrent ? <span className="game-nearby-current-tag">当前款</span> : null}
            </div>
          );
        })}
      </nav>

      <section className="game-hero" style={heroStyle}>
        {banner ? (
          <div className="game-hero-bg" aria-hidden="true">
            <SmartImage
              src={banner}
              color={bannerColor}
              lqip={bannerLqip}
              className="fill"
              loading="eager"
            />
          </div>
        ) : null}
        <div className="game-hero-cover">
          {game.cover_url ? (
            <SmartImage
              src={game.cover_url}
              color={game.cover_color}
              lqip={game.cover_lqip}
              className="fill"
              alt={game.name ?? ""}
              loading="eager"
            />
          ) : (
            <span>{game.name?.slice(0, 1)}</span>
          )}
        </div>

        <div className="game-hero-info">
          <h1 className="game-hero-title">
            <span className="glitch game-name-glitch" data-text={game.name ?? ""}>
              {game.name}
            </span>
          </h1>
          <div className="game-hero-tags">
            {game.tags && game.tags.length > 0 ? (
              game.tags.map((tag) => (
                <Link
                  key={tag}
                  to={`/games?tag=${encodeURIComponent(tag)}`}
                  className="game-tag"
                >
                  {tag}
                </Link>
              ))
            ) : (
              <span className="game-tag muted">暂无标签</span>
            )}
          </div>
          <dl className="game-hero-facts">
            <div>
              <dt>游戏时长</dt>
              <dd>{playtime(game)}</dd>
            </div>
            <div>
              <dt>起止时间</dt>
              <dd>{gamePeriod(game)}</dd>
            </div>
            <div>
              <dt>游玩平台</dt>
              <dd>{game.platform || "平台未知"}</dd>
            </div>
            <div>
              <dt>游戏状态</dt>
              <dd>
                <span className={`game-hero-status ${statusClass(game)}`}>
                  {statusText(game)}
                </span>
              </dd>
            </div>
          </dl>
        </div>

        <div className="game-hero-viz">
          <ScoreRing score={game.score ?? 0} />
          {scoreItems.length > 0 ? (
            <ScoreRadar items={scoreItems} />
          ) : (
            <p className="game-radar-empty">暂无分项评分</p>
          )}
        </div>
      </section>

      <section className="game-review">
        <h1>{game.review_title || game.name}</h1>
        {game.review_md ? (
          <Markdown content={game.review_md} showImageCaptions lightboxTheme="cyber" />
        ) : (
          <p className="empty">主人还没有写下评价。</p>
        )}
      </section>

      <nav className="bookmarks" aria-label="翻页书签">
        <Link className={game.first_id ? "" : "disabled"} to={`/games/${game.first_id ?? game.id}`}>
          首款
        </Link>
        <Link className={game.prev_id ? "" : "disabled"} to={`/games/${game.prev_id ?? game.id}`}>
          上一款
        </Link>
        <Link to="/games">全部游戏</Link>
        <a href="#comments">评论</a>
        <Link className={game.next_id ? "" : "disabled"} to={`/games/${game.next_id ?? game.id}`}>
          下一款
        </Link>
        <Link className={game.last_id ? "" : "disabled"} to={`/games/${game.last_id ?? game.id}`}>
          末款
        </Link>
      </nav>

      <CommentSection targetType="game" targetId={game.id ?? 0} canComment />
    </article>
  );
}
