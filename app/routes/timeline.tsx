import { Link } from "react-router";

import { api } from "../lib/api";
import { formatDate } from "../lib/markdown";
import type { components } from "../lib/schema";
import { pageMeta, rootConfig } from "../lib/seo";

type TimelineItem = components["schemas"]["TimelineItem"];

export async function clientLoader() {
  const { data } = await api.GET("/api/v1/blog/timeline");
  return { items: (data?.data?.items ?? []) as TimelineItem[] };
}

export function meta({ matches }: { matches?: readonly { id?: string; loaderData?: unknown }[] }) {
  return pageMeta(rootConfig(matches), {
    title: "时间线",
    description: "按时间回望所有随笔与记录。",
  });
}

export default function TimelinePage({
  loaderData,
}: {
  loaderData: { items: TimelineItem[] };
}) {
  const { items } = loaderData;
  const groups = new Map<string, TimelineItem[]>();
  for (const item of items) {
    const year = item.created_at?.slice(0, 4) ?? "未知";
    const bucket = groups.get(year) ?? [];
    bucket.push(item);
    groups.set(year, bucket);
  }

  return (
    <div className="timeline-page">
      <header className="page-head">
        <p className="eyebrow">TIMELINE</p>
        <h1>时间线</h1>
      </header>

      {items.length === 0 ? (
        <p className="empty">时间线还是空的。</p>
      ) : (
        <div className="timeline">
          {[...groups.entries()].map(([year, entries]) => (
            <section key={year} className="timeline-year">
              <h2>{year}</h2>
              <ul>
                {entries.map((item) => (
                  <li key={item.id}>
                    <span className="timeline-date">{formatDate(item.created_at)}</span>
                    <Link to={`/blog/${item.category_id}/book?blog=${item.id}`} className="timeline-link">
                      {item.title}
                      {item.restricted ? <em className="lock">受限</em> : null}
                    </Link>
                    <span className="timeline-category">{item.category_name}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
