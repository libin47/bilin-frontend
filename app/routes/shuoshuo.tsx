import { useEffect, useRef, useState } from "react";

import { api } from "../lib/api";
import type { components } from "../lib/schema";
import { pageMeta, rootConfig } from "../lib/seo";

type ShuoshuoItem = components["schemas"]["ShuoshuoItem"];
type ShuoshuoList = components["schemas"]["ShuoshuoList"];

const PAGE_SIZE = 10;

async function fetchPage(page: number): Promise<ShuoshuoList> {
  const { data } = await api.GET("/api/v1/shuoshuos", {
    params: { query: { page, page_size: PAGE_SIZE } },
  });
  return (
    data?.data ?? { items: [], page, page_size: PAGE_SIZE, total: 0, has_more: false }
  );
}

export async function clientLoader({ request }: { request: Request }) {
  const url = new URL(request.url);
  const rawId = Number(url.searchParams.get("id") ?? "0");
  const targetId = Number.isInteger(rawId) && rawId > 0 ? rawId : null;

  const first = await fetchPage(1);
  const items: ShuoshuoItem[] = [...(first.items ?? [])];
  let page = 1;
  let hasMore = Boolean(first.has_more);
  while (targetId && hasMore && !items.some((item) => item.id === targetId) && page < 50) {
    page += 1;
    const next = await fetchPage(page);
    items.push(...(next.items ?? []));
    hasMore = Boolean(next.has_more);
  }
  return { items, page, hasMore, targetId };
}

export function meta({ matches }: { matches?: readonly { id?: string; loaderData?: unknown }[] }) {
  return pageMeta(rootConfig(matches), {
    title: "说说",
    description: "零碎的念头与片刻，按时间倒序排列。",
  });
}

function timeParts(value?: string | null) {
  if (!value) return { day: "", clock: "" };
  const text = value.replace("T", " ");
  const [day = "", clock = ""] = text.split(" ");
  return { day, clock: clock.slice(0, 5) };
}

export default function ShuoshuoPage({
  loaderData,
}: {
  loaderData: { items: ShuoshuoItem[]; page: number; hasMore: boolean; targetId: number | null };
}) {
  const [items, setItems] = useState<ShuoshuoItem[]>(loaderData.items);
  const [page, setPage] = useState(loaderData.page);
  const [hasMore, setHasMore] = useState(loaderData.hasMore);
  const [loading, setLoading] = useState(false);
  const [activeId, setActiveId] = useState<number | null>(loaderData.targetId);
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
        const existing = new Set(current.map((item) => item.id));
        const appended = (next.items ?? []).filter((item) => !existing.has(item.id));
        return [...current, ...appended];
      });
    } catch {
      // 网络异常时保留按钮状态，等待用户再次触发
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
      { rootMargin: "260px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loading, page]);

  useEffect(() => {
    if (!loaderData.targetId) return;
    setActiveId(loaderData.targetId);
    const timer = window.setTimeout(() => {
      const node = document.getElementById(`shuoshuo-${loaderData.targetId}`);
      if (node) {
        node.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 120);
    const clearTimer = window.setTimeout(() => setActiveId(null), 3200);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(clearTimer);
    };
  }, [loaderData.targetId]);

  return (
    <div className="shuoshuo-page">
      <header className="page-head">
        <p className="eyebrow">Note</p>
        <h1>说说</h1>
        <p className="page-desc">零碎的念头与片刻，按时间倒序排列。</p>
      </header>

      {items.length === 0 ? (
        <p className="empty">还没有说说。</p>
      ) : (
        <div className="shuoshuo-list">
          {items.map((item) => {
            const { day, clock } = timeParts(item.created_at);
            return (
              <article
                key={item.id}
                id={`shuoshuo-${item.id}`}
                className={`shuoshuo-item${activeId === item.id ? " is-target" : ""}`}
              >
                <time className="shuoshuo-time" dateTime={item.created_at ?? undefined}>
                  <span>{day}</span>
                  {clock ? <small>{clock}</small> : null}
                </time>
                <div className="shuoshuo-note">
                  <p className="shuoshuo-content">{item.content}</p>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <div ref={sentinelRef} className="shuoshuo-sentinel" aria-hidden="true" />
      {hasMore ? (
        <div className="shuoshuo-more">
          <button type="button" className="load-more-btn" disabled={loading} onClick={() => void loadMore()}>
            {loading ? "加载中…" : "加载更多"}
          </button>
        </div>
      ) : items.length > 0 ? (
        <p className="shuoshuo-end">～ 到底了 ～</p>
      ) : null}
    </div>
  );
}
