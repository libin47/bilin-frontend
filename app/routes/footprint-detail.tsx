import { useMemo } from "react";
import { Link, useNavigate } from "react-router";

import { CommentSection } from "../components/comment-section";
import {
  type ChartBreadcrumb,
  type ChartBoundary,
  type ChartMarker,
  type ChartRegion,
  type ChartRoute,
  FootprintChartMap,
  suggestMapAdcode,
} from "../components/footprint-map";
import { SmartImage } from "../components/smart-image";
import { api } from "../lib/api";
import type { components } from "../lib/schema";
import { pageMeta, rootConfig, summarize } from "../lib/seo";

type RawDetail = components["schemas"]["FootprintDetail"];
type RawBrief = components["schemas"]["FootprintBrief"];
type RawBlog = components["schemas"]["FootprintBlog"];
type RawTripBrief = components["schemas"]["TripBrief"];
type RawMap = components["schemas"]["MapOverview"];

type SiblingRow = {
  id: number;
  type: string;
  current: boolean;
  arrive_date: string | null;
  leave_date: string | null;
  city: string;
  district: string | null;
  adcode: string | null;
  lat: number | null;
  lng: number | null;
  tile_name: string | null;
  title: string | null;
  cover_url: string | null;
  cover_color: string | null;
  cover_lqip: string | null;
  sort: number;
};

type FootprintView = SiblingRow & {
  trip_id: number;
  description: string;
  blog_count: number;
  position: number | null;
  prev_id: number | null;
  next_id: number | null;
  prev: SiblingRow | null;
  next: SiblingRow | null;
  siblings: SiblingRow[];
  trip: { id: number; name: string; start_date: string | null; end_date: string | null } | null;
  blogs: {
    id: number;
    title: string;
    category_id: number;
    created_at: string | null;
  }[];
};

function normalizeSibling(raw: RawBrief): SiblingRow {
  return {
    id: raw.id ?? 0,
    type: raw.type ?? "travel",
    current: Boolean(raw.current),
    arrive_date: raw.arrive_date ?? null,
    leave_date: raw.leave_date ?? null,
    city: raw.city ?? "",
    district: raw.district ?? null,
    adcode: raw.adcode ?? null,
    lat: raw.lat ?? null,
    lng: raw.lng ?? null,
    tile_name: raw.tile_name ?? null,
    title: raw.title ?? null,
    cover_url: raw.cover_url ?? null,
    cover_color: raw.cover_color ?? null,
    cover_lqip: raw.cover_lqip ?? null,
    sort: raw.sort ?? 0,
  };
}

function normalizeBlog(raw: RawBlog) {
  return {
    id: raw.id ?? 0,
    title: raw.title ?? "",
    category_id: raw.category_id ?? 0,
    created_at: raw.created_at ?? null,
  };
}

export async function clientLoader({
  params,
  request,
}: {
  params: Record<string, string | undefined>;
  request: Request;
}) {
  const footprintId = Number(params.footprintId);
  const detailResult = await api.GET("/api/v1/footprints/{footprint_id}", {
    params: { path: { footprint_id: footprintId } },
  });
  const raw = detailResult.data?.data as RawDetail | undefined;
  if (detailResult.error || !raw) {
    throw new Response("足迹不存在", { status: 404 });
  }
  const rawTrip = raw.trip as RawTripBrief | null | undefined;
  const base = normalizeSibling({
    id: raw.id,
    trip_id: raw.trip_id,
    type: raw.type,
    current: raw.current,
    arrive_date: raw.arrive_date,
    leave_date: raw.leave_date,
    city: raw.city,
    district: raw.district,
    adcode: raw.adcode,
    lat: raw.lat,
    lng: raw.lng,
    tile_name: raw.tile_name,
    title: raw.title,
    cover_url: raw.cover_url,
    cover_color: raw.cover_color,
    cover_lqip: raw.cover_lqip,
    sort: raw.sort,
  });
  const footprint: FootprintView = {
    ...base,
    trip_id: raw.trip_id ?? 0,
    description: raw.description ?? "",
    blog_count: raw.blog_count ?? 0,
    position: raw.position ?? null,
    prev_id: raw.prev_id ?? null,
    next_id: raw.next_id ?? null,
    prev: raw.prev
      ? normalizeSibling(raw.prev as RawBrief)
      : null,
    next: raw.next
      ? normalizeSibling(raw.next as RawBrief)
      : null,
    siblings: (raw.siblings ?? []).map(normalizeSibling),
    trip: rawTrip
      ? {
          id: rawTrip.id ?? 0,
          name: rawTrip.name ?? "",
          start_date: rawTrip.start_date ?? null,
          end_date: rawTrip.end_date ?? null,
        }
      : null,
    blogs: (raw.blogs ?? []).map(normalizeBlog),
  };
  const places = footprint.siblings.length > 0 ? footprint.siblings : [footprint];
  const autoAdcode = suggestMapAdcode(places);
  const requested = new URL(request.url).searchParams.get("adcode");
  const adcode = requested && /^\d{6}$/.test(requested) ? requested : autoAdcode;
  const mapResult = await api.GET("/api/v1/map/overview", {
    params: { query: { adcode } },
  });
  let mapRaw = mapResult.data?.data as RawMap | undefined;
  if (mapResult.error || !mapRaw) {
    const fallback = await api.GET("/api/v1/map/overview");
    mapRaw = fallback.data?.data as RawMap | undefined;
  }
  return {
    footprint,
    boundary: (mapRaw?.boundary ?? null) as ChartBoundary | null,
    regions: (mapRaw?.regions ?? []) as ChartRegion[],
    breadcrumb: (mapRaw?.breadcrumb ?? []) as ChartBreadcrumb[],
    level: mapRaw?.level ?? "country",
  };
}

