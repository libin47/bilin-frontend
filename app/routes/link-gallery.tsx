import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useOutletContext } from "react-router";

import { SmartImage } from "../components/smart-image";
import { api } from "../lib/api";
import type { components } from "../lib/schema";
import { pageMeta, rootConfig } from "../lib/seo";

type LinkItem = components["schemas"]["LinkItem"];
type LinkTag = components["schemas"]["LinkTag"];
type SiteConfig = components["schemas"]["SiteConfig"];

type Kind = "collection" | "site";

const PAGE_SIZE = 12;
const FALLBACK_DESC: Record<Kind, string> = {
  collection: "收藏的其他网站的好东西，散落在各处。",
  site: "我的其他站点，各自生长。",
};
const META: Record<Kind, { title: string; eyebrow: string; count: string }> = {
  collection: { title: "奇珍异宝", eyebrow: "COLLECTIONS", count: "件收藏" },
  site: { title: "我的站点", eyebrow: "MY SITES", count: "个站点" },
};

function kindFromPath(pathname: string): Kind {
  return pathname.startsWith("/collections") ? "collection" : "site";
}

async function fetchList(
  kind: Kind,
  query: { tag?: string; q?: string; page: number },
): Promise<components["schemas"]["LinkItemList"]> {
  const params = {
    query: {
      tag: query.tag || undefined,
      q: query.q || undefined,
      page: query.page,
      page_size: PAGE_SIZE,
    },
  };
  const { data } =
    kind === "collection"
      ? await api.GET("/api/v1/collections", { params })
      : await api.GET("/api/v1/sites", { params });
  return (
    data?.data ?? {
      items: [],
      page: query.page,
      page_size: PAGE_SIZE,
      total: 0,
      has_more: false,
      tags: [],
    }
  );
}

export async function clientLoader({ request }: { request: Request }) {
  const url = new URL(request.url);
  const kind = kindFromPath(url.pathname);
  const tag = url.searchParams.get("tag") ?? "";
  const q = url.searchParams.get("q") ?? "";
  const data = await fetchList(kind, { tag, q, page: 1 });
  return { kind, tag, q, data };
}

export function meta({
  loaderData,
  matches,
}: {
  loaderData?: { kind: Kind };
  matches?: readonly { id?: string; loaderData?: unknown }[];
}) {
  const config = rootConfig(matches);
  const kind = loaderData?.kind ?? "collection";
  const site = config?.site as SiteConfig["site"] | undefined;
  const desc =
    (kind === "collection"
      ? site?.collection_gallery_desc?.trim()
      : site?.site_gallery_desc?.trim()) || FALLBACK_DESC[kind];
  return pageMeta(config, { title: META[kind].title, description: desc });
}

