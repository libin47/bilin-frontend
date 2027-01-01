import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Link, useSearchParams } from "react-router";
import { marked } from "marked";

import { CommentSection } from "../components/comment-section";
import { Lightbox, type LightboxImage } from "../components/lightbox";
import { SmartImage } from "../components/smart-image";
import { api } from "../lib/api";
import { categoryFontFamily } from "../lib/fonts";
import { formatDate } from "../lib/markdown";
import type { components } from "../lib/schema";
import { pageMeta, rootConfig } from "../lib/seo";

type CategoryDetail = components["schemas"]["CategoryDetail"];
type AccessInfo = components["schemas"]["AccessInfo"];
type PostFootprint = { id: number; name: string };
type PostImageMeta = {
  hash: string;
  width: number;
  height: number;
  dominant_color?: string | null;
  lqip?: string | null;
};
type PostContent = {
  content: string | null;
  access?: AccessInfo;
  footprint?: PostFootprint | null;
  images?: PostImageMeta[];
};

const ROWS_PER_PAGE = 9;
const MOBILE_QUERY = "(max-width: 720px)";

function useIsMobile() {
  // 书籍页是纯客户端渲染，首帧即可拿到真实视口宽度，避免 ?blog= 定位先按双页算一次
  const [mobile, setMobile] = useState(
    () => typeof window !== "undefined" && window.matchMedia(MOBILE_QUERY).matches,
  );
  useEffect(() => {
    const query = window.matchMedia(MOBILE_QUERY);
    const sync = () => setMobile(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  return mobile;
}

export async function clientLoader({ params }: { params: Record<string, string | undefined> }) {
  const categoryId = Number(params.categoryId);
  const { data, error } = await api.GET("/api/v1/blog/categories/{category_id}", {
    params: { path: { category_id: categoryId } },
  });
  if (error || !data?.data) {
    throw new Response("书籍不存在", { status: 404 });
  }
  return { detail: data.data as CategoryDetail };
}

export function meta({
  loaderData,
  matches,
}: {
  loaderData?: { detail: CategoryDetail };
  matches?: readonly { id?: string; loaderData?: unknown }[];
}) {
  const category = loaderData?.detail.category;
  return pageMeta(rootConfig(matches), {
    title: category ? `《${category.name}》` : "随笔书籍",
    description: category ? `${category.name} · 一共 ${category.blog_count} 篇随笔。` : undefined,
  });
}

type TocRow = {
  key: string;
  title: string;
  date?: string | null;
  blogId?: number;
  badge?: string;
};

type Page =
  | { kind: "cover" }
  | { kind: "blank" }
  | { kind: "toc"; rows: TocRow[] }
  | {
      kind: "post";
      postId: number;
      title: string;
      date?: string | null;
      html: string;
    }
  | {
      kind: "locked";
      postId: number;
      title: string;
      date?: string | null;
      access?: AccessInfo;
    };

function chunk<T>(items: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }
  return result;
}

type ChapterData = { content: PostContent; pages: Page[] };
type ChapterCache = { content?: PostContent; pages?: Page[] };
type Pos =
  | { area: "front"; spread: number }
  | { area: "chapter"; index: number; spread: number };
type FlipState = {
  seq: number;
  dir: 1 | -1;
  fromPages: Page[];
  toPages: Page[];
};
type LayoutMetrics = { innerWidth: number; innerHeight: number; maxImageHeight: number };
const BLANK_PAGE: Page = { kind: "blank" };

function chapterSpreadsOf(pages: Page[], mobile: boolean): Page[][] {
  const unit = mobile ? 1 : 2;
  const list = mobile ? pages : [BLANK_PAGE, ...pages];
  const spreads = chunk(list, unit);
  const last = spreads[spreads.length - 1];
  if (last && last.length < unit) {
    while (last.length < unit) last.push(BLANK_PAGE);
  }
  return spreads;
}

function measureProbe(probe: HTMLElement | null): LayoutMetrics | null {
  if (!probe) return null;
  const rect = probe.getBoundingClientRect();
  if (rect.width < 80 || rect.height < 80) return null;
  const pad = getComputedStyle(probe);
  const innerWidth = Math.max(
    180,
    rect.width - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight) - 2,
  );
  const innerHeight = Math.max(
    180,
    rect.height - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom) - 6,
  );
  return {
    innerWidth,
    innerHeight,
    maxImageHeight: Math.max(120, innerHeight - 96),
  };
}

const IMAGE_HASH_RE = /([0-9a-f]{64})\.(?:jpe?g|png|webp|gif|avif)/i;
type ImageSize = {
  width: number;
  height: number;
  dominant_color?: string | null;
  lqip?: string | null;
};

function imageSrcHash(src: string): string | null {
  const match = IMAGE_HASH_RE.exec(src);
  return match ? match[1].toLowerCase() : null;
}

// 图片 alt 作为图注显示在图片下方（居中灰字）；主色调与 LQIP 只作用在图片容器上
function makeFigure(img: HTMLImageElement, meta?: ImageSize): HTMLElement {
  const figure = document.createElement("figure");
  figure.className = "book-figure";
  const media = document.createElement("div");
  media.className = "book-figure-media";
  if (meta?.dominant_color) media.style.backgroundColor = meta.dominant_color;
  if (meta?.lqip) {
    media.style.backgroundImage = `url("${meta.lqip}")`;
  }
  const caption = (img.getAttribute("alt") ?? "").trim();
  media.appendChild(img);
  figure.appendChild(media);
  if (caption) {
    const text = document.createElement("figcaption");
    text.textContent = caption;
    figure.appendChild(text);
  }
  return figure;
}

function loadImageSize(src: string): Promise<ImageSize | null> {
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const finish = (size: ImageSize | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(size);
    };
    const timer = window.setTimeout(() => finish(null), 3000);
    img.onload = () => finish({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => finish(null);
    img.src = src;
  });
}

function fitImageSize(size: ImageSize, maxWidth: number, maxHeight: number): ImageSize {
  const scale = Math.min(1, maxWidth / size.width, maxHeight / size.height);
  return {
    width: Math.max(1, Math.round(size.width * scale)),
    height: Math.max(1, Math.round(size.height * scale)),
  };
}

function createChapterHeader(
  title: string,
  date?: string | null,
  weather?: string | null,
  mood?: string | null,
): HTMLDivElement {
  const header = document.createElement("div");
  header.className = "book-chapter";
  header.innerHTML = `<h2 class="book-chapter-title"></h2><p class="book-chapter-date"></p>`;
  header.querySelector(".book-chapter-title")!.textContent = title;
  const meta = [formatDate(date), weather?.trim(), mood?.trim()].filter(Boolean);
  header.querySelector(".book-chapter-date")!.textContent = meta.join(" · ");
  return header;
}

