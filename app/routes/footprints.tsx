import { useMemo, useState } from "react";
import { Link, useNavigate, useOutletContext } from "react-router";

import {
  type ChartBreadcrumb,
  type ChartBoundary,
  type ChartMarker,
  type ChartRegion,
  type ChartRoute,
  FootprintChartMap,
} from "../components/footprint-map";
import { SmartImage } from "../components/smart-image";
import { api } from "../lib/api";
import type { components } from "../lib/schema";
import { pageMeta, rootConfig } from "../lib/seo";

type MapOverview = components["schemas"]["MapOverview"];
type RawFootprint = NonNullable<MapOverview["footprints"]>[number];
type RawTrip = NonNullable<MapOverview["trips"]>[number];
type SiteConfig = components["schemas"]["SiteConfig"];

const FALLBACK_DESC =
  "海图上被涂色的地方，都是住过或路过的地方。有些只待了两天，有些至今还在。";

type FootprintRow = {
  id: number;
  trip_id: number;
  type: string;
  current: boolean;
  ongoing: boolean;
  arrive_date: string | null;
  leave_date: string | null;
  city: string;
  district: string | null;
  adcode: string | null;
  lat: number | null;
  lng: number | null;
  tile_name: string | null;
  title: string | null;
  description: string;
  cover_url: string | null;
  cover_color: string | null;
  cover_lqip: string | null;
  blog_count: number;
  sort: number;
};

type TripRow = {
  id: number;
  name: string;
  description: string;
  start_date: string | null;
  end_date: string | null;
  footprint_count: number;
};

function normalizeFootprint(raw: RawFootprint): FootprintRow {
  return {
    id: raw.id ?? 0,
    trip_id: raw.trip_id ?? 0,
    type: raw.type ?? "travel",
    current: Boolean(raw.current),
    ongoing: Boolean(raw.ongoing),
    arrive_date: raw.arrive_date ?? null,
    leave_date: raw.leave_date ?? null,
    city: raw.city ?? "",
    district: raw.district ?? null,
    adcode: raw.adcode ?? null,
    lat: raw.lat ?? null,
    lng: raw.lng ?? null,
    tile_name: raw.tile_name ?? null,
    title: raw.title ?? null,
    description: raw.description ?? "",
    cover_url: raw.cover_url ?? null,
    cover_color: raw.cover_color ?? null,
    cover_lqip: raw.cover_lqip ?? null,
    blog_count: raw.blog_count ?? 0,
    sort: raw.sort ?? 0,
  };
}

function normalizeTrip(raw: RawTrip): TripRow {
  return {
    id: raw.id ?? 0,
    name: raw.name ?? "",
    description: raw.description ?? "",
    start_date: raw.start_date ?? null,
    end_date: raw.end_date ?? null,
    footprint_count: raw.footprint_count ?? 0,
  };
}

const DEFAULT_ADCODE = "100000";

function readAdcode(request: Request) {
  const raw = new URL(request.url).searchParams.get("adcode");
  return raw && /^\d{6}$/.test(raw) ? raw : DEFAULT_ADCODE;
}

export async function clientLoader({ request }: { request: Request }) {
  const adcode = readAdcode(request);
  const basePromise = api.GET("/api/v1/map/overview");
  const mapPromise =
    adcode === DEFAULT_ADCODE
      ? basePromise
      : api.GET("/api/v1/map/overview", { params: { query: { adcode } } });
  const [baseResult, mapResult] = await Promise.all([basePromise, mapPromise]);
  const baseRaw = baseResult.data?.data as MapOverview | undefined;
  if (baseResult.error || !baseRaw) {
    throw new Response("地图数据暂时不可用，请稍后再试。", { status: 503 });
  }
  let mapRaw = mapResult.data?.data as MapOverview | undefined;
  if (mapResult.error || !mapRaw) mapRaw = baseRaw;
  return {
    boundary: (mapRaw.boundary ?? null) as ChartBoundary | null,
    regions: (mapRaw.regions ?? []) as ChartRegion[],
    breadcrumb: (mapRaw.breadcrumb ?? []) as ChartBreadcrumb[],
    level: mapRaw.level ?? "country",
    footprints: (baseRaw.footprints ?? []).map(normalizeFootprint),
    trips: (baseRaw.trips ?? []).map(normalizeTrip),
  };
}