export default function LinkGalleryPage({
  loaderData,
}: {
  loaderData: {
    kind: Kind;
    tag: string;
    q: string;
    data: components["schemas"]["LinkItemList"];
  };
}) {
  const { kind, tag, q } = loaderData;
  const { config } = useOutletConfig();
  const navigate = useNavigate();
  const location = useLocation();
  const [items, setItems] = useState<LinkItem[]>(loaderData.data.items ?? []);
  const [tags, setTags] = useState<LinkTag[]>(loaderData.data.tags ?? []);
  const [page, setPage] = useState(loaderData.data.page ?? 1);
  const [hasMore, setHasMore] = useState(Boolean(loaderData.data.has_more));
  const [total, setTotal] = useState(loaderData.data.total ?? 0);
  const [loading, setLoading] = useState(false);
  const [keyword, setKeyword] = useState(q);
  const requestId = useRef(0);

  useEffect(() => {
    setItems(loaderData.data.items ?? []);
    setTags(loaderData.data.tags ?? []);
    setPage(loaderData.data.page ?? 1);
    setHasMore(Boolean(loaderData.data.has_more));
    setTotal(loaderData.data.total ?? 0);
    setKeyword(q);
  }, [loaderData]);

  const meta = META[kind];
  const site = config?.site as SiteConfig["site"] | undefined;
  const desc =
    (kind === "collection"
      ? site?.collection_gallery_desc?.trim()
      : site?.site_gallery_desc?.trim()) || FALLBACK_DESC[kind];

  function buildUrl(nextTag: string, nextQ: string) {
    const params = new URLSearchParams();
    if (nextTag) params.set("tag", nextTag);
    if (nextQ.trim()) params.set("q", nextQ.trim());
    const query = params.toString();
    return `${location.pathname}${query ? `?${query}` : ""}`;
  }

  function submitSearch() {
    navigate(buildUrl(tag, keyword));
  }

  async function loadMore() {
    if (loading || !hasMore) return;
    const id = requestId.current + 1;
    requestId.current = id;
    setLoading(true);
    try {
      const next = await fetchList(kind, { tag, q, page: page + 1 });
      if (requestId.current !== id) return;
      setItems((current) => {
        const existing = new Set(current.map((item) => item.id));
        return [
          ...current,
          ...(next.items ?? []).filter((item) => !existing.has(item.id)),
        ];
      });
      setPage(page + 1);
      setHasMore(Boolean(next.has_more));
      setTotal(next.total ?? 0);
    } finally {
      if (requestId.current === id) setLoading(false);
    }
  }

  return (
    <div className={`link-gallery link-gallery-${kind}`}>
      <header className="page-head">
        <p className="eyebrow">{meta.eyebrow}</p>
        <h1>{meta.title}</h1>
        <p className="page-desc">{desc}</p>
      </header>

      <div className="link-toolbar">
        <div className="link-tags">
          <Link
            to={buildUrl("", q)}
            className={`link-tag-chip${tag ? "" : " active"}`}
          >
            全部
          </Link>
          {tags.map((item) => (
            <Link
              key={item.tag}
              to={buildUrl(item.tag ?? "", q)}
              className={`link-tag-chip${tag === item.tag ? " active" : ""}`}
            >
              {item.tag}
              <span>{item.count}</span>
            </Link>
          ))}
        </div>
        <form
          className="link-search"
          onSubmit={(event) => {
            event.preventDefault();
            submitSearch();
          }}
        >
          <input
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder={`在${meta.title}中搜索`}
            aria-label={`搜索${meta.title}`}
          />
          <button type="submit">搜索</button>
          {q ? (
            <button
              type="button"
              className="link-search-clear"
              onClick={() => {
                setKeyword("");
                navigate(buildUrl(tag, ""));
              }}
            >
              清除
            </button>
          ) : null}
        </form>
      </div>

      <p className="link-count">
        共 {total} {meta.count}
        {tag ? ` · 标签「${tag}」` : ""}
        {q ? ` · 搜索「${q}」` : ""}
      </p>

      {items.length === 0 ? (
        <p className="empty">
          {q || tag ? "没有符合筛选条件的条目。" : `还没有${kind === "collection" ? "收藏" : "站点"}。`}
        </p>
      ) : (
        <div className="link-grid">
          {items.map((item) => (
            <a
              key={item.id}
              className="link-card"
              href={item.url}
              target="_blank"
              rel="noreferrer noopener"
            >
              <span className="link-card-cover">
                {item.cover_url ? (
                  <SmartImage
                    src={item.cover_url}
                    color={item.cover_color}
                    lqip={item.cover_lqip}
                    className="fill"
                    alt=""
                  />
                ) : (
                  <span className="link-card-initial">
                    {(item.name ?? "?").slice(0, 1)}
                  </span>
                )}
              </span>
              <span className="link-card-body">
                <strong className="link-card-name">{item.name}</strong>
                {(item.tags ?? []).length > 0 ? (
                  <span className="link-card-tags">
                    {(item.tags ?? []).map((itemTag) => (
                      <em key={itemTag}>{itemTag}</em>
                    ))}
                  </span>
                ) : null}
                {item.description ? (
                  <span className="link-card-desc">{item.description}</span>
                ) : null}
                <span className="link-card-url">{item.url}</span>
              </span>
            </a>
          ))}
        </div>
      )}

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
      ) : null}
    </div>
  );
}

function useOutletConfig() {
  return useOutletContext<{ config: SiteConfig | null }>();
}
