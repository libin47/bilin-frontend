import { useMemo } from "react";
import { Link, useNavigate } from "react-router";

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

type RawTrip = components["schemas"]["Trip"];
type RawTripBrief = components["schemas"]["TripBrief"];
type RawFootprint = components["schemas"]["Footprint"];
type RawMap = components["schemas"]["MapOverview"];

type StopRow = {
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
  description: string;
  cover_url: string | null;
  cover_color: string | null;
  cover_lqip: string | null;
  blog_count: number;
  sort: number;
};

type TripView = {
  id: number;
  name: string;
  description: string;
  start_date: string | null;
  end_date: string | null;
  cover_url: string | null;
  cover_color: string | null;
  cover_lqip: string | null;
};

type TripBriefView = {
  id: number;
  name: string;
  start_date: string | null;
  end_date: string | null;
  footprint_count: number;
};

function normalizeStop(raw: RawFootprint): StopRow {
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
    description: raw.description ?? "",
    cover_url: raw.cover_url ?? null,
    cover_color: raw.cover_color ?? null,
    cover_lqip: raw.cover_lqip ?? null,
    blog_count: raw.blog_count ?? 0,
    sort: raw.sort ?? 0,
  };
}

function normalizeBrief(raw: RawTripBrief): TripBriefView {
  return {
    id: raw.id ?? 0,
    name: raw.name ?? "",
    start_date: raw.start_date ?? null,
    end_date: raw.end_date ?? null,
    footprint_count: raw.footprint_count ?? 0,
  };
}