export function meta({
  loaderData,
  matches,
}: {
  loaderData?: { footprint: FootprintView };
  matches?: readonly { id?: string; loaderData?: unknown }[];
}) {
  const footprint = loaderData?.footprint;
  return pageMeta(rootConfig(matches), {
    title: footprint?.title || footprint?.tile_name || "足迹",
    description: summarize(footprint?.description),
  });
}

function footName(item: {
  title?: string | null;
  tile_name?: string | null;
  city?: string | null;
  district?: string | null;
}) {
  return (
    item.title ||
    item.tile_name ||
    [item.city, item.district].filter(Boolean).join(" · ") ||
    "未命名足迹"
  );
}

function formatYMD(value?: string | null) {
  if (!value) return "";
  return value.slice(0, 10).replace(/-/g, ".");
}

function typeLabel(item: { type: string; current: boolean }) {
  if (item.current) return "现居";
  return item.type === "stay" ? "常驻" : "旅行";
}

function stayDays(arrive: string | null, leave: string | null) {
  if (!arrive) return null;
  const from = Date.parse(arrive.slice(0, 10));
  const to = leave ? Date.parse(leave.slice(0, 10)) : Date.now();
  if (!Number.isFinite(from) || !Number.isFinite(to)) return null;
  const days = Math.max(1, Math.round((to - from) / 86400000) + 1);
  return days;
}

function degreeText(lat: number, lng: number) {
  const latDir = lat >= 0 ? "N" : "S";
  const lngDir = lng >= 0 ? "E" : "W";
  const fmt = (value: number) => {
    const abs = Math.abs(value);
    const degree = Math.floor(abs);
    const minute = Math.round((abs - degree) * 60);
    return `${degree}°${String(minute).padStart(2, "0")}′`;
  };
  return `${latDir} ${fmt(lat)} · ${lngDir} ${fmt(lng)}`;
}

