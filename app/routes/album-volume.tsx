import { useCallback, useRef, useState } from "react";
import { Link, useNavigate, useRevalidator } from "react-router";

import { CommentSection } from "../components/comment-section";
import { Lightbox, type LightboxImage } from "../components/lightbox";
import { SmartImage } from "../components/smart-image";
import { api } from "../lib/api";
import type { components } from "../lib/schema";
import { pageMeta, rootConfig, summarize } from "../lib/seo";

type VolumeDetail = components["schemas"]["VolumeDetail"];
type VolumeItem = NonNullable<VolumeDetail["items"]>[number];

const ROTATIONS = [-3, 2, -1.5, 3, -2, 1.5, 2.5, -1];

const REASON_TEXT: Record<string, string> = {
  login_required: "这卷相册需要登录后查看。",
  verified_required: "这卷相册仅对通过审核的读者开放。",
  not_allowed: "这卷相册仅对指定读者开放。",
  owner_only: "这卷相册只有主人可见。",
};

export async function clientLoader({
  params,
}: {
  params: Record<string, string | undefined>;
}) {
  const volumeId = Number(params.volumeId);
  const { data, error } = await api.GET("/api/v1/volumes/{volume_id}", {
    params: { path: { volume_id: volumeId } },
  });
  if (error || !data?.data) {
    throw new Response("卷不存在", { status: 404 });
  }
  return { volume: data.data as VolumeDetail };
}

export function meta({
  loaderData,
  matches,
}: {
  loaderData?: { volume: VolumeDetail };
  matches?: readonly { id?: string; loaderData?: unknown }[];
}) {
  const volume = loaderData?.volume;
  const name = volume?.name;
  const album = volume?.album?.name;
  const accessType = volume?.access?.type ?? volume?.access_type;
  const restricted = Boolean(
    volume && (volume.restricted || accessType !== "public"),
  );
  return pageMeta(rootConfig(matches), {
    title: name ? `${name}${album ? ` · ${album}` : ""}` : "相册",
    description: restricted ? "" : summarize(volume?.description),
    publicPage: !restricted,
    noindex: restricted,
  });
}

function formatDay(value?: string | null) {
  if (!value) return "";
  return value.slice(0, 10).replace(/-/g, ".");
}

function rotationStyle(index: number): React.CSSProperties {
  const rot = ROTATIONS[index % ROTATIONS.length];
  return { "--rot": `${rot}deg` } as React.CSSProperties;
}

function isPhoto(item: VolumeItem) {
  return item.image_id != null && Boolean(item.url);
}

type ExifRow = { label: string; value: string };