export async function clientLoader({
  params,
  request,
}: {
  params: Record<string, string | undefined>;
  request: Request;
}) {
  const tripId = Number(params.tripId);
  const [tripResult, listResult] = await Promise.all([
    api.GET("/api/v1/trips/{trip_id}", {
      params: { path: { trip_id: tripId } },
    }),
    api.GET("/api/v1/trips", { params: { query: { page: 1, page_size: 100 } } }),
  ]);
  const rawTrip = tripResult.data?.data as RawTrip | undefined;
  if (tripResult.error || !rawTrip) {
    throw new Response("行程不存在", { status: 404 });
  }
  const trip: TripView = {
    id: rawTrip.id ?? 0,
    name: rawTrip.name ?? "",
    description: rawTrip.description ?? "",
    start_date: rawTrip.start_date ?? null,
    end_date: rawTrip.end_date ?? null,
    cover_url: rawTrip.cover_url ?? null,
    cover_color: rawTrip.cover_color ?? null,
    cover_lqip: rawTrip.cover_lqip ?? null,
  };
  const stops = (rawTrip.footprints ?? []).map(normalizeStop);
  stops.sort((a, b) => a.sort - b.sort || a.id - b.id);
  const trips = (listResult.data?.data?.items ?? []).map(normalizeBrief);
  const autoAdcode = suggestMapAdcode(stops);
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
    trip,
    stops,
    trips,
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
  loaderData?: { trip: TripView };
  matches?: readonly { id?: string; loaderData?: unknown }[];
}) {
  const trip = loaderData?.trip;
  return pageMeta(rootConfig(matches), {
    title: trip?.name ? `${trip.name} · 行程` : "行程",
    description: summarize(trip?.description),
  });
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

function stopName(stop: {
  title?: string | null;
  tile_name?: string | null;
  city?: string | null;
  district?: string | null;
}) {
  return (
    stop.title ||
    stop.tile_name ||
    [stop.city, stop.district].filter(Boolean).join(" · ") ||
    "未命名足迹"
  );
}

function tripNumber(index: number, total: number) {
  return String(total - index).padStart(2, "0");
}

function splitDate(value?: string | null) {
  if (!value) return { year: "——", rest: "" };
  const text = value.slice(0, 10);
  return { year: text.slice(0, 4), rest: text.slice(5).replace("-", ".") };
}

function durationDays(start: string | null, end: string | null) {
  if (!start || !end) return null;
  const from = Date.parse(start.slice(0, 10));
  const to = Date.parse(end.slice(0, 10));
  if (!Number.isFinite(from) || !Number.isFinite(to)) return null;
  const days = Math.round((to - from) / 86400000) + 1;
  return days > 0 ? days : null;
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

export default function TripDetailPage({
  loaderData,
}: {
  loaderData: {
    trip: TripView;
    stops: StopRow[];
    trips: TripBriefView[];
    boundary: ChartBoundary | null;
    regions: ChartRegion[];
    breadcrumb: ChartBreadcrumb[];
    level: string;
  };
}) {
  const { trip, stops, trips, boundary, regions, breadcrumb, level } =
    loaderData;
  const navigate = useNavigate();
  const autoAdcode = useMemo(() => suggestMapAdcode(stops), [stops]);
  const goAdcode = (adcode: string) =>
    navigate(
      adcode === autoAdcode
        ? `/trips/${trip.id}`
        : `/trips/${trip.id}?adcode=${adcode}`,
    );
  const tripIndex = trips.findIndex((item) => item.id === trip.id);
  const tripNo =
    tripIndex >= 0 ? tripNumber(tripIndex, trips.length) : "01";
  const total = stops.length;

  const markers: ChartMarker[] = useMemo(
    () =>
      stops
        .map((stop, index) => ({ stop, index }))
        .filter(
          (item) =>
            typeof item.stop.lat === "number" &&
            typeof item.stop.lng === "number",
        )
        .map(({ stop, index }) => ({
          id: stop.id,
          lat: stop.lat,
          lng: stop.lng,
          label: stopName(stop),
          type: "stop" as const,
          number: index + 1,
          state:
            index === 0
              ? "start"
              : index === total - 1
                ? "end"
                : "mid",
          href: `/footprints/${stop.id}`,
        })),
    [stops, total],
  );

  const routes: ChartRoute[] = useMemo(
    () => [
      {
        id: `trip-${trip.id}`,
        points: stops
          .filter(
            (stop) =>
              typeof stop.lat === "number" && typeof stop.lng === "number",
          )
          .map((stop) => ({ lat: stop.lat, lng: stop.lng })),
      },
    ],
    [stops, trip.id],
  );

  const centerText = useMemo(() => {
    const points = stops.filter(
      (stop): stop is StopRow & { lat: number; lng: number } =>
        typeof stop.lat === "number" && typeof stop.lng === "number",
    );
    if (points.length === 0) return "TRIP MAP";
    const lat = points.reduce((sum, item) => sum + item.lat, 0) / points.length;
    const lng = points.reduce((sum, item) => sum + item.lng, 0) / points.length;
    return degreeText(lat, lng);
  }, [stops]);

  const cities = useMemo(
    () => new Set(stops.map((stop) => stop.city).filter(Boolean)).size,
    [stops],
  );
  const coverStop = stops.find((stop) => stop.cover_url);
  const cover = trip.cover_url
    ? {
        url: trip.cover_url,
        color: trip.cover_color,
        lqip: trip.cover_lqip,
      }
    : coverStop
      ? {
          url: coverStop.cover_url as string,
          color: coverStop.cover_color,
          lqip: coverStop.cover_lqip,
        }
      : null;
  const initial = (stops[0]?.city ?? trip.name).slice(0, 1) || "行";
  const days = durationDays(trip.start_date, trip.end_date);

  return (
    <article className="fpx-page fpx-trip-page">
      <header className="fpx-header fpx-trip-header">
        <div className="fpx-header-left">
          <Link to="/footprints" className="fpx-back-btn">
            ← 返回足迹总览
          </Link>
          <p className="fpx-kicker">
            Trip {tripNo}
            {trip.start_date ? ` · ${formatYMD(trip.start_date)}` : ""}
          </p>
          <h1 className="fpx-title">{trip.name}</h1>
          <p className="fpx-subline">
            {formatRange(trip.start_date, trip.end_date)} · {total} 站
          </p>
        </div>
      </header>

      <section className="fpx-tickets-bar fpx-trip-switcher" aria-label="行程票根">
        <div className="fpx-section-head">
          <h2>行程票根</h2>
          <span>点击切换其他行程</span>
        </div>
        <div className="fpx-tickets">
          {trips.map((item, index) => {
            const active = item.id === trip.id;
            return (
              <Link
                key={item.id}
                to={`/trips/${item.id}`}
                className={`fpx-ticket fpx-ticket-link${active ? " active" : ""}`}
                data-trip={item.id}
              >
                <div className="fpx-ticket-no">
                  Trip {tripNumber(index, trips.length)}
                </div>
                <h3 className="fpx-ticket-name">{item.name}</h3>
                <div className="fpx-ticket-date">
                  {formatRange(item.start_date, item.end_date)}
                </div>
                <div className="fpx-ticket-stops">
                  {item.footprint_count} 个足迹
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="fpx-map-wrap">
        <FootprintChartMap
          boundary={boundary}
          regions={regions}
          visitedPlaces={stops}
          level={level}
          breadcrumb={breadcrumb}
          onSelectAdcode={goAdcode}
          markers={markers}
          routes={routes}
          variant="trip"
          chartTitle={centerText}
          filterLabel={trip.name}
          stamp={`TRIP\n${tripNo}\n★`}
        />
      </section>

      <section className="fpx-info-wrap">
        <div className="fpx-info-card">
          <div className={`fpx-info-cover fpx-scene-${trip.id % 5}`}>
            {cover ? (
              <SmartImage
                src={cover.url}
                color={cover.color}
                lqip={cover.lqip}
                className="fill"
                alt=""
              />
            ) : null}
            <span className="fpx-cover-tag">Cover</span>
            <span className="fpx-cover-glyph">{initial}</span>
          </div>
          <div className="fpx-info-body">
            <div className="fpx-info-date">
              {formatRange(trip.start_date, trip.end_date)}
            </div>
            <h2>{trip.name}</h2>
            {trip.description ? <p>{trip.description}</p> : null}
            <div className="fpx-info-meta">
              <span>
                Stops <b>{String(total).padStart(2, "0")}</b>
              </span>
              <span>
                Days <b>{days ? String(days).padStart(2, "0") : "—"}</b>
              </span>
              <span>
                Cities <b>{String(cities).padStart(2, "0")}</b>
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="fpx-stops" aria-label="行程站点">
        <div className="fpx-section-head">
          <h2>航线日志</h2>
          <span>按行程顺序 · 1 → {total}</span>
        </div>
        {stops.length === 0 ? (
          <p className="fpx-empty">这段行程还没有安排站点。</p>
        ) : (
          <ol className="fpx-timeline fpx-stops-timeline">
            {stops.map((stop, index) => {
              const state =
                index === 0
                  ? "start"
                  : index === total - 1
                    ? "end"
                    : "mid";
              const date = splitDate(stop.arrive_date);
              const stateLabel =
                index === 0 ? "起点" : index === total - 1 ? "终点" : "途经";
              return (
                <li
                  key={stop.id}
                  className={`fpx-stop ${state}`}
                  data-order={index + 1}
                >
                  <div className="fpx-log-date">
                    <b>{date.year}</b>
                    {date.rest}
                  </div>
                  <Link className="fpx-stop-card" to={`/footprints/${stop.id}`}>
                    <div
                      className={`fpx-stop-thumb fpx-scene-${(stop.id + index) % 5}`}
                    >
                      {stop.cover_url ? (
                        <SmartImage
                          src={stop.cover_url}
                          color={stop.cover_color}
                          lqip={stop.cover_lqip}
                          className="fill"
                          alt=""
                        />
                      ) : (
                        <span>{stop.city.slice(0, 1) || "足"}</span>
                      )}
                    </div>
                    <div className="fpx-stop-body">
                      <div className="fpx-stop-role">
                        {stateLabel} · 第 {index + 1} 站
                      </div>
                      <h3>{stopName(stop)}</h3>
                      <p className="fpx-log-place">
                        {[stop.city, stop.district]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      {stop.description ? (
                        <p className="fpx-log-desc">{stop.description}</p>
                      ) : null}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </article>
  );
}
