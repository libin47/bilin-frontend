import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";

import { GameTile } from "../components/game-tile";
import { SmartImage } from "../components/smart-image";
import { api } from "../lib/api";
import type { components } from "../lib/schema";
import { pageMeta, rootConfig } from "../lib/seo";

type TimeMachine = components["schemas"]["TimeMachine"];
type TimeMachineEvent = components["schemas"]["TimeMachineEvent"];
type GameBrief = components["schemas"]["GameBrief"];

const PAGE_SIZE = 20;
const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

async function fetchPage(page: number): Promise<TimeMachine> {
  const { data } = await api.GET("/api/v1/timeline", {
    params: { query: { page, page_size: PAGE_SIZE } },
  });
  return (
    data?.data ?? {
      now_playing: [],
      items: [],
      page,
      page_size: PAGE_SIZE,
      total: 0,
      has_more: false,
    }
  );
}

export async function clientLoader() {
  const data = await fetchPage(1);
  return {
    now_playing: (data.now_playing ?? []) as GameBrief[],
    items: (data.items ?? []) as TimeMachineEvent[],
    page: data.page ?? 1,
    hasMore: Boolean(data.has_more),
  };
}

export function meta({ matches }: { matches?: readonly { id?: string; loaderData?: unknown }[] }) {
  return pageMeta(rootConfig(matches), {
    title: "时光机",
    description: "以日为单位，回望所有的说说、随笔、相册、游戏、足迹与行程。",
  });
}

function formatDate(value?: string | null) {
  if (!value) return "";
  return value.replace("T", " ").slice(0, 16);
}

function dayLabel(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return day;
  const date = new Date(`${day}T00:00:00`);
  const weekday = Number.isNaN(date.getTime()) ? "" : WEEKDAYS[date.getDay()];
  return `${day.replace(/-/g, ".")}${weekday ? ` · ${weekday}` : ""}`;
}

function EventCard({ event }: { event: TimeMachineEvent }) {
  if (event.restricted) {
    return (
      <Link
        to={event.url ?? "/"}
        className={`tm-card tm-locked tm-type-${event.type}`}
      >
        <span className="tm-lock-badge">{event.type_label}</span>
        <span className="tm-lock-title">{event.title}</span>
        <span className="tm-lock-hint">该内容已设置权限，解锁后才能查看 · 点击前往 →</span>
      </Link>
    );
  }

  if (event.type === "shuoshuo") {
    return (
      <Link to={event.url ?? "/shuoshuo"} className="tm-card tm-shuoshuo">
        <p>{event.summary}</p>
        <time>{formatDate(event.date)}</time>
      </Link>
    );
  }

  if (event.type === "blog") {
    return (
      <Link
        to={event.url ?? "/"}
        className={`tm-card tm-blog${event.cover_url ? " has-art" : ""}`}
      >
        <span className="tm-blog-body">
          <strong>{event.title}</strong>
          <small>
            {event.category_name ?? "未分类"} · {formatDate(event.date)}
          </small>
          {event.summary ? <span className="tm-blog-summary">{event.summary}</span> : null}
        </span>
        {event.cover_url ? (
          <span className="tm-blog-art" aria-hidden="true">
            <SmartImage
              src={event.cover_url}
              color={event.cover_color}
              lqip={event.cover_lqip}
              className="fill"
              alt=""
            />
          </span>
        ) : null}
      </Link>
    );
  }

  if (event.type === "volume") {
    return (
      <Link to={event.url ?? "/albums"} className="tm-card tm-volume">
        <span className="tm-volume-art">
          {event.cover_url ? (
            <SmartImage
              src={event.cover_url}
              color={event.cover_color}
              lqip={event.cover_lqip}
              className="fill"
              alt=""
            />
          ) : (
            <span>{(event.title ?? "?").slice(0, 1)}</span>
          )}
        </span>
        <span className="tm-volume-caption">
          <strong>{event.title}</strong>
          <small>
            {event.album_name ?? "相册"} · {formatDate(event.date)}
          </small>
        </span>
      </Link>
    );
  }

  if (event.type === "game") {
    return (
      <div className="tm-game-event">
        <GameTile
          game={{
            id: event.id,
            name: event.title,
            cover_url: event.cover_url,
            cover_color: event.cover_color,
            cover_lqip: event.cover_lqip,
            score: event.score ?? 0,
            status: event.status ?? undefined,
            sealed_at: event.sealed_at,
            started_at: event.started_at,
            playtime_hours: event.playtime_hours,
          }}
        />
      </div>
    );
  }

  if (event.type === "trip") {
    return (
      <Link to={event.url ?? "/footprints"} className="tm-card tm-trip">
        <span className="tm-trip-strip" aria-hidden="true" />
        <span className="tm-trip-body">
          <strong>{event.title}</strong>
          <small>
            {event.start_date ?? "未记时间"}
            {event.end_date ? ` — ${event.end_date}` : ""} · {event.footprint_count ?? 0} 站
          </small>
          {event.summary ? <span className="tm-trip-desc">{event.summary}</span> : null}
        </span>
        {event.cover_url ? (
          <span className="tm-trip-art" aria-hidden="true">
            <SmartImage
              src={event.cover_url}
              color={event.cover_color}
              lqip={event.cover_lqip}
              className="fill"
              alt=""
            />
          </span>
        ) : null}
      </Link>
    );
  }

  if (event.type === "footprint") {
    return (
      <Link to={event.url ?? "/footprints"} className="tm-card tm-footprint">
        {event.cover_url ? (
          <span className="tm-footprint-art" aria-hidden="true">
            <SmartImage
              src={event.cover_url}
              color={event.cover_color}
              lqip={event.cover_lqip}
              className="fill"
              alt=""
            />
          </span>
        ) : null}
        <span className="tm-footprint-body">
          <span className="tm-footprint-loc">
            {[event.city, event.district, event.arrive_date].filter(Boolean).join(" · ")}
          </span>
          <strong>{event.title}</strong>
          {event.summary ? <span className="tm-footprint-desc">{event.summary}</span> : null}
        </span>
      </Link>
    );
  }

  return (
    <Link to={event.url ?? "/"} className={`tm-card tm-generic tm-type-${event.type}`}>
      <span className="tm-generic-badge">{event.type_label}</span>
      <strong>{event.title}</strong>
      {event.summary ? <p>{event.summary}</p> : null}
    </Link>
  );
}

