import { marked } from "marked";
import { useEffect, useRef, useState } from "react";

import { Lightbox, type LightboxImage } from "../components/lightbox";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

type LayoutKind = "two" | "three" | "left-right" | "right-left";

function renderImageLayout(text: string): string {
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const first = lines.shift() ?? "two";
  const layout: LayoutKind =
    first === "three" || first === "left-right" || first === "right-left" ? first : "two";
  const images = lines
    .map((line) => /^!\[([^\]]*)\]\((\S+?)(?:\s+"[^"]*")?\)$/.exec(line))
    .filter((match): match is RegExpExecArray => Boolean(match))
    .map((match) => ({
      alt: match[1] ?? "",
      src: match[2] ?? "",
    }));
  if (images.length === 0) return "";

  const imageHtml = (image: { alt: string; src: string }) =>
    `<img src="${escapeHtml(image.src)}" alt="${escapeHtml(image.alt)}" loading="lazy" decoding="async">`;

  if (layout === "left-right" || layout === "right-left") {
    const [main, ...rest] = images;
    const mainHtml = `<div class="img-layout__main">${main ? imageHtml(main) : ""}</div>`;
    const stackHtml = `<div class="img-layout__stack">${rest.map(imageHtml).join("")}</div>`;
    return `<div class="img-layout img-layout--${layout}">${
      layout === "left-right" ? mainHtml + stackHtml : stackHtml + mainHtml
    }</div>`;
  }

  return `<div class="img-layout img-layout--${layout}">${images.map(imageHtml).join("")}</div>`;
}

marked.use({
  extensions: [
    {
      name: "imgLayout",
      level: "block",
      start(src: string) {
        return src.indexOf("```img-layout");
      },
      tokenizer(src: string) {
        const match = /^```img-layout[ \t]*\n([\s\S]*?)```(?:\n|$)/.exec(src);
        if (!match) return undefined;
        return { type: "imgLayout", raw: match[0], text: match[1] ?? "" };
      },
      renderer(token) {
        return renderImageLayout(token.text ?? "");
      },
    },
    {
      name: "spoiler",
      level: "inline",
      start(src: string) {
        return src.indexOf("||");
      },
      tokenizer(src: string) {
        const match = /^\|\|([^|]+?)\|\|/.exec(src);
        if (!match) return undefined;
        return { type: "spoiler", raw: match[0], text: match[1] ?? "" };
      },
      renderer(token) {
        return `<span class="md-spoiler" title="点击显示隐藏内容">${escapeHtml(token.text ?? "")}</span>`;
      },
    },
  ],
});

type MarkdownImageMeta = {
  hash?: string | null;
  dominant_color?: string | null;
  lqip?: string | null;
};

function hashFromImageSrc(src: string): string | null {
  const match = /([0-9a-f]{64})\.(?:jpe?g|png|webp|gif|avif)/i.exec(src);
  return match ? match[1].toLowerCase() : null;
}

function enhanceImages(html: string, metaByHash?: Map<string, MarkdownImageMeta>): string {
  return html.replace(
    /<img\b([^>]*?)(\s*\/?)>/gi,
    (_match, attrs: string, close: string) => {
      let extra = "";
      if (!/\bloading\s*=/i.test(attrs)) extra += ' loading="lazy"';
      if (!/\bdecoding\s*=/i.test(attrs)) extra += ' decoding="async"';
      if (!metaByHash || metaByHash.size === 0) {
        return `<img${attrs}${extra}${close}>`;
      }
      const srcMatch =
        /\bsrc\s*=\s*"([^"]*)"/i.exec(attrs) ?? /\bsrc\s*=\s*'([^']*)'/i.exec(attrs);
      const hash = srcMatch ? hashFromImageSrc(srcMatch[1]) : null;
      const meta = hash ? metaByHash.get(hash) : null;
      if (!meta || (!meta.dominant_color && !meta.lqip)) {
        return `<img${attrs}${extra}${close}>`;
      }
      const styles: string[] = [];
      if (meta.dominant_color) {
        styles.push(`background-color:${escapeHtml(meta.dominant_color)}`);
      }
      if (meta.lqip) {
        styles.push(`background-image:url(${escapeHtml(meta.lqip)})`);
      }
      return `<span class="md-smart-image" style="${styles.join(";")}"><img${attrs}${extra}${close}></span>`;
    },
  );
}

