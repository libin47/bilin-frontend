import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";

import { api } from "../lib/api";
import type { components } from "../lib/schema";

type SearchResult = components["schemas"]["SearchResult"];

type Props = {
  autoFocus?: boolean;
  onNavigate?: () => void;
};

export function GlobalSearch({ autoFocus = false, onNavigate }: Props) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<SearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const sequence = useRef(0);

  useEffect(() => {
    const keyword = query.trim();
    if (!keyword) {
      setResult(null);
      setLoading(false);
      setError("");
      return;
    }
    const current = sequence.current + 1;
    sequence.current = current;
    setLoading(true);
    setError("");
    const timer = window.setTimeout(async () => {
      try {
        const { data, error: failure } = await api.GET("/api/v1/search", {
          params: { query: { q: keyword } },
        });
        if (sequence.current !== current) return;
        if (failure) {
          setError((failure as { message?: string }).message ?? "搜索失败");
          setResult(null);
          return;
        }
        setResult((data?.data ?? null) as SearchResult | null);
      } catch {
        if (sequence.current === current) {
          setError("网络异常，请稍后再试");
          setResult(null);
        }
      } finally {
        if (sequence.current === current) setLoading(false);
      }
    }, 280);
    return () => window.clearTimeout(timer);
  }, [query]);

  const groups = (result?.groups ?? []).filter((group) => (group.items ?? []).length > 0);

  return (
    <div className="global-search">
      <label className="search-field">
        <span aria-hidden="true">⌕</span>
        <input
          autoFocus={autoFocus}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索随笔、页面、相册、足迹、游戏、评论…"
          aria-label="全站搜索"
        />
        {query ? (
          <button type="button" className="search-clear" onClick={() => setQuery("")}>
            ×
          </button>
        ) : null}
      </label>

      <div className="search-panel">
        {!query.trim() ? (
          <p className="search-hint">输入关键词开始搜索，受限内容只显示标题。</p>
        ) : loading ? (
          <p className="search-hint">正在搜索…</p>
        ) : error ? (
          <p className="search-hint error">{error}</p>
        ) : groups.length === 0 ? (
          <p className="search-hint">没有找到与「{query.trim()}」相关的内容。</p>
        ) : (
          <div className="search-groups">
            {groups.map((group) => (
              <section key={group.type} className="search-group">
                <h3>
                  {group.label}
                  <span>{group.items?.length ?? 0}</span>
                </h3>
                <ul>
                  {(group.items ?? []).map((item) => (
                    <li key={`${group.type}-${item.id}-${item.url}`}>
                      <Link to={item.url ?? "/"} onClick={onNavigate}>
                        <span className="search-item-title">
                          {item.title}
                          {item.restricted ? (
                            <em className="search-restricted">受限</em>
                          ) : null}
                        </span>
                        {item.subtitle ? (
                          <span className="search-item-sub">{item.subtitle}</span>
                        ) : null}
                        {item.snippet ? (
                          <span className="search-item-snippet">{item.snippet}</span>
                        ) : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