// 图片独立成块并按元数据写入展示尺寸：分页测量不再依赖图片加载/缓存状态
function prepareContent(
  root: HTMLElement,
  metaByHash: Record<string, ImageSize>,
  sizeBySrc: Map<string, ImageSize>,
  maxWidth: number,
  maxHeight: number,
) {
  const metaOf = (img: HTMLImageElement) => {
    const hash = imageSrcHash(img.getAttribute("src") ?? "");
    return hash ? metaByHash[hash] : undefined;
  };
  root.querySelectorAll("img").forEach((img) => {
    const src = img.getAttribute("src") ?? "";
    const size = metaOf(img) ?? sizeBySrc.get(src);
    if (!size) return;
    const display = fitImageSize(size, maxWidth, maxHeight);
    img.setAttribute("width", String(display.width));
    img.setAttribute("height", String(display.height));
  });

  for (const el of Array.from(root.children)) {
    if (!(el instanceof HTMLElement)) continue;
    if (el instanceof HTMLImageElement) {
      el.replaceWith(makeFigure(el, metaOf(el)));
      continue;
    }
    if (el.tagName === "TABLE") {
      const wrap = document.createElement("div");
      wrap.className = "book-table-wrap";
      el.replaceWith(wrap);
      wrap.appendChild(el);
      continue;
    }
    if (el.tagName !== "P" || !el.querySelector("img")) continue;
    const fragment = document.createDocumentFragment();
    let buffer: Node[] = [];
    let split = false;
    const flush = () => {
      const meaningful = buffer.some((node) =>
        node.nodeType === Node.TEXT_NODE
          ? (node.textContent ?? "").trim() !== ""
          : (node.textContent ?? "").trim() !== "" ||
            (node instanceof HTMLElement && node.querySelector("img, svg, video, iframe") !== null),
      );
      if (buffer.length > 0 && meaningful) {
        const paragraph = document.createElement("p");
        for (const node of buffer) paragraph.appendChild(node);
        fragment.appendChild(paragraph);
      }
      buffer = [];
    };
    for (const node of Array.from(el.childNodes)) {
      const img =
        node instanceof HTMLImageElement
          ? node
          : node instanceof HTMLElement && !(node.textContent ?? "").trim()
            ? node.querySelector("img")
            : null;
      if (img) {
        flush();
        fragment.appendChild(makeFigure(img, metaOf(img)));
        split = true;
      } else {
        buffer.push(node);
      }
    }
    if (split) {
      flush();
      el.replaceWith(fragment);
    }
  }

  // img-layout 内的图片嵌套在布局容器中，同样包装为 figure 以显示图注与 LQIP
  root.querySelectorAll<HTMLImageElement>(".img-layout img").forEach((img) => {
    if (img.closest("figure.book-figure")) return;
    const parent = img.parentNode;
    if (!parent) return;
    const anchor = img.nextSibling;
    const figure = makeFigure(img, metaOf(img));
    parent.insertBefore(figure, anchor);
  });
}

type TextEntry = { node: Text; start: number; end: number };

// 仅对普通段落（以及纯文本引用块）做按行拆分；列表在分页循环中按 li 拆分，图片、代码、表格等仍整块分页
function isSplittableBlock(el: HTMLElement): boolean {
  if (el.tagName !== "P" && el.tagName !== "BLOCKQUOTE") return false;
  if (el.querySelector("img, svg, video, iframe, figure, table, pre, ul, ol")) return false;
  return (el.textContent ?? "").trim().length > 0;
}

function collectTextEntries(root: HTMLElement): { entries: TextEntry[]; total: number } {
  const entries: TextEntry[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let total = 0;
  let node = walker.nextNode();
  while (node) {
    const text = node as Text;
    if (text.data.length > 0) {
      entries.push({ node: text, start: total, end: total + text.data.length });
      total += text.data.length;
    }
    node = walker.nextNode();
  }
  return { entries, total };
}

function locateTextOffset(entries: TextEntry[], offset: number): { node: Text; local: number } {
  for (const entry of entries) {
    if (offset <= entry.end) return { node: entry.node, local: offset - entry.start };
  }
  const last = entries[entries.length - 1];
  return { node: last.node, local: last.node.data.length };
}

function rangeBottomAt(entries: TextEntry[], offset: number, root: HTMLElement): number {
  if (offset <= 0) return Number.NEGATIVE_INFINITY;
  const { node, local } = locateTextOffset(entries, offset);
  const range = document.createRange();
  range.setStart(root, 0);
  range.setEnd(node, local);
  return range.getBoundingClientRect().bottom;
}

// 在原始排版里二分查找最后一个仍落在 limitBottom 之上的字符位置，落点即原始行尾
function maxFittingOffset(
  root: HTMLElement,
  entries: TextEntry[],
  total: number,
  limitBottom: number,
): number {
  let low = 0;
  let high = total;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (rangeBottomAt(entries, mid, root) <= limitBottom) low = mid;
    else high = mid - 1;
  }
  return low;
}

function copyElementAttributes(source: HTMLElement, target: HTMLElement) {
  for (const attr of Array.from(source.attributes)) {
    target.setAttribute(attr.name, attr.value);
  }
}

// 用 Range 在行尾切开段落，行内元素（加粗、链接、涂抹等）会被克隆到两段中保持样式
function splitBlockAt(
  source: HTMLElement,
  entries: TextEntry[],
  offset: number,
): { prefix: HTMLElement; suffix: HTMLElement } | null {
  if (offset <= 0 || entries.length === 0) return null;
  const { node, local } = locateTextOffset(entries, offset);
  const prefixRange = document.createRange();
  prefixRange.setStart(source, 0);
  prefixRange.setEnd(node, local);
  const suffixRange = document.createRange();
  suffixRange.setStart(node, local);
  suffixRange.setEnd(source, source.childNodes.length);
  const tag = source.tagName.toLowerCase();
  const prefix = document.createElement(tag);
  copyElementAttributes(source, prefix);
  prefix.appendChild(prefixRange.cloneContents());
  const suffix = document.createElement(tag);
  copyElementAttributes(source, suffix);
  suffix.classList.add("book-continuation");
  suffix.appendChild(suffixRange.cloneContents());
  return { prefix, suffix };
}

const REASON_TEXT: Record<string, string> = {
  login_required: "这篇随笔需要登录后阅读。",
  answer_required: "这篇随笔需要回答问题才能解锁阅读。",
  verified_required: "这篇随笔仅对通过审核的读者开放。",
  not_allowed: "这篇随笔仅对指定读者开放。",
  owner_only: "这篇随笔只有主人可见。",
};