export function Markdown({
  content,
  showImageCaptions = false,
  lightboxTheme,
  imageMeta,
}: {
  content: string;
  showImageCaptions?: boolean;
  lightboxTheme?: "default" | "cyber";
  imageMeta?: MarkdownImageMeta[];
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<{ images: LightboxImage[]; index: number } | null>(
    null,
  );
  const metaByHash = new Map<string, MarkdownImageMeta>();
  for (const item of imageMeta ?? []) {
    if (item.hash) metaByHash.set(item.hash.toLowerCase(), item);
  }
  const html = enhanceImages(
    marked.parse(content, { async: false }) as string,
    metaByHash,
  );

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    const cleanups: (() => void)[] = [];
    root.querySelectorAll<HTMLElement>(".md-smart-image").forEach((wrapper) => {
      const img = wrapper.querySelector("img");
      const mark = () => wrapper.classList.add("is-loaded");
      if (!img || (img.complete && img.naturalWidth > 0)) {
        mark();
        return;
      }
      img.addEventListener("load", mark, { once: true });
      img.addEventListener("error", mark, { once: true });
      cleanups.push(() => {
        img.removeEventListener("load", mark);
        img.removeEventListener("error", mark);
      });
    });
    return () => cleanups.forEach((dispose) => dispose());
  }, [html]);

  useEffect(() => {
    if (!showImageCaptions) return;
    const root = containerRef.current;
    if (!root) return;
    root.querySelectorAll("img").forEach((img) => {
      if (img.closest("figure.md-figure")) return;
      const caption = (img.getAttribute("alt") ?? "").trim();
      if (!caption) return;
      const figure = document.createElement("figure");
      figure.className = "md-figure";
      const wrapper = img.closest<HTMLElement>(".md-smart-image");
      const target: Element = wrapper ?? img;
      target.replaceWith(figure);
      figure.appendChild(target);
      const text = document.createElement("figcaption");
      text.textContent = caption;
      figure.appendChild(text);
    });
  }, [content, showImageCaptions]);

  function handleClick(event: React.MouseEvent<HTMLDivElement>) {
    const target = event.target;
    if (!containerRef.current?.contains(target as Node)) return;
    if (target instanceof HTMLElement) {
      const spoiler = target.closest<HTMLElement>(".md-spoiler");
      if (spoiler) {
        spoiler.classList.toggle("is-revealed");
        return;
      }
    }
    if (!(target instanceof HTMLImageElement)) {
      return;
    }
    const nodes = Array.from(containerRef.current.querySelectorAll("img"));
    const images = nodes
      .map((node) => ({
        url: node.getAttribute("src") ?? node.currentSrc ?? node.src,
        alt: node.alt || undefined,
      }))
      .filter((image) => Boolean(image.url));
    if (images.length === 0) return;
    const index = Math.max(0, nodes.indexOf(target));
    setPreview({ images, index: Math.min(index, images.length - 1) });
  }

  return (
    <>
      <div
        ref={containerRef}
        className="markdown-body"
        onClick={handleClick}
        dangerouslySetInnerHTML={{ __html: html }}
      />
      {preview ? (
        <Lightbox
          images={preview.images}
          index={preview.index}
          theme={lightboxTheme}
          onClose={() => setPreview(null)}
          onMove={(next) =>
            setPreview((current) => (current ? { ...current, index: next } : current))
          }
        />
      ) : null}
    </>
  );
}

export function formatDate(value?: string | null): string {
  if (!value) return "";
  return value.slice(0, 10);
}
