import { Link } from "react-router";

import { api } from "../lib/api";
import { formatDate } from "../lib/markdown";
import type { components } from "../lib/schema";
import { pageMeta, rootConfig, summarize } from "../lib/seo";

type FootprintDetail = components["schemas"]["FootprintDetail"];
type BlogListItem = components["schemas"]["BlogMeta"];

function footprintName(footprint: FootprintDetail): string {
  return (
    footprint.title ||
    footprint.tile_name ||
    [footprint.city, footprint.district].filter(Boolean).join(" ") ||
    footprint.city ||
    "未命名足迹"
  );
}

export async function clientLoader({
  params,
}: {
  params: Record<string, string | undefined>;
}) {
  const footprintId = Number(params.footprintId);
  const [footprint, blogs] = await Promise.all([
    api.GET("/api/v1/footprints/{footprint_id}", {
      params: { path: { footprint_id: footprintId } },
    }),
    api.GET("/api/v1/blogs", {
      params: { query: { footprint_id: footprintId, page_size: 100 } },
    }),
  ]);
  if (footprint.error || !footprint.data?.data) {
    throw new Response("足迹不存在", { status: 404 });
  }
  return {
    footprint: footprint.data.data as FootprintDetail,
    blogs: (blogs.data?.data?.items ?? []) as BlogListItem[],
  };
}

export function meta({
  loaderData,
  matches,
}: {
  loaderData?: { footprint: FootprintDetail };
  matches?: readonly { id?: string; loaderData?: unknown }[];
}) {
  const footprint = loaderData?.footprint;
  const name = loaderData ? footprintName(loaderData.footprint) : null;
  return pageMeta(rootConfig(matches), {
    title: name ? `足迹 · ${name}` : "足迹随笔",
    description: summarize(footprint?.description),
  });
}

export default function BlogFootprintPage({
  loaderData,
}: {
  loaderData: { footprint: FootprintDetail; blogs: BlogListItem[] };
}) {
  const { footprint, blogs } = loaderData;
  const name = footprintName(footprint);

  return (
    <div className="blog-footprint-page">
      <header className="page-head">
        <Link to={`/footprints/${footprint.id}`} className="back-link">
          ← 返回足迹详情
        </Link>
        <p className="eyebrow">FOOTPRINT ESSAYS</p>
        <h1>足迹 · {name}</h1>
        <p className="page-desc">
          {footprint.trip?.name ? `${footprint.trip.name} · ` : ""}
          {[footprint.city, footprint.district].filter(Boolean).join(" ")}
          {footprint.arrive_date ? ` · ${footprint.arrive_date}` : ""}
          {" · "}共 {blogs.length} 篇关联随笔
        </p>
      </header>

      {blogs.length === 0 ? (
        <p className="empty">这个足迹下还没有关联随笔。</p>
      ) : (
        <ul className="toc-list">
          {blogs.map((blog) => (
            <li key={blog.id}>
              <Link to={`/blog/${blog.category_id}/book?blog=${blog.id}`} className="toc-row">
                <span className="toc-index">{formatDate(blog.created_at)}</span>
                <span className="toc-title">
                  {blog.title}
                  {blog.restricted ? <em className="lock">受限</em> : null}
                </span>
                <span className="toc-date">{blog.category_name ?? ""}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