function UnlockPanel({
  postId,
  access,
  onUnlocked,
}: {
  postId: number;
  access?: AccessInfo;
  onUnlocked: () => void;
}) {
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const loginNext = encodeURIComponent(
    typeof window === "undefined" ? "/blog" : window.location.pathname + window.location.search,
  );

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!answer.trim() || submitting) return;
    setSubmitting(true);
    setFeedback("");
    try {
      const { data } = await api.POST("/api/v1/access/unlock", {
        body: { content_type: "blog", content_id: postId, answer: answer.trim() },
      });
      if (data?.data?.granted) {
        onUnlocked();
      } else {
        setFeedback("答案不对，再想想？");
      }
    } catch {
      setFeedback("提交失败，请稍后再试。");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="book-unlock"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <p className="book-unlock-reason">
        {REASON_TEXT[access?.reason ?? ""] ?? "当前身份没有访问权限。"}
      </p>
      {access?.reason === "answer_required" ? (
        <form className="book-unlock-form" onSubmit={submit}>
          <p className="book-unlock-question">问题：{access.question}</p>
          <input
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            placeholder="写下你的答案"
            aria-label="答案"
          />
          <button type="submit" disabled={submitting}>
            {submitting ? "验证中…" : "解锁阅读"}
          </button>
          {feedback ? <p className="book-unlock-feedback">{feedback}</p> : null}
        </form>
      ) : (
        <p className="book-unlock-hint">
          {access?.reason === "login_required" ? (
            <>
              请 <Link to={`/login?next=${loginNext}`}>登录</Link> 后阅读；还没有账号？
              <Link to="/register">注册</Link>。
            </>
          ) : access?.reason === "verified_required" ? (
            <>
              这篇随笔仅对通过审核的读者开放，请前往 <Link to="/me">个人中心</Link> 查看审核状态。
            </>
          ) : (
            <>
              当前账号暂无权阅读，可前往 <Link to="/me">个人中心</Link> 查看账号信息。
            </>
          )}
        </p>
      )}
    </div>
  );
}

