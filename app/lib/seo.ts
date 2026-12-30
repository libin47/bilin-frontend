import type { components } from "./schema";

export type SiteConfig = components["schemas"]["SiteConfig"];
export type SiteInfo = NonNullable<SiteConfig["site"]>;

export const DEFAULT_TITLE = "守望者的麦田";
export const DEFAULT_DESCRIPTION = "个人博客、相册、游戏与足迹记录。";

type RootMatch = { id?: string; loaderData?: unknown };

export function siteFrontTitle(config?: SiteConfig | null): string {
  const title = config?.site?.front_title;
  return (typeof title === "string" && title.trim()) || DEFAULT_TITLE;
}

export function rootConfig(matches?: readonly RootMatch[] | null): SiteConfig | null {
  if (!matches || matches.length === 0) return null;
  const rootMatch = matches.find((match) => match.id === "root") ?? matches[0];
  const data = rootMatch?.loaderData as { config?: SiteConfig | null } | undefined;
  return data?.config ?? null;
}

export function summarize(markdown: unknown, limit = 150): string {
  if (typeof markdown !== "string") return "";
  const text = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`~]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}

export type PageMetaOptions = {
  title?: string;
  description?: string;
  publicPage?: boolean;
  noindex?: boolean;
};

export function pageMeta(
  config: SiteConfig | null | undefined,
  options: PageMetaOptions = {}
): Array<Record<string, string>> {
  const siteTitle = siteFrontTitle(config);
  const pageTitle = options.title?.trim();
  const tags: Array<Record<string, string>> = [
    { title: pageTitle ? `${pageTitle} · ${siteTitle}` : siteTitle },
  ];
  const description =
    (options.description || "").trim() ||
    (config?.site?.seo_description || "").trim() ||
    DEFAULT_DESCRIPTION;
  tags.push({ name: "description", content: description.slice(0, 500) });
  if (options.publicPage !== false) {
    const keywords = (config?.site?.seo_keywords || "").trim();
    if (keywords) tags.push({ name: "keywords", content: keywords });
  }
  if (options.noindex) tags.push({ name: "robots", content: "noindex, nofollow" });
  return tags;
}
