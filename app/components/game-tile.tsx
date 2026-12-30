import { Link } from "react-router";

import { SmartImage } from "./smart-image";

type TileGame = {
  id?: number;
  name?: string;
  cover_url?: string | null;
  cover_color?: string | null;
  cover_lqip?: string | null;
  score?: number;
  completed?: boolean;
  status?: string;
  sealed_at?: string | null;
  started_at?: string | null;
  playtime_minutes?: number;
  playtime_hours?: number | null;
};

type GameState = "playing" | "wishlist" | "completed" | "unfinished";

const statusIcons: Record<GameState, React.ReactNode> = {
  completed: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m6 12.6 3.9 3.9L18 8.4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  playing: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 6.8 18 12l-9 5.2V6.8Z" fill="currentColor" />
    </svg>
  ),
  wishlist: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 4.8h10v14.4L12 15.8l-5 3.4V4.8Z" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
    </svg>
  ),
  unfinished: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7.4 7.4 16.6 16.6M16.6 7.4 7.4 16.6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  ),
};

const stateLabels: Record<GameState, string> = {
  playing: "游戏中",
  wishlist: "想玩",
  completed: "已通关",
  unfinished: "弃坑",
};

function gameState(game: TileGame): GameState {
  if (game.status === "playing") return "playing";
  if (game.status === "wishlist") return "wishlist";
  return game.completed ? "completed" : "unfinished";
}

function monthText(value?: string | null) {
  if (!value) return "";
  const [year, month] = value.slice(0, 10).split("-");
  if (!year || !month) return "";
  return `${year}.${month}`;
}

export function gamePeriod(game: TileGame) {
  const startText = monthText(game.started_at);
  const endText = monthText(game.sealed_at);
  if (!startText && !endText) return "未知";
  const start = startText || "未知";
  const end = endText || (game.status === "playing" ? "至今" : "未知");
  return `${start}-${end}`;
}

export function playtimeHoursText(hours?: number | null) {
  if (!hours || hours <= 0) return "时长未知";
  const rounded = Math.round(hours * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} 小时`;
}

export function playtimeFromGame(game: TileGame) {
  if (typeof game.playtime_hours === "number") return playtimeHoursText(game.playtime_hours);
  if (typeof game.playtime_minutes === "number") {
    return playtimeHoursText(game.playtime_minutes / 60);
  }
  return "时长未知";
}

export function GameTile({
  game,
  showPeriod = false,
  className,
}: {
  game: TileGame;
  showPeriod?: boolean;
  className?: string;
}) {
  const state = gameState(game);
  const stateText = stateLabels[state];
  return (
    <Link
      to={`/games/${game.id}`}
      className={`home-game-tile${className ? ` ${className}` : ""}`}
    >
      <span className="home-game-card">
        <span className="home-game-art">
          {game.cover_url ? (
            <SmartImage
              src={game.cover_url}
              color={game.cover_color}
              lqip={game.cover_lqip}
              className="fill"
            />
          ) : (
            <span>{game.name?.slice(0, 1)}</span>
          )}
          <span className={`home-game-state ${state}`} title={stateText} aria-label={stateText}>
            {statusIcons[state]}
          </span>
          <span className="home-game-score" title={`${game.score ?? 0} 分`}>
            {game.score ?? 0}
          </span>
        </span>
        <span className="home-game-name">{game.name}</span>
        {showPeriod && game.status !== "wishlist" ? (
          <span className="home-game-period">
            <span>{gamePeriod(game)}</span>
            <span className="home-game-period-sep">·</span>
            <span>{playtimeFromGame(game)}</span>
          </span>
        ) : null}
      </span>
    </Link>
  );
}
