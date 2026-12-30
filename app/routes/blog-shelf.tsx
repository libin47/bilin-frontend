import { useState } from "react";
import { Link, useNavigate } from "react-router";

import { SmartImage } from "../components/smart-image";
import { api } from "../lib/api";
import { categoryFontFamily } from "../lib/fonts";
import { formatDate } from "../lib/markdown";
import type { components } from "../lib/schema";
import { pageMeta, rootConfig } from "../lib/seo";

type BlogCategory = components["schemas"]["BlogCategory"];
type CategoryDetail = components["schemas"]["CategoryDetail"];

type ShelfBook = {
  category: BlogCategory;
  recent: { id: number; title: string; created_at?: string | null }[];
};

export async function clientLoader() {
  const [{ data }, configRes] = await Promise.all([
    api.GET("/api/v1/blog/categories"),
    api.GET("/api/v1/site/config"),
  ]);
  const categories = (data?.data ?? []) as BlogCategory[];
  const details = await Promise.all(
    categories.map(async (category) => {
      const res = await api.GET("/api/v1/blog/categories/{category_id}", {
        params: { path: { category_id: category.id } },
      });
      return res.data?.data as CategoryDetail | undefined;
    }),
  );
  const books: ShelfBook[] = categories.map((category, index) => {
    const blogs = details[index]?.blogs ?? [];
    const recent = [...blogs]
      .sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""))
      .slice(0, 3)
      .map((blog) => ({
        id: blog.id,
        title: blog.title,
        created_at: blog.created_at,
      }));
    return { category, recent };
  });
  return {
    books,
    desc: configRes.data?.data?.site?.blog_shelf_desc || "",
  };
}

export function meta({ matches }: { matches?: readonly { id?: string; loaderData?: unknown }[] }) {
  return pageMeta(rootConfig(matches), {
    title: "随笔书架",
    description: "每本书是一段时光，翻开目录，挑一篇读读。",
  });
}

const FALLBACK_DESC = "每本书是一段时光，翻开目录，挑一篇读读。";
const MOBILE_QUERY = "(max-width: 720px)";

export default function BlogShelf({
  loaderData,
}: {
  loaderData: { books: ShelfBook[]; desc: string };
}) {
  const { books, desc } = loaderData;
  const navigate = useNavigate();
  const [flipping, setFlipping] = useState<string | null>(null);

  function openBook(event: React.MouseEvent<HTMLAnchorElement>) {
    if (!window.matchMedia(MOBILE_QUERY).matches) return;
    // 手机端没有悬停：点击先播翻转动画，再进入书籍页
    const href = event.currentTarget.getAttribute("href");
    if (!href) return;
    event.preventDefault();
    if (flipping !== null) return;
    setFlipping(href);
    window.setTimeout(() => {
      setFlipping(null);
      navigate(href);
    }, 300);
  }

  return (
    <div className="shelf">
      <header className="page-head shelf-head">
        <p className="eyebrow">ESSAYS</p>
        <div className="shelf-title-row">
          <h1>随笔书架</h1>
          <Link to="/blog/timeline" className="essay-timeline-link">
            时间线
          </Link>
        </div>
        <p className="page-desc">{desc || FALLBACK_DESC}</p>
      </header>

      {books.length === 0 ? (
        <p className="empty">书架还空着，等主人写下第一篇文章。</p>
      ) : (
        <div className="shelf-grid">
          {books.map(({ category, recent }) => (
            <Link
              key={category.id}
              to={`/blog/${category.id}/book`}
              className={`shelf-book${
                flipping === `/blog/${category.id}/book` ? " is-flipping" : ""
              }`}
              aria-label={`打开《${category.name}》`}
              onClick={openBook}
            >
              <span className="shelf-book-3d">
                <span className="shelf-book-front">
                  {category.cover_url ? (
                    <SmartImage
                      src={category.cover_url}
                      color={category.cover_color}
                      lqip={category.cover_lqip}
                      className="fill"
                      alt={category.name}
                    />
                  ) : (
                    <span className="shelf-book-initial">{category.name.slice(0, 1)}</span>
                  )}
                  <span className="shelf-book-grain" aria-hidden="true" />
                  <span
                    className="shelf-book-title"
                    style={{
                      fontFamily: categoryFontFamily(category.style, "title_font"),
                    }}
                  >
                    {category.name}
                  </span>
                  <span className="shelf-book-date">{category.blog_count} 篇</span>
                </span>
                <span className="shelf-book-side" aria-hidden="true">
                  <span className="shelf-book-side-count">
                    {recent[0]?.created_at
                      ? formatDate(recent[0].created_at)
                      : formatDate(category.created_at)}
                  </span>
                  {recent.map((blog) => (
                    <span key={blog.id} className="shelf-book-side-title">
                      {blog.title}
                    </span>
                  ))}
                </span>
              </span>
            </Link>
          ))}
        </div>
      )}

    </div>
  );
}