export default function FootprintDetailPage({
  loaderData,
}: {
  loaderData: {
    footprint: FootprintView;
    boundary: ChartBoundary | null;
    regions: ChartRegion[];
    breadcrumb: ChartBreadcrumb[];
    level: string;
  };
}) {
  const { footprint, boundary, regions, breadcrumb, level } = loaderData;
  const navigate = useNavigate();

  const siblings = useMemo(
    () =>
      [...footprint.siblings].sort(
        (a, b) => a.sort - b.sort || a.id - b.id,
      ),
    [footprint.siblings],
  );
  const visitedPlaces = useMemo(
    () => (siblings.length > 0 ? siblings : [footprint]),
    [siblings, footprint],
  );
  const autoAdcode = useMemo(
    () => suggestMapAdcode(visitedPlaces),
    [visitedPlaces],
  );
  const goAdcode = (adcode: string) =>
    navigate(
      adcode === autoAdcode
        ? `/footprints/${footprint.id}`
        : `/footprints/${footprint.id}?adcode=${adcode}`,
    );
  const total = siblings.length || 1;
  const currentIndex = siblings.findIndex((item) => item.id === footprint.id);
  const position = footprint.position ?? (currentIndex >= 0 ? currentIndex + 1 : 1);

  const markers: ChartMarker[] = useMemo(() => {
    const rows = siblings.length > 0
      ? siblings
      : [
          {
            id: footprint.id,
            type: footprint.type,
            current: footprint.current,
            arrive_date: footprint.arrive_date,
            leave_date: footprint.leave_date,
            city: footprint.city,
            district: footprint.district,
            lat: footprint.lat,
            lng: footprint.lng,
            tile_name: footprint.tile_name,
            title: footprint.title,
            cover_url: footprint.cover_url,
            sort: footprint.sort,
          },
        ];
    const result: ChartMarker[] = [];
    rows.forEach((item, index) => {
      if (typeof item.lat !== "number" || typeof item.lng !== "number") return;
      const name = footName(item);
      if (item.id === footprint.id) {
        result.push({
          id: `current-${item.id}`,
          lat: item.lat,
          lng: item.lng,
          label: name,
          type: "fp-current",
          number: position,
        });
      } else if (item.id === footprint.prev_id) {
        result.push({
          id: item.id,
          lat: item.lat,
          lng: item.lng,
          label: name,
          type: "fp-neighbor",
          prefix: "上一站",
          number: index + 1,
          href: `/footprints/${item.id}`,
        });
      } else if (item.id === footprint.next_id) {
        result.push({
          id: item.id,
          lat: item.lat,
          lng: item.lng,
          label: name,
          type: "fp-neighbor",
          prefix: "下一站",
          number: index + 1,
          href: `/footprints/${item.id}`,
        });
      } else {
        result.push({
          id: item.id,
          lat: item.lat,
          lng: item.lng,
          label: name,
          type: "fp-sibling",
          href: `/footprints/${item.id}`,
        });
      }
    });
    return result;
  }, [siblings, footprint, position]);

  const routes: ChartRoute[] = useMemo(() => {
    const rows = siblings.length > 0 ? siblings : [footprint];
    return [
      {
        id: `trip-${footprint.trip_id}`,
        points: rows
          .filter(
            (item) =>
              typeof item.lat === "number" && typeof item.lng === "number",
          )
          .map((item) => ({ lat: item.lat, lng: item.lng })),
      },
    ];
  }, [siblings, footprint]);

  const centerText =
    typeof footprint.lat === "number" && typeof footprint.lng === "number"
      ? degreeText(footprint.lat, footprint.lng)
      : "FOOTPRINT MAP";

  const days = stayDays(footprint.arrive_date, footprint.leave_date);
  const positionLabel =
    currentIndex === 0
      ? "起点"
      : currentIndex === siblings.length - 1 && siblings.length > 1
        ? "终点"
        : "途经";
  const cover = footprint.cover_url;
  const initial = (footprint.city || footName(footprint)).slice(0, 1) || "足";
  const parentLink = footprint.trip
    ? `/trips/${footprint.trip.id}`
    : "/footprints";
  const parentLabel = footprint.trip
    ? `返回「${footprint.trip.name}」`
    : "返回足迹总览";

  return (
    <article className="fpx-page fpx-fp-page">
      <header className="fpx-header fpx-fp-header">
        <div className="fpx-header-left">
          <Link to={parentLink} className="fpx-back-btn">
            ← {parentLabel}
          </Link>
          <p className="fpx-kicker">
            Footprint · No. {String(position).padStart(2, "0")}
            {footprint.trip ? ` / ${footprint.trip.name}` : ""}
          </p>
          <h1 className="fpx-title">{footName(footprint)}</h1>
          <div className="fpx-meta-line">
            <span>
              抵达 <b>{formatYMD(footprint.arrive_date) || "——"}</b>
            </span>
            <span className="dot">·</span>
            <span>
              离开{" "}
              <b>
                {footprint.leave_date
                  ? formatYMD(footprint.leave_date)
                  : "至今"}
              </b>
            </span>
            <span className="dot">·</span>
            <span>{days ? `${days} 天` : footprint.leave_date ? "当日" : "停留中"}</span>
          </div>
        </div>
      </header>

      <section className="fpx-map-wrap">
        <FootprintChartMap
          boundary={boundary}
          regions={regions}
          visitedPlaces={visitedPlaces}
          level={level}
          breadcrumb={breadcrumb}
          onSelectAdcode={goAdcode}
          markers={markers}
          routes={routes}
          variant="footprint"
          chartTitle={centerText}
          filterLabel={footprint.trip?.name ?? footName(footprint)}
          stamp={`FP\n${String(position).padStart(2, "0")}\n★`}
        />
      </section>

      <section className="fpx-info-wrap">
        <div className="fpx-info-card fpx-fp-info-card">
          <div className={`fpx-info-cover fpx-scene-${footprint.id % 5}`}>
            {cover ? (
              <SmartImage
                src={cover}
                color={footprint.cover_color}
                lqip={footprint.cover_lqip}
                className="fill"
                alt=""
              />
            ) : null}
            <span className="fpx-cover-tag">Cover</span>
            <span className="fpx-cover-order">
              第 {position} 站 / 共 {total} 站
            </span>
            <span className="fpx-cover-glyph">{initial}</span>
          </div>
          <div className="fpx-info-body">
            <div className="fpx-type-row">
              <span className={`fpx-type-badge ${footprint.current ? "current" : footprint.type}`}>
                {typeLabel(footprint)} · {positionLabel}
              </span>
              {footprint.trip ? (
                <Link
                  className="fpx-trip-badge"
                  to={`/trips/${footprint.trip.id}`}
                >
                  {footprint.trip.name}
                </Link>
              ) : null}
            </div>
            <h2>{footName(footprint)}</h2>
            <p className="fpx-fp-place">
              {[footprint.city, footprint.district]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {footprint.description ? (
              <p className="fpx-fp-desc">{footprint.description}</p>
            ) : null}
            <div className="fpx-meta-grid">
              <div>
                <span>抵达 Arrive</span>
                <strong className="accent">
                  {formatYMD(footprint.arrive_date) || "——"}
                </strong>
              </div>
              <div>
                <span>离开 Leave</span>
                <strong>
                  {footprint.leave_date
                    ? formatYMD(footprint.leave_date)
                    : "至今"}
                </strong>
              </div>
              <div>
                <span>停留 Stay</span>
                <strong>
                  {days
                    ? `${days} 天`
                    : footprint.leave_date
                      ? "当日"
                      : "停留中"}
                </strong>
              </div>
              <div>
                <span>坐标 GPS</span>
                <strong>
                  {typeof footprint.lat === "number" &&
                  typeof footprint.lng === "number"
                    ? `${footprint.lat.toFixed(2)}°, ${footprint.lng.toFixed(2)}°`
                    : "未记录"}
                </strong>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="fpx-step-nav" aria-label="上一站下一站">
        {footprint.prev ? (
          <Link
            className="fpx-nav-card prev"
            to={`/footprints/${footprint.prev.id}`}
          >
            <div
              className={`fpx-nav-thumb fpx-scene-${(footprint.prev.id ?? 0) % 5}`}
            >
              {footprint.prev.cover_url ? (
                <SmartImage
                  src={footprint.prev.cover_url}
                  color={footprint.prev.cover_color}
                  lqip={footprint.prev.cover_lqip}
                  className="fill"
                  alt=""
                />
              ) : (
                <span>{(footprint.prev.city || "足").slice(0, 1)}</span>
              )}
            </div>
            <div className="fpx-nav-body">
              <div className="fpx-nav-role">← 上一站 Prev</div>
              <h3>{footName(footprint.prev)}</h3>
              <p>
                {[footprint.prev.city, footprint.prev.district]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          </Link>
        ) : (
          <div className="fpx-nav-card disabled prev">
            <div className="fpx-nav-body">
              <div className="fpx-nav-role">← 上一站 Prev</div>
              <h3>已是起点</h3>
            </div>
          </div>
        )}

        {footprint.next ? (
          <Link
            className="fpx-nav-card next"
            to={`/footprints/${footprint.next.id}`}
          >
            <div
              className={`fpx-nav-thumb fpx-scene-${(footprint.next.id ?? 0) % 5}`}
            >
              {footprint.next.cover_url ? (
                <SmartImage
                  src={footprint.next.cover_url}
                  color={footprint.next.cover_color}
                  lqip={footprint.next.cover_lqip}
                  className="fill"
                  alt=""
                />
              ) : (
                <span>{(footprint.next.city || "足").slice(0, 1)}</span>
              )}
            </div>
            <div className="fpx-nav-body">
              <div className="fpx-nav-role">下一站 Next →</div>
              <h3>{footName(footprint.next)}</h3>
              <p>
                {[footprint.next.city, footprint.next.district]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          </Link>
        ) : (
          <div className="fpx-nav-card disabled next">
            <div className="fpx-nav-body">
              <div className="fpx-nav-role">下一站 Next →</div>
              <h3>已是终点</h3>
            </div>
          </div>
        )}
      </section>

      {footprint.blogs.length > 0 ? (
        <section className="fpx-blogs" aria-label="关联博客">
          <div className="fpx-section-head">
            <h2>关联博客</h2>
            <span>{footprint.blogs.length} 篇</span>
          </div>
          <div className="fpx-blog-list">
            {footprint.blogs.map((blog) => (
              <Link
                key={blog.id}
                className="fpx-blog-item"
                to={`/blog/${blog.category_id}/book?blog=${blog.id}`}
              >
                <div className="fpx-blog-date">
                  {formatYMD(blog.created_at) || "——"}
                </div>
                <h3>{blog.title}</h3>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <div className="fpx-comments-wrap">
        <CommentSection
          targetType="footprint"
          targetId={footprint.id}
          canComment
        />
      </div>
    </article>
  );
}