export default function TimeMachinePage({
  loaderData,
}: {
  loaderData: {
    now_playing: GameBrief[];
    items: TimeMachineEvent[];
    page: number;
    hasMore: boolean;
  };
}) {
  const [nowPlaying] = useState<GameBrief[]>(loaderData.now_playing);
  const [items, setItems] = useState<TimeMachineEvent[]>(loaderData.items);
  const [page, setPage] = useState(loaderData.page);
  const [hasMore, setHasMore] = useState(loaderData.hasMore);
  const [loading, setLoading] = useState(false);
  const loadingRef = useRef(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  async function loadMore() {
    if (loadingRef.current || !hasMore) return;
    loadingRef.current = true;
    setLoading(true);
    try {
      const next = await fetchPage(page + 1);
      setPage(page + 1);
      setHasMore(Boolean(next.has_more));
      setItems((current) => {
        const existing = new Set(current.map((item) => item.key));
        return [
          ...current,
          ...((next.items ?? []) as TimeMachineEvent[]).filter(
            (item) => !existing.has(item.key),
          ),
        ];
      });
    } catch {
      // 保留当前内容，等待用户再次触发
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!hasMore || loading) return;
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMore();
      },
      { rootMargin: "280px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loading, page]);

  const dayGroups = useMemo(() => {
    const groups = new Map<string, TimeMachineEvent[]>();
    for (const item of items) {
      const day = item.date?.slice(0, 10) || "未知日期";
      const bucket = groups.get(day) ?? [];
      bucket.push(item);
      groups.set(day, bucket);
    }
    return [...groups.entries()];
  }, [items]);

  return (
    <div className="time-machine">
      <header className="page-head">
        <p className="eyebrow">TIME MACHINE</p>
        <h1>时光机</h1>
      </header>

      <div className="tm-rail">
        <div className="tm-row tm-now">
          <div className="tm-node">
            <span className="tm-dot" aria-hidden="true" />
            <strong>现在</strong>
            <small>正在游玩</small>
          </div>
          <div className="tm-day">
            {nowPlaying.length === 0 ? (
              <p className="empty">此刻没有正在游玩的游戏。</p>
            ) : (
              <div className="tm-now-grid">
                {nowPlaying.map((game) => (
                  <GameTile key={game.id} game={game} />
                ))}
              </div>
            )}
          </div>
        </div>

        {dayGroups.map(([day, entries]) => (
          <div key={day} className="tm-row">
            <div className="tm-node">
              <span className="tm-dot" aria-hidden="true" />
              <strong>{dayLabel(day)}</strong>
              <small>{entries.length} 条记录</small>
            </div>
            <div className="tm-day">
              <div className="tm-events">
                {entries.map((event) => (
                  <EventCard key={event.key} event={event} />
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div ref={sentinelRef} className="shuoshuo-sentinel" aria-hidden="true" />
      {hasMore ? (
        <div className="shuoshuo-more">
          <button
            type="button"
            className="load-more-btn"
            disabled={loading}
            onClick={() => void loadMore()}
          >
            {loading ? "加载中…" : "加载更多"}
          </button>
        </div>
      ) : items.length > 0 ? (
        <p className="shuoshuo-end">～ 时间线到底了 ～</p>
      ) : (
        <p className="empty">时间线还是空的。</p>
      )}
    </div>
  );
}