function exifText(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

function exifRows(exif: VolumeItem["exif"]): ExifRow[] {
  if (!exif) return [];
  const rows: ExifRow[] = [];
  const add = (label: string, value: unknown) => {
    const text = exifText(value);
    if (text) rows.push({ label, value: text });
  };
  add("相机型号", exif.camera);
  add("镜头", exif.lens);
  add("光圈", exif.aperture);
  add("快门", exif.shutter);
  add("ISO", exif.iso);
  const focal = exifText(exif.focal_length);
  const focal35 = exifText(exif.focal_length_35mm);
  if (focal && focal35) {
    rows.push({ label: "焦距", value: `${focal}（等效 ${focal35}）` });
  } else if (focal) {
    rows.push({ label: "焦距", value: focal });
  } else if (focal35) {
    rows.push({ label: "焦距", value: `等效 ${focal35}` });
  }
  return rows;
}

export default function AlbumVolume({ loaderData }: { loaderData: { volume: VolumeDetail } }) {
  const { volume } = loaderData;
  const revalidator = useRevalidator();
  const navigate = useNavigate();
  const [preview, setPreview] = useState<number | null>(null);
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);

  const access = volume.access;
  const items = volume.items ?? [];
  const albumId = volume.album?.id ?? volume.album_id;
  const loginNext = encodeURIComponent(`/albums/${albumId}/${volume.id}`);
  const gallery: LightboxImage[] = [];
  const galleryIndex = new Map<number, number>();
  for (const item of items) {
    if (!isPhoto(item) || item.id == null) continue;
    galleryIndex.set(item.id, gallery.length);
    gallery.push({
      url: item.url ?? "",
      alt: item.description ?? "",
      color: item.dominant_color,
      lqip: item.lqip,
    });
  }
  const photoCount = gallery.length;
  const noteCount = items.length - photoCount;

  const closePreview = useCallback(() => setPreview(null), []);

  function onPageTouchStart(event: React.TouchEvent<HTMLElement>) {
    if (preview !== null) return;
    const touch = event.touches[0];
    if (!touch) return;
    swiped.current = false;
    touchStart.current = { x: touch.clientX, y: touch.clientY };
  }

  function onPageTouchEnd(event: React.TouchEvent<HTMLElement>) {
    if (preview !== null) return;
    const start = touchStart.current;
    touchStart.current = null;
    if (!start) return;
    const touch = event.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const targetId = dx > 0 ? volume.prev_id : volume.next_id;
    if (!targetId) return;
    swiped.current = true;
    window.setTimeout(() => {
      swiped.current = false;
    }, 350);
    navigate(`/albums/${albumId}/${targetId}`);
  }

  async function submitAnswer(event: React.FormEvent) {
    event.preventDefault();
    if (!answer.trim() || submitting) return;
    setSubmitting(true);
    setFeedback("");
    try {
      const { data } = await api.POST("/api/v1/access/unlock", {
        body: {
          content_type: "volume",
          content_id: volume.id ?? 0,
          answer: answer.trim(),
        },
      });
      if (data?.data?.granted) {
        revalidator.revalidate();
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
    <article
      className="album-volume-view"
      onTouchStart={onPageTouchStart}
      onTouchEnd={onPageTouchEnd}
    >
      <header className="album-volume-head">
        <div className="album-volume-head-left">
          <Link to={`/albums/${albumId}`} className="album-back-btn">
            ← 返回相册
          </Link>
          <h1>
            <span>{volume.name}</span>
          </h1>
          <div className="album-volume-meta">
            <span>{formatDay(volume.updated_at ?? volume.created_at)}</span>
            <span className="dot">·</span>
            <span>{photoCount} 张</span>
            {noteCount > 0 ? (
              <>
                <span className="dot">·</span>
                <span>{noteCount} 条便笺</span>
              </>
            ) : null}
            {volume.position && volume.total ? (
              <>
                <span className="dot">·</span>
                <span>
                  第 {volume.position} / {volume.total} 卷
                </span>
              </>
            ) : null}
            <span className="dot">·</span>
            <span>{volume.views ?? 0} 次浏览</span>
          </div>
          {volume.description ? (
            <p className="album-volume-desc">{volume.description}</p>
          ) : null}
        </div>

        <nav className="album-volume-pager" aria-label="上一卷下一卷">
          {volume.prev_id ? (
            <Link to={`/albums/${albumId}/${volume.prev_id}`}>← 上一卷</Link>
          ) : (
            <span className="disabled">← 上一卷</span>
          )}
          {volume.next_id ? (
            <Link to={`/albums/${albumId}/${volume.next_id}`}>下一卷 →</Link>
          ) : (
            <span className="disabled">下一卷 →</span>
          )}
        </nav>
      </header>

      {access?.granted ? (
        items.length === 0 ? (
          <p className="empty">这卷还没有照片或便笺。</p>
        ) : (
          <div className="album-wall">
            {items.map((item, index) => {
              if (!isPhoto(item)) {
                return (
                  <div
                    key={item.id ?? `note-${index}`}
                    className={`album-sticky note-tone-${index % 3}`}
                    style={rotationStyle(index + 2)}
                  >
                    <p>{item.description}</p>
                    {item.date ? (
                      <span className="sign">— {formatDay(item.date)}</span>
                    ) : null}
                  </div>
                );
              }
              const rows = exifRows(item.exif);
              return (
                <figure
                  key={item.id ?? `photo-${index}`}
                  className="album-polaroid"
                  style={rotationStyle(index)}
                >
                  <span
                    className={`album-tape tone-${index % 5}`}
                    aria-hidden="true"
                  />
                  <button
                    type="button"
                    className="album-photo"
                    onClick={() => {
                      if (swiped.current || item.id == null) return;
                      setPreview(galleryIndex.get(item.id) ?? null);
                    }}
                  >
                    <SmartImage
                      src={item.thumb400 ?? item.url ?? ""}
                      alt={item.description ?? ""}
                      color={item.dominant_color}
                      lqip={item.lqip}
                      width={item.width ?? undefined}
                      height={item.height ?? undefined}
                    />
                  </button>
                  <figcaption>
                    <span className="cap">{item.description ?? ""}</span>
                    <span className="photo-meta">
                      <span className="date">{formatDay(item.date)}</span>
                      {rows.length > 0 ? (
                        <span
                          className="exif-trigger"
                          tabIndex={0}
                          role="button"
                          aria-label="查看 EXIF 信息"
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path
                              d="M4 7.5h3l1.5-2h7L17 7.5h3a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 20 19H4a1.5 1.5 0 0 1-1.5-1.5V9A1.5 1.5 0 0 1 4 7.5Z"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.6"
                              strokeLinejoin="round"
                            />
                            <circle
                              cx="12"
                              cy="13.2"
                              r="3.1"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.6"
                            />
                          </svg>
                          <span className="exif-popover" role="tooltip">
                            {rows.map((row) => (
                              <span className="exif-row" key={row.label}>
                                <span className="exif-label">{row.label}</span>
                                <span className="exif-value">{row.value}</span>
                              </span>
                            ))}
                          </span>
                        </span>
                      ) : null}
                    </span>
                  </figcaption>
                </figure>
              );
            })}
          </div>
        )
      ) : (
        <section className="locked album-locked">
          <h2>这卷相册暂不可见</h2>
          <p>{REASON_TEXT[access?.reason ?? ""] ?? "当前身份没有访问权限。"}</p>
          {access?.reason === "answer_required" ? (
            <>
              <p className="question">问题：{access.question}</p>
              <form className="unlock-form" onSubmit={submitAnswer}>
                <input
                  value={answer}
                  onChange={(event) => setAnswer(event.target.value)}
                  placeholder="写下你的答案"
                  aria-label="答案"
                />
                <button type="submit" disabled={submitting}>
                  {submitting ? "验证中…" : "解锁查看"}
                </button>
              </form>
              {feedback ? <p className="feedback">{feedback}</p> : null}
            </>
          ) : (
            <p className="locked-hint">
              {access?.reason === "login_required" ? (
                <>
                  请先 <Link to={`/login?next=${loginNext}`}>登录</Link>{" "}
                  后再来翻阅这卷相册。
                </>
              ) : access?.reason === "verified_required" ? (
                <>
                  这卷相册仅对通过审核的读者开放，请前往{" "}
                  <Link to="/me">个人中心</Link> 查看审核状态。
                </>
              ) : (
                "如果这是你的账号权限，请稍后再来看看。"
              )}
            </p>
          )}
        </section>
      )}

      {access?.granted ? (
        <div className="album-comments-wrap">
          <CommentSection targetType="volume" targetId={volume.id ?? 0} canComment />
        </div>
      ) : null}

      {preview !== null && gallery[preview]?.url ? (
        <Lightbox
          images={gallery}
          index={preview}
          onClose={closePreview}
          onMove={setPreview}
        />
      ) : null}
    </article>
  );
}