export default function BlogBook({
  loaderData,
}: {
  loaderData: { detail: CategoryDetail };
}) {
  const category = loaderData.detail.category!;
  const categoryName = category.name ?? "";
  const titleFont = categoryFontFamily(category.style, "title_font");
  const bodyFont = categoryFontFamily(category.style, "body_font");
  const blogs = loaderData.detail.blogs ?? [];
  const [searchParams] = useSearchParams();
  const initialBlog = Number(searchParams.get("blog")) || null;

  const [opened, setOpened] = useState(Boolean(initialBlog));
  const [pos, setPos] = useState<Pos>({ area: "front", spread: 0 });
  const [active, setActive] = useState<{ index: number } & ChapterData | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [flipping, setFlipping] = useState(false);
  const [flip, setFlip] = useState<FlipState | null>(null);
  const flipTimer = useRef<number | undefined>(undefined);
  const flipSeq = useRef(0);
  const [preview, setPreview] = useState<{ images: LightboxImage[]; index: number } | null>(
    null,
  );
  const pageRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();
  const unit = isMobile ? 1 : 2;
  const [fontsReady, setFontsReady] = useState(false);
  const [metrics, setMetrics] = useState<LayoutMetrics | null>(null);
  const metricsRef = useRef<LayoutMetrics | null>(null);
  const [tocRowsPerPage, setTocRowsPerPage] = useState(ROWS_PER_PAGE);
  const [, setCacheTick] = useState(0);
  const cacheRef = useRef<Record<number, ChapterCache>>({});
  const inflightRef = useRef<Set<number>>(new Set());
  const busyRef = useRef(false);
  const initialHandledRef = useRef<string | null>(null);
  const loadedImageSrcsRef = useRef<Set<string>>(new Set());

  // 切换分类（同一路由不同参数）时回到合着的封面，并清空已加载篇章
  useEffect(() => {
    setOpened(Boolean(initialBlog));
    setPos({ area: "front", spread: 0 });
    setActive(null);
    setFlip(null);
    setLoadError("");
    cacheRef.current = {};
    inflightRef.current.clear();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category.id]);

  // 正文字体是自定义 serif，先显式加载再分页，避免按回退字体排版后溢出
  useEffect(() => {
    let alive = true;
    const fonts = document.fonts;
    const ready = fonts
      ? Promise.all([
          fonts.load('16px "Book Read"'),
          fonts.load('16px "Book Serif"'),
          fonts.load('italic 16px "Book Serif"'),
        ]).catch(() => undefined)
      : Promise.resolve(undefined);
    void ready.then(() => {
      if (alive) setFontsReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  const ordered = useMemo(
    () =>
      [...blogs].sort((a, b) =>
        (a.created_at ?? "").localeCompare(b.created_at ?? ""),
      ),
    [blogs],
  );

  const rows = useMemo<TocRow[]>(() => {
    if (ordered.length === 0) return [];
    const latest = ordered[ordered.length - 1];
    const head: TocRow = {
      key: "latest",
      title: latest.title ?? "",
      date: latest.created_at,
      blogId: latest.id,
      badge: "最后一篇",
    };
    const rest = ordered.slice(0, -1).map((blog) => ({
      key: `b-${blog.id}`,
      title: blog.title ?? "",
      date: blog.created_at,
      blogId: blog.id,
    }));
    return [head, ...rest];
  }, [ordered]);

  // 移动端目录不分页，整份目录放在一页内上下滑动
  const tocPages = useMemo(() => {
    if (isMobile) return [rows];
    return chunk(rows, Math.max(1, tocRowsPerPage));
  }, [rows, isMobile, tocRowsPerPage]);

  const frontSpreads = useMemo<Page[][]>(() => {
    const toc: Page[] =
      tocPages.length > 0
        ? tocPages.map((pageRows) => ({ kind: "toc", rows: pageRows }) as Page)
        : [{ kind: "toc", rows: [] } as Page];
    if (isMobile) return [[toc[0]]];
    const pages: Page[] = [{ kind: "cover" }, ...toc];
    if (pages.length % 2 === 1) pages.push(BLANK_PAGE);
    return chunk(pages, 2);
  }, [tocPages, isMobile]);

  // PC 跨篇章拼页：若上一篇总页数为偶数，其最后一页落到左页，
  // 下一篇首页右侧的跨页左页直接显示上一篇末页，避免出现空白右页。
  function chapterSpreadsFor(index: number, pages: Page[], mobile: boolean): Page[][] {
    const spreads = chapterSpreadsOf(pages, mobile);
    if (mobile || index <= 0 || spreads.length === 0) return spreads;
    const prevBlog = ordered[index - 1];
    const prevPages = prevBlog?.id ? cacheRef.current[prevBlog.id]?.pages : undefined;
    if (prevPages && prevPages.length > 0 && prevPages.length % 2 === 0) {
      const first = spreads[0].slice();
      first[0] = prevPages[prevPages.length - 1];
      spreads[0] = first;
    }
    return spreads;
  }

  const activeSpreads = active ? chapterSpreadsFor(active.index, active.pages, isMobile) : [];

  // 分页尺寸取自真实书页，字体就绪后再量取
  useEffect(() => {
    if (!opened || !fontsReady) return;
    const update = () => {
      const next = measureProbe(pageRef.current);
      if (!next) return;
      metricsRef.current = next;
      setMetrics((prev) =>
        prev &&
        prev.innerWidth === next.innerWidth &&
        prev.innerHeight === next.innerHeight
          ? prev
          : next,
      );
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [opened, fontsReady, isMobile, pos]);

  // PC 目录按实际可用高度计算每页条数，让最后一行像正文一样贴近页底
  useEffect(() => {
    if (!opened || !fontsReady || !metrics || isMobile) return;
    const wrapper = document.createElement("div");
    wrapper.className = "book-view";
    wrapper.style.cssText =
      "position:absolute;left:-99999px;top:0;width:0;height:0;overflow:hidden;";
    const body = document.createElement("div");
    body.className = "book-page-body";
    body.style.cssText = `width:${metrics.innerWidth}px;height:${metrics.innerHeight}px;`;
    const kicker = document.createElement("p");
    kicker.className = "book-page-kicker";
    kicker.textContent = "目录";
    const title = document.createElement("h2");
    title.className = "book-page-title";
    title.textContent = "CONTENTS";
    const list = document.createElement("ol");
    list.className = "book-toc-list";
    const sample = document.createElement("li");
    sample.className = "book-toc-row";
    sample.innerHTML =
      `<button type="button" class="book-toc-link">` +
      `<span class="book-toc-title">示例标题</span>` +
      `<span class="book-toc-date">2024-01-01</span></button>`;
    list.appendChild(sample);
    body.append(kicker, title, list);
    wrapper.appendChild(body);
    document.body.appendChild(wrapper);
    try {
      const bodyRect = body.getBoundingClientRect();
      const listTop = list.getBoundingClientRect().top - bodyRect.top;
      const available = Math.max(0, metrics.innerHeight - listTop);
      const rowHeight = sample.getBoundingClientRect().height;
      const gap = parseFloat(getComputedStyle(list).rowGap || "10") || 10;
      if (rowHeight > 0) {
        const count = Math.max(1, Math.floor((available + gap) / (rowHeight + gap)));
        setTocRowsPerPage(count);
      }
    } finally {
      wrapper.remove();
    }
  }, [opened, fontsReady, metrics, isMobile]);

  // 单篇分页：只对当前打开的篇章排版
  async function paginateChapter(
    blog: (typeof ordered)[number],
    content: PostContent,
  ): Promise<Page[]> {
    const postId = blog.id!;
    const title = blog.title ?? "";
    if (!content.access?.granted || !content.content?.trim()) {
      return [
        {
          kind: "locked",
          postId,
          title,
          date: blog.created_at,
          access: content.access,
        },
      ];
    }
    const metricsNow = metricsRef.current ?? measureProbe(pageRef.current);
    if (!metricsNow) throw new Error("页面尚未就绪");
    const { innerWidth, innerHeight, maxImageHeight } = metricsNow;

    const sizeByHash: Record<string, ImageSize> = {};
    for (const item of content.images ?? []) {
      if (item.hash && item.width > 0 && item.height > 0) {
        sizeByHash[item.hash.toLowerCase()] = {
          width: item.width,
          height: item.height,
          dominant_color: item.dominant_color,
          lqip: item.lqip,
        };
      }
    }

    const html = marked.parse(content.content, { async: false }) as string;
    const template = document.createElement("div");
    template.innerHTML = html;
    const unknown = new Set<string>();
    template.querySelectorAll("img").forEach((img) => {
      const src = img.getAttribute("src") ?? "";
      const hash = imageSrcHash(src);
      if (!hash || !sizeByHash[hash]) unknown.add(src);
    });

    // 图床以外的图片拿不到元数据时，退回等待图片加载出真实宽高（移动端无需分页测量，跳过等待）
    const sizeBySrc = new Map<string, ImageSize>();
    if (!isMobile && unknown.size > 0) {
      await Promise.all(
        Array.from(unknown).map(async (src) => {
          const size = await loadImageSize(src);
          if (size && size.width > 0 && size.height > 0) sizeBySrc.set(src, size);
        }),
      );
    }

    const maxHeight = isMobile ? Number.POSITIVE_INFINITY : maxImageHeight;
    prepareContent(template, sizeByHash, sizeBySrc, innerWidth, maxHeight);
    const nodes = Array.from(template.children);

    // 移动端不再分页：整篇内容放进同一个可滚动书页
    if (isMobile) {
      const container = document.createElement("div");
      container.appendChild(
        createChapterHeader(title, blog.created_at, blog.weather, blog.mood),
      );
      for (const node of nodes) container.appendChild(node.cloneNode(true));
      return [
        {
          kind: "post",
          postId,
          title,
          date: blog.created_at,
          html: container.innerHTML,
        },
      ];
    }

    // 测量容器放进 .book-view，章标题等作用域样式与真实渲染保持一致
    const wrapper = document.createElement("div");
    wrapper.className = "book-view";
    wrapper.style.cssText =
      "position:absolute;left:-99999px;top:0;width:0;height:0;overflow:hidden;";
    const host = document.createElement("div");
    host.className = "book-content";
    host.style.cssText = `position:relative;width:${innerWidth}px;height:${innerHeight}px;overflow:hidden;`;
    wrapper.appendChild(host);
    document.body.appendChild(wrapper);

    try {
      const pages: Page[] = [];
      host.innerHTML = "";
      host.appendChild(
        createChapterHeader(title, blog.created_at, blog.weather, blog.mood),
      );
      let headerPresent = true;

      const pushPage = () => {
        pages.push({
          kind: "post",
          postId,
          title,
          date: blog.created_at,
          html: host.innerHTML,
        });
        host.innerHTML = "";
        headerPresent = false;
      };

      const stack: HTMLElement[] = [];
      for (let index = nodes.length - 1; index >= 0; index -= 1) {
        const node = nodes[index];
        if (node instanceof HTMLElement) stack.push(node.cloneNode(true) as HTMLElement);
      }

      while (stack.length > 0) {
        const block = stack.pop()!;
        host.appendChild(block);
        if (host.scrollHeight <= innerHeight + 4) continue;

        const reserved = headerPresent ? 1 : 0;
        const bodyBefore = host.children.length - reserved > 1;

        // 列表按 li 边界拆分，避免长列表整块裁切或留下大片空白
        if (block.tagName === "UL" || block.tagName === "OL") {
          const items = Array.from(block.children).filter(
            (child): child is HTMLLIElement => child.tagName === "LI",
          );
          if (items.length > 0 && items.length === block.children.length) {
            const hostRect = host.getBoundingClientRect();
            let fitCount = 0;
            for (const item of items) {
              if (item.getBoundingClientRect().bottom <= hostRect.bottom + 1) {
                fitCount += 1;
              } else {
                break;
              }
            }
            // 只是底部外边距导致溢出时保留整块
            if (fitCount >= items.length) continue;

            const blockStyle = getComputedStyle(block);
            const outerHeight =
              block.getBoundingClientRect().height +
              (parseFloat(blockStyle.marginTop) || 0) +
              (parseFloat(blockStyle.marginBottom) || 0);
            const fitsFreshPage = outerHeight <= innerHeight + 4;

            // 列表整体能放进新的一页且当前页已有内容：整块移到下一页
            if (bodyBefore && fitsFreshPage) {
              block.remove();
              pushPage();
              stack.push(block);
              continue;
            }

            // 页底只剩一个列表项且列表较长：整块移到下一页，避免孤项
            if (bodyBefore && fitCount < 2 && items.length > 2) {
              block.remove();
              pushPage();
              stack.push(block);
              continue;
            }

            // 当前页连第一个列表项都放不下
            if (fitCount === 0) {
              if (bodyBefore) {
                block.remove();
                pushPage();
                stack.push(block);
                continue;
              }
              if (items.length === 1) {
                pushPage();
                continue;
              }
              fitCount = 1;
            }

            // 构造续页列表；有序列表通过 start 保持编号连续
            const suffix = block.cloneNode(true) as HTMLElement;
            const suffixChildren = Array.from(suffix.children);
            for (const child of suffixChildren.slice(0, fitCount)) child.remove();
            if (block.tagName === "OL") {
              const parsedStart = parseInt(block.getAttribute("start") ?? "", 10);
              const baseStart = Number.isFinite(parsedStart) ? parsedStart : 1;
              suffix.setAttribute("start", String(baseStart + fitCount));
            }
            for (const item of items.slice(fitCount)) item.remove();
            pushPage();
            stack.push(suffix);
            continue;
          }
        }

        // 不可拆分块仍按原策略整块移到下一页
        if (!isSplittableBlock(block)) {
          block.remove();
          if (bodyBefore) {
            pushPage();
            stack.push(block);
          } else {
            host.appendChild(block);
            pushPage();
          }
          continue;
        }

        const { entries, total } = collectTextEntries(block);
        if (total === 0) {
          block.remove();
          if (bodyBefore) {
            pushPage();
            stack.push(block);
          } else {
            host.appendChild(block);
            pushPage();
          }
          continue;
        }

        const blockRect = block.getBoundingClientRect();
        const computed = getComputedStyle(block);
        const padTop = parseFloat(computed.paddingTop) || 0;
        const padBottom = parseFloat(computed.paddingBottom) || 0;
        const parsedLineHeight = parseFloat(computed.lineHeight);
        const lineHeight =
          Number.isFinite(parsedLineHeight) && parsedLineHeight > 0
            ? parsedLineHeight
            : (parseFloat(computed.fontSize) || 16) * 1.5;
        const contentTop = blockRect.top + padTop;
        const contentHeight = Math.max(0, blockRect.height - padTop - padBottom);
        const totalLines = Math.max(1, Math.round(contentHeight / lineHeight));
        const hostRect = host.getBoundingClientRect();
        const available = hostRect.bottom - padBottom - contentTop;
        let linesFit = Math.max(0, Math.floor((available + 1) / lineHeight));

        // 文本行本身其实都放得下（只是底部外边距导致 scrollHeight 超出）时保留整块
        if (linesFit >= totalLines) continue;

        // 页底至少要放得下 2 行，否则整段挪到下一页，避免页底孤行
        if (linesFit < 2 && bodyBefore) {
          block.remove();
          pushPage();
          stack.push(block);
          continue;
        }

        // 避免下一页开头只剩 1 行
        if (totalLines - linesFit === 1 && linesFit > 2) linesFit -= 1;

        if (linesFit <= 0) {
          block.remove();
          if (bodyBefore) {
            pushPage();
            stack.push(block);
          } else {
            host.appendChild(block);
            pushPage();
          }
          continue;
        }

        const splitLimit = contentTop + linesFit * lineHeight + 1;
        const offset = maxFittingOffset(block, entries, total, splitLimit);
        if (offset <= 0 || offset >= total) {
          block.remove();
          if (bodyBefore) {
            pushPage();
            stack.push(block);
          } else {
            host.appendChild(block);
            pushPage();
          }
          continue;
        }

        const split = splitBlockAt(block, entries, offset);
        if (!split) {
          block.remove();
          pushPage();
          continue;
        }
        block.replaceWith(split.prefix);
        pushPage();
        stack.push(split.suffix);
      }

      if (host.children.length > 0) {
        pages.push({
          kind: "post",
          postId,
          title,
          date: blog.created_at,
          html: host.innerHTML,
        });
      }
      return pages;
    } finally {
      wrapper.remove();
    }
  }

  async function fetchContent(blogId: number, force = false) {
    const cached = cacheRef.current[blogId];
    if (!force && cached?.content) return cached.content;
    const res = await api.GET("/api/v1/blogs/{blog_id}", {
      params: { path: { blog_id: blogId } },
    });
    const raw = res.data?.data;
    if (!raw) throw new Error("篇章不存在");
    const rawFootprint = raw.footprint as
      | { id?: number; name?: string }
      | null
      | undefined;
    const footprintId = raw.footprint_id ?? rawFootprint?.id ?? null;
    const footprint = footprintId
      ? { id: footprintId, name: rawFootprint?.name || "足迹" }
      : null;
    const content: PostContent = {
      content: raw.content_md ?? null,
      access: raw.access,
      footprint,
      images: (raw.images ?? []) as PostImageMeta[],
    };
    cacheRef.current[blogId] = force ? { content } : { ...cached, content };
    return content;
  }

  async function loadChapter(index: number, force = false): Promise<ChapterData> {
    const blog = ordered[index];
    if (!blog?.id) throw new Error("篇章不存在");
    const blogId = blog.id;
    let content = cacheRef.current[blogId]?.content;
    if (!content || force) content = await fetchContent(blogId, force);
    let pages = force ? undefined : cacheRef.current[blogId]?.pages;
    if (!pages) {
      pages = await paginateChapter(blog, content);
      cacheRef.current[blogId] = { content, pages };
    }
    return { content, pages };
  }

  async function openChapterById(blogId: number, force = false) {
    const index = ordered.findIndex((blog) => blog.id === blogId);
    if (index < 0 || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setLoadError("");
    try {
      const data = await loadChapter(index, force);
      window.clearTimeout(flipTimer.current);
      setFlip(null);
      setActive({ index, ...data });
      setPos({ area: "chapter", index, spread: 0 });
    } catch {
      setLoadError("篇章加载失败，请稍后重试");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function startFlip(
    dir: 1 | -1,
    fromPages: Page[],
    toPages: Page[],
    target: Pos,
    nextChapter: ({ index: number } & ChapterData) | null,
  ) {
    window.clearTimeout(flipTimer.current);
    flipSeq.current += 1;
    setFlip({ seq: flipSeq.current, dir, fromPages, toPages });
    const applyTarget = () => {
      if (nextChapter) setActive(nextChapter);
      setPos(target);
    };
    const duration = isMobile ? 470 : 720;
    if (isMobile && dir < 0) {
      flipTimer.current = window.setTimeout(() => {
        applyTarget();
        setFlip(null);
      }, duration);
    } else {
      applyTarget();
      flipTimer.current = window.setTimeout(() => setFlip(null), duration);
    }
  }

  async function turn(delta: 1 | -1) {
    if (busyRef.current) return;
    const fromPages =
      pos.area === "front"
        ? frontSpreads[pos.spread] ?? []
        : activeSpreads[pos.spread] ?? [];
    let target: Pos | null = null;
    let nextIndex: number | null = null;
    let nextSpread: number | "last" = 0;

    if (pos.area === "front") {
      if (delta === 1) {
        if (pos.spread + 1 < frontSpreads.length) {
          target = { area: "front", spread: pos.spread + 1 };
        } else if (ordered.length > 0) {
          nextIndex = 0;
          nextSpread = 0;
        }
      } else if (pos.spread > 0) {
        target = { area: "front", spread: pos.spread - 1 };
      } else {
        return;
      }
    } else if (delta === 1) {
      const nextSpreadIndex = pos.spread + 1;
      const wouldBeTrailingBlank =
        !isMobile &&
        nextSpreadIndex === activeSpreads.length - 1 &&
        active !== null &&
        active.pages.length % 2 === 0 &&
        pos.index + 1 < ordered.length;
      if (wouldBeTrailingBlank) {
        // 本篇总页数为偶数：末页落在左页，右页直接拼上下一篇首页
        nextIndex = pos.index + 1;
        nextSpread = 0;
      } else if (nextSpreadIndex < activeSpreads.length) {
        target = { area: "chapter", index: pos.index, spread: nextSpreadIndex };
      } else if (pos.index + 1 < ordered.length) {
        nextIndex = pos.index + 1;
        nextSpread = 0;
      }
    } else if (pos.spread > 0) {
      target = { area: "chapter", index: pos.index, spread: pos.spread - 1 };
    } else if (pos.index > 0) {
      nextIndex = pos.index - 1;
      nextSpread = "last";
    } else {
      target = { area: "front", spread: Math.max(frontSpreads.length - 1, 0) };
    }

    if (nextIndex !== null) {
      busyRef.current = true;
      setBusy(true);
      setLoadError("");
      try {
        const data = await loadChapter(nextIndex);
        const spreads = chapterSpreadsFor(nextIndex, data.pages, isMobile);
        let targetSpread = 0;
        if (nextSpread === "last") {
          if (isMobile) {
            targetSpread = 0;
          } else if (data.pages.length % 2 === 0) {
            // 上一篇末页已与当前篇首页拼成一跨页，回退时到上一篇倒数第二个跨页
            targetSpread = Math.max(spreads.length - 2, 0);
          } else {
            targetSpread = Math.max(spreads.length - 1, 0);
          }
        }
        const toPages = spreads[targetSpread] ?? [];
        startFlip(
          delta,
          fromPages,
          toPages,
          { area: "chapter", index: nextIndex, spread: targetSpread },
          { index: nextIndex, ...data },
        );
      } catch {
        setLoadError("篇章加载失败，请稍后重试");
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
      return;
    }

    if (!target) return;
    const toPages =
      target.area === "front"
        ? frontSpreads[target.spread] ?? []
        : activeSpreads[target.spread] ?? [];
    startFlip(delta, fromPages, toPages, target, null);
  }

  // 预取并预排版相邻篇章，翻到边界跨页时可以直接拼上下一篇首页
  useEffect(() => {
    if (!opened || !fontsReady || !metrics) return;
    const targets: number[] = [];
    if (pos.area === "front") targets.push(0);
    else targets.push(pos.index - 1, pos.index + 1);
    for (const index of targets) {
      if (index < 0 || index >= ordered.length) continue;
      const blogId = ordered[index]?.id;
      if (!blogId || inflightRef.current.has(blogId)) continue;
      const cached = cacheRef.current[blogId];
      if (cached?.content && cached?.pages) continue;
      inflightRef.current.add(blogId);
      void loadChapter(index)
        .then(() => setCacheTick((tick) => tick + 1))
        .catch(() => undefined)
        .finally(() => inflightRef.current.delete(blogId));
    }
  }, [opened, fontsReady, metrics, pos, ordered]);

  // 通过 ?blog=id 进入时按需加载并定位到对应篇章
  const initialKey = initialBlog ? `${category.id}:${initialBlog}` : null;
  useEffect(() => {
    if (!opened || !fontsReady || !metrics || !initialKey || !initialBlog) return;
    if (initialHandledRef.current === initialKey) return;
    initialHandledRef.current = initialKey;
    void openChapterById(initialBlog);
  }, [opened, fontsReady, metrics, initialKey, initialBlog]);

  // 切换桌面/手机排版时丢弃旧的测量结果
  useEffect(() => {
    cacheRef.current = {};
    inflightRef.current.clear();
    setActive(null);
    setFlip(null);
    setPos((prev) => (prev.area === "chapter" ? { area: "front", spread: 0 } : prev));
  }, [isMobile]);

  const currentPages =
    pos.area === "front"
      ? frontSpreads[pos.spread] ?? []
      : activeSpreads[pos.spread] ?? [];

  // 评论跟随当前篇章：封面/目录评论分类，正文页评论该篇随笔
  const commentTarget = useMemo(() => {
    if (pos.area === "front" || !active) {
      return {
        type: "blog_category" as const,
        id: category.id!,
        title: category.name ?? "",
        restricted: false,
      };
    }
    const blog = ordered[pos.index];
    return {
      type: "blog" as const,
      id: blog?.id ?? 0,
      title: blog?.title ?? "",
      restricted: !active.content.access?.granted,
    };
  }, [pos, active, ordered, category]);

  // 便笺上的评论数：只算顶层评论，受限页面不显示
  const targetKey = `${commentTarget.type}-${commentTarget.id}`;
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    if (commentTarget.restricted || commentCounts[targetKey] !== undefined) return;
    let alive = true;
    void api
      .GET("/api/v1/comments", {
        params: {
          query: { target_type: commentTarget.type, target_id: commentTarget.id },
        },
      })
      .then(({ data }) => {
        if (!alive) return;
        const items = data?.data?.items ?? [];
        setCommentCounts((prev) => ({ ...prev, [targetKey]: items.length }));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [targetKey, commentTarget, commentCounts]);

  const commentCount = commentTarget.restricted ? null : commentCounts[targetKey];
  const currentFootprint =
    pos.area === "chapter" && active ? active.content.footprint ?? null : null;

  function closeComments() {
    setCommentsOpen(false);
    // 让下次打开时重新统计，避免新评论后数字不更新
    setCommentCounts((prev) => {
      if (prev[targetKey] === undefined) return prev;
      const next = { ...prev };
      delete next[targetKey];
      return next;
    });
  }

  const flipPages = useMemo(() => {
    if (!flip) return null;
    const { dir, fromPages, toPages } = flip;
    if (unit === 1) {
      // 单页：前进是当前页向左掀走；后退是上一页从左侧盖回来
      // 背面留白纸，避免翻动过程中把另一页的文字带到左侧
      return dir > 0
        ? { single: true, front: fromPages[0] ?? null, back: null }
        : { single: true, front: toPages[0] ?? null, back: null };
    }
    if (dir > 0) {
      return {
        single: false,
        front: fromPages[1] ?? null,
        back: toPages[0] ?? null,
      };
    }
    return {
      single: false,
      front: fromPages[0] ?? null,
      back: toPages[1] ?? null,
    };
  }, [flip, unit]);

  const atFirstSpread = pos.area === "front" && pos.spread === 0;
  const chapterCount =
    pos.area === "chapter" ? `${pos.index + 1}/${ordered.length}` : null;
  const prevChapterIndex =
    pos.area === "chapter" && pos.index > 0 ? pos.index - 1 : null;
  const nextChapterIndex =
    pos.area === "chapter" && pos.index < ordered.length - 1 ? pos.index + 1 : null;

  // 正文图片：占位模糊图/主色调先显示，原图加载完成后淡入；
  // 已加载过的图片（包括翻页时重新挂载的副本）在绘制前直接标记，避免先闪 LQIP
  useLayoutEffect(() => {
    if (!opened) return;
    const root = document.querySelector(".book-stage");
    if (!root) return;
    const cleanups: (() => void)[] = [];
    root.querySelectorAll<HTMLImageElement>(".book-content img").forEach((img) => {
      const mark = (cacheSrc: boolean) => {
        if (cacheSrc) loadedImageSrcsRef.current.add(img.src);
        img.classList.add("is-loaded");
      };
      if (
        loadedImageSrcsRef.current.has(img.src) ||
        (img.complete && img.naturalWidth > 0)
      ) {
        img.classList.add("is-instant");
        mark(true);
        return;
      }
      const onLoad = () => mark(true);
      const onError = () => mark(false);
      img.addEventListener("load", onLoad, { once: true });
      img.addEventListener("error", onError, { once: true });
      cleanups.push(() => {
        img.removeEventListener("load", onLoad);
        img.removeEventListener("error", onError);
      });
    });
    return () => cleanups.forEach((cleanup) => cleanup());
  }, [opened, pos, flip, active]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (commentsOpen || !opened) return;
      if (event.key === "ArrowRight") void turn(1);
      if (event.key === "ArrowLeft") {
        if (atFirstSpread) setOpened(false);
        else void turn(-1);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [turn, commentsOpen, opened, atFirstSpread]);

  const latestDate = blogs.length
    ? [...blogs].sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""))[0]
        ?.created_at
    : category.created_at;

  const recentTitles = [...blogs]
    .sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""))
    .slice(0, 3);

  useEffect(() => () => window.clearTimeout(flipTimer.current), []);

  function renderPage(page: Page) {
    if (page.kind === "cover") {
      return (
        <div className="book-page-body book-cover-full">
          {category.cover_url ? (
            <SmartImage
              src={category.cover_url}
              color={category.cover_color}
              lqip={category.cover_lqip}
              className="fill"
              alt={category.name}
            />
          ) : (
            <span className="book-cover-initial">{categoryName.slice(0, 1)}</span>
          )}
        </div>
      );
    }
    if (page.kind === "blank") {
      return <div className="book-page-body" />;
    }
    if (page.kind === "toc") {
      return (
        <div className="book-page-body">
          <p className="book-page-kicker">目录</p>
          <h2 className="book-page-title">CONTENTS</h2>
          <ol className="book-toc-list">
            {page.rows.map((row) => (
              <li key={row.key} className="book-toc-row">
                <button
                  type="button"
                  className="book-toc-link"
                  onClick={(event) => {
                    event.stopPropagation();
                    if (row.blogId) void openChapterById(row.blogId);
                    else setPos({ area: "front", spread: 0 });
                  }}
                >
                  <span className="book-toc-title">
                    {row.badge ? <em className="book-toc-badge">{row.badge}</em> : null}
                    {row.title}
                  </span>
                  <span className="book-toc-date">{formatDate(row.date)}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      );
    }
    if (page.kind === "locked") {
      return (
        <div className="book-page-body">
          <div className="book-chapter">
            <h2 className="book-chapter-title">{page.title}</h2>
            <p className="book-chapter-date">{formatDate(page.date)}</p>
          </div>
          <UnlockPanel
            postId={page.postId}
            access={page.access}
            onUnlocked={() => void openChapterById(page.postId, true)}
          />
        </div>
      );
    }
    return (
      <div className="book-page-body">
        <div
          className="book-content"
          style={bodyFont ? ({ "--bk-content-font": bodyFont } as CSSProperties) : undefined}
          onClick={(event) => {
            // 涂抹内容：点击任意片段展开/收起整段，不触发翻页
            if (event.target instanceof Element) {
              const spoiler = event.target.closest(".md-spoiler");
              if (spoiler) {
                event.stopPropagation();
                spoiler.classList.toggle("is-revealed");
                return;
              }
            }
            // 图片优先于翻页：点击正文图片时打开预览，不触发翻页
            if (event.target instanceof HTMLImageElement) {
              event.stopPropagation();
              const nodes = Array.from(event.currentTarget.querySelectorAll("img"));
              const images = nodes
                .map((node) => ({
                  url: node.getAttribute("src") ?? node.currentSrc ?? node.src,
                  alt: node.alt || undefined,
                }))
                .filter((image) => Boolean(image.url));
              if (images.length === 0) return;
              setPreview({
                images,
                index: Math.max(0, nodes.indexOf(event.target)),
              });
              return;
            }
            if ((event.target as HTMLElement).closest("a")) event.stopPropagation();
          }}
          dangerouslySetInnerHTML={{ __html: page.html }}
        />
      </div>
    );
  }

  // 合着的书：与书架单本样式一致
  if (!opened) {
    return (
      <div className="book-view">
        <header className="book-view-head">
          <div className="book-head-left">
            <Link to="/blog" className="back-link">
              ← 返回书架
            </Link>
            <Link to="/blog/timeline" className="essay-timeline-link">
              时间线
            </Link>
          </div>
          <p className="eyebrow">《{category.name}》</p>
        </header>

        <div className="book-closed">
          <button
            type="button"
            className={`shelf-book book-closed-book${flipping ? " is-flipping" : ""}`}
            onClick={() => {
              if (flipping) return;
              // 手机端没有悬停：点击先翻转，再翻到目录页
              if (window.matchMedia(MOBILE_QUERY).matches) {
                setFlipping(true);
                window.setTimeout(() => {
                  setFlipping(false);
                  setActive(null);
                  setPos({ area: "front", spread: 0 });
                  setOpened(true);
                }, 500);
                return;
              }
              setActive(null);
              setPos({ area: "front", spread: 0 });
              setOpened(true);
            }}
            aria-label={`翻开《${category.name}》`}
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
                  <span className="shelf-book-initial">{categoryName.slice(0, 1)}</span>
                )}
                <span className="shelf-book-grain" aria-hidden="true" />
                <span className="shelf-book-title" style={{ fontFamily: titleFont }}>
                  {category.name}
                </span>
                <span className="shelf-book-date">{category.blog_count} 篇</span>
              </span>
              <span className="shelf-book-side" aria-hidden="true">
                <span className="shelf-book-side-count">{formatDate(latestDate)}</span>
                {recentTitles.map((blog) => (
                  <span key={blog.id} className="shelf-book-side-title">
                    {blog.title}
                  </span>
                ))}
              </span>
            </span>
          </button>
          <p className="book-closed-hint">点击书籍翻开</p>
        </div>
      </div>
    );
  }

  return (
    <div className="book-view">
      <header className="book-view-head">
        <div className="book-head-left">
          <Link to="/blog" className="back-link">
            ← 返回书架
          </Link>
          <Link to="/blog/timeline" className="essay-timeline-link">
            时间线
          </Link>
        </div>
        <p className="eyebrow">
          《{category.name}》
          {chapterCount ? <span className="book-head-count">{chapterCount}</span> : null}
        </p>
      </header>

      <div className="book-stage">
        <div
          className={`book-spread${flip ? " is-turning" : ""}`}
          key={`${
            pos.area === "front" ? `f-${pos.spread}` : `c-${pos.index}-${pos.spread}`
          }-${unit}`}
        >
          {currentPages.map((page, index) => (
            <div
              key={index}
              ref={index === 0 ? pageRef : undefined}
              className={`book-page ${
                isMobile ? "single" : index === 0 ? "left" : "right"
              }`}
              onClick={(event) => {
                if (isMobile) {
                  // 手机端单页显示：靠左 30% 回翻，其余前进
                  const rect = event.currentTarget.getBoundingClientRect();
                  if (event.clientX - rect.left < rect.width * 0.3) {
                    if (atFirstSpread) setOpened(false);
                    else void turn(-1);
                  } else {
                    void turn(1);
                  }
                  return;
                }
                if (index === 0) {
                  // 目录跨页向左翻 → 合上书本，回到封面
                  if (atFirstSpread) setOpened(false);
                  else void turn(-1);
                } else {
                  void turn(1);
                }
              }}
            >
              {renderPage(page)}
            </div>
          ))}

          {flip && flipPages?.front ? (
            <>
              {/* 未被翻动的那一页先用上一跨页盖住，避免目标跨页内容提前露出 */}
              {!flipPages.single &&
                (() => {
                  const restIndex = flip.dir > 0 ? 0 : 1;
                  const restPage = flip.fromPages[restIndex];
                  if (!restPage) return null;
                  return (
                    <div
                      className={`book-turn-static ${restIndex === 0 ? "left" : "right"}`}
                      aria-hidden="true"
                    >
                      <div className={`book-page ${restIndex === 0 ? "left" : "right"}`}>
                        {renderPage(restPage)}
                      </div>
                    </div>
                  );
                })()}
              <div
                key={flip.seq}
                className={`book-turn${flipPages.single ? " single" : ""} ${
                  flip.dir > 0 ? "next" : "prev"
                }`}
                aria-hidden="true"
              >
                <div className="book-turn-face front">
                  <div
                    className={`book-page ${
                      flipPages.single ? "single" : flip.dir > 0 ? "right" : "left"
                    }`}
                  >
                    {renderPage(flipPages.front)}
                  </div>
                </div>
                <div className="book-turn-face back">
                  {flipPages.back ? (
                    <div
                      className={`book-page ${
                        flipPages.single ? "single" : flip.dir > 0 ? "left" : "right"
                      }`}
                    >
                      {renderPage(flipPages.back)}
                    </div>
                  ) : null}
                </div>
              </div>
            </>
          ) : null}
        </div>
        {busy || loadError ? (
          <div className="book-loading" role="status" aria-live="polite">
            {loadError || "加载中…"}
          </div>
        ) : null}
      </div>

      <div className="book-notes">
        <button
          type="button"
          className="book-note"
          onClick={() => {
            setOpened(false);
            setActive(null);
            setPos({ area: "front", spread: 0 });
          }}
        >
          <span className="book-note-pin" aria-hidden="true" />
          封面
        </button>
        <button
          type="button"
          className="book-note"
          onClick={() => setPos({ area: "front", spread: 0 })}
        >
          <span className="book-note-pin" aria-hidden="true" />
          目录
        </button>
        {prevChapterIndex !== null ? (
          <button
            type="button"
            className="book-note"
            title={`上一篇：${ordered[prevChapterIndex]?.title ?? ""}`}
            onClick={() => {
              const target = ordered[prevChapterIndex];
              if (target?.id) void openChapterById(target.id);
            }}
          >
            <span className="book-note-pin" aria-hidden="true" />
            前一篇
          </button>
        ) : null}
        {nextChapterIndex !== null ? (
          <button
            type="button"
            className="book-note"
            title={`下一篇：${ordered[nextChapterIndex]?.title ?? ""}`}
            onClick={() => {
              const target = ordered[nextChapterIndex];
              if (target?.id) void openChapterById(target.id);
            }}
          >
            <span className="book-note-pin" aria-hidden="true" />
            下一篇
          </button>
        ) : null}
        <button type="button" className="book-note" onClick={() => setCommentsOpen(true)}>
          <span className="book-note-pin" aria-hidden="true" />
          评论{commentCount === undefined || commentCount === null ? "" : ` (${commentCount})`}
        </button>
        {currentFootprint ? (
          <Link
            className="book-note"
            to={`/footprints/${currentFootprint.id}`}
            title={`查看足迹：${currentFootprint.name}`}
            aria-label={`查看关联足迹：${currentFootprint.name}`}
          >
            <span className="book-note-pin" aria-hidden="true" />
            足迹
          </Link>
        ) : null}
      </div>

      {commentsOpen ? (
        <div
          className="book-comments-mask"
          role="dialog"
          aria-modal="true"
          onClick={closeComments}
        >
          <div className="book-comments-panel" onClick={(event) => event.stopPropagation()}>
            <div className="book-comments-head">
              <h2>《{commentTarget.title}》的评论</h2>
              <button
                type="button"
                className="book-comments-close"
                onClick={closeComments}
                aria-label="关闭评论"
              >
                ×
              </button>
            </div>
            <div className="book-comments-body">
              <CommentSection
                key={`${commentTarget.type}-${commentTarget.id}`}
                targetType={commentTarget.type}
                targetId={commentTarget.id}
                canComment
              />
            </div>
          </div>
        </div>
      ) : null}

      {preview ? (
        <Lightbox
          images={preview.images}
          index={preview.index}
          onClose={() => setPreview(null)}
          onMove={(next) =>
            setPreview((value) => (value ? { ...value, index: next } : value))
          }
        />
      ) : null}
    </div>
  );
}
