import { Link } from "react-router";

import { CommentSection } from "../components/comment-section";
import { api } from "../lib/api";
import { Markdown } from "../lib/markdown";
import type { components } from "../lib/schema";
import { pageMeta, rootConfig, summarize } from "../lib/seo";

type Page = components["schemas"]["Page"];

export function meta({
  loaderData,
  matches,
}: {
  loaderData?: { page: Page };
  matches?: readonly { id?: string; loaderData?: unknown }[];
}) {
  const page = loaderData?.page;
  return pageMeta(rootConfig(matches), {
    title: page?.title,
    description: summarize(page?.content_md),
  });
}

export async function clientLoader({ params }: { params: Record<string, string | undefined> }) {
  const pagePath = params.pagePath ?? "";
  const { data, error } = await api.GET("/api/v1/pages/by-path/{path}", {
    params: { path: { path: pagePath } },
  });
  if (error || !data?.data) {
    throw new Response("页面不存在", { status: 404 });
  }
  return { page: data.data as Page };
}

export default function DynamicPage({
  loaderData,
}: {
  loaderData: { page: Page };
}) {
  const { page } = loaderData;
  return (
    <article className="about-page">
      <header className="page-head">
        <Link to="/about" className="back-link">
          ← 返回关于
        </Link>
        <p className="eyebrow">ABOUT</p>
        <h1>{page.title}</h1>
      </header>
      <Markdown content={page.content_md} imageMeta={page.images} showImageCaptions />
      <CommentSection targetType="page" targetId={page.id ?? 0} canComment />
    </article>
  );
}