export function meta({
  matches,
}: {
  matches?: readonly { id?: string; loaderData?: unknown }[];
}) {
  return pageMeta(rootConfig(matches), {
    title: "世界之大 · 足迹",
    description: FALLBACK_DESC,
  });
}

function footName(footprint: {
  title?: string | null;
  tile_name?: string | null;
  city?: string | null;
  district?: string | null;
}) {
  return (
    footprint.title ||
    footprint.tile_name ||
    [footprint.city, footprint.district].filter(Boolean).join(" · ") ||
    "未命名足迹"
  );
}

function typeKey(footprint: Pick<FootprintRow, "type" | "current">) {
  if (footprint.current) return "current";
  return footprint.type === "stay" ? "stay" : "travel";
}

function typeLabel(footprint: Pick<FootprintRow, "type" | "current">) {
  if (footprint.current) return "现居";
  return footprint.type === "stay" ? "常驻" : "旅行";
}

function formatYMD(value?: string | null) {
  if (!value) return "";
  return value.slice(0, 10).replace(/-/g, ".");
}

function formatRange(start: string | null, end: string | null) {
  if (!start && !end) return "未记时间";
  if (start && end) return `${formatYMD(start)} — ${formatYMD(end)}`;
  if (start) return `${formatYMD(start)} 至今`;
  return `未知 — ${formatYMD(end)}`;
}

function splitDate(value?: string | null) {
  if (!value) return { year: "——", rest: "" };
  const text = value.slice(0, 10);
  return { year: text.slice(0, 4), rest: text.slice(5).replace("-", ".") };
}

