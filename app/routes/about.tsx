import { Link, useOutletContext } from "react-router";

import { api } from "../lib/api";
import type { components } from "../lib/schema";
import { pageMeta, rootConfig, type SiteConfig } from "../lib/seo";

type PageListItem = components["schemas"]["PageListItem"];

const FALLBACK_DESC = "关于这片麦田、关于我，以及一些想说的话。";

export async function clientLoader() {
  const { data, error } = await api.GET("/api/v1/pages");
  if (error) {
    throw new Response("页面清单加载失败", { status: 500 });
  }
  return { pages: (data?.data ?? []) as PageListItem[] };
}

export function meta({ matches }: { matches?: readonly { id?: string; loaderData?: unknown }[] }) {
  const config = rootConfig(matches);
  return pageMeta(config, {
    title: "关于",
    description: config?.site?.about_desc?.trim() || FALLBACK_DESC,
  });
}

export default function AboutPage({
  loaderData,
}: {
  loaderData: { pages: PageListItem[] };
}) {
  const { pages } = loaderData;
  const { config } = useOutletContext<{ config: SiteConfig | null }>();
  const desc = config?.site?.about_desc?.trim() || FALLBACK_DESC;

  return (
    <div className="about-pages">
      <header className="page-head">
        <p className="eyebrow">ABOUT</p>
        <h1>关于</h1>
        <p className="page-desc">{desc}</p>
      </header>

      {pages.length === 0 ? (
        <p className="empty">主人还没有创建关于类页面。</p>
      ) : (
        <ul className="about-page-list">
          {pages.map((page) => (
            <li key={page.id}>
              <Link to={`/about/${page.path}`} className="about-page-card">
                <span className="about-page-card-body">
                  <span className="about-page-title">{page.title}</span>
                  {page.summary ? (
                    <span className="about-page-summary">{page.summary}</span>
                  ) : null}
                  <span className="about-page-path">/about/{page.path}</span>
                </span>
                <span className="about-page-arrow" aria-hidden="true">
                  →
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
