import { GlobalSearch } from "../components/global-search";
import { pageMeta, rootConfig } from "../lib/seo";

export function meta({ matches }: { matches?: readonly { id?: string; loaderData?: unknown }[] }) {
  return pageMeta(rootConfig(matches), { title: "搜索", publicPage: false });
}

export default function SearchPage() {
  return (
    <div className="search-page">
      <header className="page-head">
        <p className="eyebrow">SEARCH</p>
        <h1>全站搜索</h1>
        <p className="page-desc">
          搜索随笔、页面、相册、足迹、游戏与评论；受限内容只显示标题，不返回正文。
        </p>
      </header>
      <GlobalSearch autoFocus />
    </div>
  );
}