function tripNumber(index: number, total: number) {
  return String(total - index).padStart(2, "0");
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

export default function FootprintsPage({
  loaderData,
}: {
  loaderData: {
    boundary: ChartBoundary | null;
    regions: ChartRegion[];
    breadcrumb: ChartBreadcrumb[];
    level: string;
    footprints: FootprintRow[];
    trips: TripRow[];
  };
}) {
  const { boundary, regions, breadcrumb, level, footprints, trips } =
    loaderData;
  const { config } = useOutletContext<{ config: SiteConfig | null }>();
  const navigate = useNavigate();
  const subtitle =
    config?.site?.footprint_gallery_desc?.trim() || FALLBACK_DESC;
  const [activeTripId, setActiveTripId] = useState<number | null>(null);

  const activeTrip = useMemo(
    () => trips.find((trip) => trip.id === activeTripId) ?? null,
    [trips, activeTripId],
  );

  const tripNumbers = useMemo(() => {
    const map = new Map<number, string>();
    trips.forEach((trip, index) => {
      map.set(trip.id, tripNumber(index, trips.length));
    });
    return map;
  }, [trips]);

  const tripStopsMap = useMemo(() => {
    const map = new Map<number, FootprintRow[]>();
    for (const trip of trips) map.set(trip.id, []);
    for (const footprint of footprints) {
      const list = map.get(footprint.trip_id) ?? [];
      list.push(footprint);
      map.set(footprint.trip_id, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.sort - b.sort || a.id - b.id);
    }
    return map;
  }, [trips, footprints]);

  const filtered = useMemo(
    () =>
      activeTripId
        ? footprints.filter((item) => item.trip_id === activeTripId)
        : footprints,
    [footprints, activeTripId],
  );

  const markers: ChartMarker[] = useMemo(
    () =>
      filtered
        .filter(
          (item) =>
            typeof item.lat === "number" && typeof item.lng === "number",
        )
        .map((item) => ({
          id: item.id,
          lat: item.lat,
          lng: item.lng,
          label: footName(item),
          type: typeKey(item) as ChartMarker["type"],
          href: `/footprints/${item.id}`,
        })),
    [filtered],
  );

  const routes: ChartRoute[] = useMemo(() => {
    const groups = new Map<number, FootprintRow[]>();
    for (const item of filtered) {
      const list = groups.get(item.trip_id) ?? [];
      list.push(item);
      groups.set(item.trip_id, list);
    }
    const result: ChartRoute[] = [];
    for (const [tripId, list] of groups) {
      const points = [...list]
        .sort((a, b) => a.sort - b.sort || a.id - b.id)
        .filter(
          (item): item is FootprintRow & { lat: number; lng: number } =>
            typeof item.lat === "number" && typeof item.lng === "number",
        )
        .map((item) => ({ lat: item.lat, lng: item.lng }));
      if (points.length >= 2) {
        result.push({ id: `overview-trip-${tripId}`, points });
      }
    }
    return result;
  }, [filtered]);

  const logRows = useMemo(
    () =>
      [...filtered].sort((a, b) =>
        (b.arrive_date ?? "").localeCompare(a.arrive_date ?? "") ||
        b.id - a.id,
      ),
    [filtered],
  );

  const years = useMemo(() => {
    const values = trips
      .flatMap((trip) => [trip.start_date, trip.end_date])
      .filter((value): value is string => Boolean(value))
      .map((value) => Number(value.slice(0, 4)))
      .filter((value) => Number.isFinite(value));
    if (values.length === 0) return "";
    const min = Math.min(...values);
    const max = Math.max(...values);
    return min === max ? String(min) : `${min} — ${max}`;
  }, [trips]);

  const allRange = useMemo(() => {
    const dates = footprints
      .flatMap((item) => [item.arrive_date, item.leave_date])
      .filter((value): value is string => Boolean(value))
      .sort();
    if (dates.length === 0) return "未记时间";
    const first = dates[0];
    const last = dates[dates.length - 1];
    if (!first || !last) return "未记时间";
    return `${formatYMD(first)} — ${formatYMD(last)}`;
  }, [footprints]);

  const cityCount = useMemo(
    () => new Set(footprints.map((item) => item.city).filter(Boolean)).size,
    [footprints],
  );

  const mapCenter = useMemo(() => {
    const points = filtered.filter(
      (item): item is FootprintRow & { lat: number; lng: number } =>
        typeof item.lat === "number" && typeof item.lng === "number",
    );
    if (points.length === 0) return "CHINA MAP";
    const lat = points.reduce((sum, item) => sum + item.lat, 0) / points.length;
    const lng = points.reduce((sum, item) => sum + item.lng, 0) / points.length;
    return degreeText(lat, lng);
  }, [filtered]);

  return (
    <div className="fpx-page fpx-overview">
      <header className="fpx-header">
        <div className="fpx-header-left">
          <p className="fpx-kicker">Chart {years ? `· ${years}` : "No. 03"}</p>
          <h1 className="fpx-title">世界之大</h1>
          <p className="fpx-desc">{subtitle}</p>
        </div>
        <div className="fpx-header-right">
          <div>
            Trips <b>{String(trips.length).padStart(2, "0")}</b>
          </div>
          <div>
            Stops <b>{String(footprints.length).padStart(2, "0")}</b>
          </div>
          <div>
            Cities <b>{String(cityCount).padStart(2, "0")}</b>
          </div>
        </div>
      </header>

      <section className="fpx-map-wrap">
        <FootprintChartMap
          boundary={boundary}
          regions={regions}
          visitedPlaces={filtered}
          level={level}
          breadcrumb={breadcrumb}
          onSelectAdcode={(adcode) =>
            navigate(
              adcode === DEFAULT_ADCODE
                ? "/footprints"
                : `/footprints?adcode=${adcode}`,
            )
          }
          markers={markers}
          routes={routes}
          variant="overview"
          chartTitle={mapCenter}
          filterLabel={
            activeTrip
              ? `${activeTrip.name} · ${filtered.length} 个足迹`
              : `全部足迹 · ${filtered.length} 个`
          }
          stamp={"CHART\nNo.01\n★"}
        />
      </section>

      <section className="fpx-tickets-bar" aria-label="行程票根">
        <div className="fpx-section-head">
          <h2>行程票根</h2>
          <span>点击筛选 · 按离开时间倒序</span>
        </div>
        <div className="fpx-tickets">
          <article
            className={`fpx-ticket fpx-ticket-all${activeTripId === null ? " active" : ""}`}
            data-trip="all"
            role="button"
            tabIndex={0}
            onClick={() => setActiveTripId(null)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                setActiveTripId(null);
              }
            }}
          >
            <div className="fpx-ticket-no">ALL</div>
            <h3 className="fpx-ticket-name">全部行程</h3>
            <div className="fpx-ticket-date">{allRange}</div>
            <div className="fpx-ticket-stops">
              {String(trips.length).padStart(2, "0")} TRIPS ·{" "}
              {String(footprints.length).padStart(2, "0")} STOPS
            </div>
          </article>

          {trips.map((trip, index) => {
            const stops = tripStopsMap.get(trip.id) ?? [];
            const routeText = stops
              .map((stop) => stop.city)
              .filter(Boolean)
              .slice(0, 5)
              .join(" → ");
            const active = activeTripId === trip.id;
            return (
              <article
                key={trip.id}
                className={`fpx-ticket${active ? " active" : ""}`}
                data-trip={trip.id}
                role="button"
                tabIndex={0}
                onClick={() => setActiveTripId(trip.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setActiveTripId(trip.id);
                  }
                }}
              >
                <div className="fpx-ticket-no">
                  Trip {tripNumbers.get(trip.id)}
                </div>
                <h3 className="fpx-ticket-name">{trip.name}</h3>
                <div className="fpx-ticket-date">
                  {formatRange(trip.start_date, trip.end_date)}
                </div>
                <div className="fpx-ticket-stops">
                  {routeText || `${trip.footprint_count} 个足迹`}
                </div>
                <Link
                  to={`/trips/${trip.id}`}
                  className="fpx-ticket-detail"
                  onClick={(event) => event.stopPropagation()}
                >
                  查看详情 →
                </Link>
              </article>
            );
          })}
        </div>
      </section>

      <section className="fpx-log" aria-label="航线日志">
        <div className="fpx-section-head">
          <h2>航线日志</h2>
          <span>
            {activeTrip ? `${activeTrip.name} · ` : ""}按抵达时间倒序
          </span>
        </div>
        {logRows.length === 0 ? (
          <p className="fpx-empty">
            {activeTrip
              ? "这段行程还没有记录足迹。"
              : "还没有记录任何足迹，先从一段行程开始吧。"}
          </p>
        ) : (
          <ol className="fpx-timeline">
            {logRows.map((footprint, index) => {
              const date = splitDate(footprint.arrive_date);
              const kind = typeKey(footprint);
              const trip = trips.find((item) => item.id === footprint.trip_id);
              return (
                <li
                  key={footprint.id}
                  className={`fpx-log-item ${kind}`}
                >
                  <div className="fpx-log-date">
                    <b>{date.year}</b>
                    {date.rest}
                  </div>
                  <Link
                    className="fpx-log-card"
                    to={`/footprints/${footprint.id}`}
                  >
                    <div
                      className={`fpx-log-thumb fpx-scene-${(footprint.id + index) % 5}`}
                    >
                      {footprint.cover_url ? (
                        <SmartImage
                          src={footprint.cover_url}
                          color={footprint.cover_color}
                          lqip={footprint.cover_lqip}
                          className="fill"
                          alt=""
                        />
                      ) : (
                        <span>{footprint.city.slice(0, 1) || "足"}</span>
                      )}
                    </div>
                    <div className="fpx-log-body">
                      <div className="fpx-log-type">
                        {typeLabel(footprint)} ·{" "}
                        {footprint.leave_date ? "离开" : "抵达"}
                        {trip ? (
                          <span className="fpx-trip-tag">
                            Trip {tripNumbers.get(trip.id)} · {trip.name}
                          </span>
                        ) : null}
                      </div>
                      <h3 className="fpx-log-title">{footName(footprint)}</h3>
                      <p className="fpx-log-place">
                        {[footprint.city, footprint.district]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      {footprint.description ? (
                        <p className="fpx-log-desc">{footprint.description}</p>
                      ) : null}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
