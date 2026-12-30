import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";

type Geometry = {
  type?: string;
  coordinates?: unknown;
};

type GeoFeature = {
  type?: string;
  properties?: {
    name?: string;
    adcode?: string | number;
    [key: string]: unknown;
  };
  geometry?: Geometry;
};

export type ChartBoundary = { features?: GeoFeature[] };

export type ChartRegion = {
  adcode?: string | null;
  name?: string | null;
  level?: string | null;
  lat?: number | null;
  lng?: number | null;
  visited?: boolean | null;
  footprint_count?: number | null;
  stay_count?: number | null;
};

export type ChartPlace = {
  adcode?: string | null;
  city?: string | null;
  district?: string | null;
};

export type ChartBreadcrumb = { adcode: string; name: string };

export type ChartMarkerType =
  | "travel"
  | "stay"
  | "current"
  | "stop"
  | "fp-current"
  | "fp-neighbor"
  | "fp-sibling";

export type ChartMarker = {
  id: string | number;
  lat?: number | null;
  lng?: number | null;
  label: string;
  type: ChartMarkerType;
  number?: number;
  state?: "start" | "mid" | "end";
  prefix?: string;
  href?: string;
};

export type ChartRoute = {
  id: string | number;
  points: { lat?: number | null; lng?: number | null }[];
};

type Point = { x: number; y: number };
type Projector = (lng: number, lat: number) => Point;
type Box = { left: number; top: number; right: number; bottom: number };
type LabelPlacement = "left" | "right" | "above" | "below";

function overlapArea(a: Box, b: Box) {
  const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return width > 0 && height > 0 ? width * height : 0;
}

type Projection = {
  width: number;
  height: number;
  project: Projector;
  minLng: number;
  maxLng: number;
  minLat: number;
  maxLat: number;
};

const MUNICIPALITY_PREFIXES = new Set(["11", "12", "31", "50", "81", "82"]);
const NAME_SUFFIXES = [
  "特别行政区",
  "自治区",
  "自治州",
  "自治县",
  "自治旗",
  "地区",
  "省",
  "市",
  "区",
  "县",
  "旗",
  "盟",
];

function collectPoints(geometry: Geometry | undefined, sink: number[][]) {
  function walk(node: unknown) {
    if (!Array.isArray(node)) return;
    if (
      node.length >= 2 &&
      typeof node[0] === "number" &&
      typeof node[1] === "number"
    ) {
      sink.push([node[0], node[1]]);
      return;
    }
    for (const child of node) walk(child);
  }
  walk(geometry?.coordinates);
}

function makeProjection(features: GeoFeature[]): Projection | null {
  const points: number[][] = [];
  for (const feature of features) collectPoints(feature.geometry, points);
  if (points.length === 0) return null;
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const [lng, lat] of points) {
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  if (!Number.isFinite(minLng) || !Number.isFinite(minLat)) return null;

  const width = 1000;
  const padding = 14;
  const ratio = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180) || 1;
  const spanX = Math.max((maxLng - minLng) * ratio, 0.4);
  const spanY = Math.max(maxLat - minLat, 0.4);
  const height = Math.round(
    Math.min(720, Math.max(320, (width * spanY) / spanX)),
  );
  const scale = Math.min(
    (width - padding * 2) / spanX,
    (height - padding * 2) / spanY,
  );
  const offsetX = (width - spanX * scale) / 2;
  const offsetY = (height - spanY * scale) / 2;

  return {
    width,
    height,
    minLng,
    maxLng,
    minLat,
    maxLat,
    project: ((lng, lat) => ({
      x: offsetX + (lng - minLng) * ratio * scale,
      y: offsetY + (maxLat - lat) * scale,
    })) as Projector,
  };
}

function geometryPath(geometry: Geometry | undefined, project: Projector) {
  if (!geometry) return "";
  const parts: string[] = [];
  const polygonPath = (polygon: unknown) => {
    if (!Array.isArray(polygon)) return;
    for (const ring of polygon) {
      if (!Array.isArray(ring) || ring.length === 0) continue;
      ring.forEach((pair, index) => {
        if (!Array.isArray(pair) || pair.length < 2) return;
        const point = project(Number(pair[0]), Number(pair[1]));
        parts.push(
          `${index === 0 ? "M" : "L"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`,
        );
      });
      parts.push("Z");
    }
  };
  if (geometry.type === "Polygon") {
    polygonPath(geometry.coordinates);
  } else if (
    geometry.type === "MultiPolygon" &&
    Array.isArray(geometry.coordinates)
  ) {
    for (const polygon of geometry.coordinates) polygonPath(polygon);
  }
  return parts.join(" ");
}

function validPoint(item: { lat?: number | null; lng?: number | null }) {
  return (
    typeof item.lat === "number" &&
    typeof item.lng === "number" &&
    Number.isFinite(item.lat) &&
    Number.isFinite(item.lng)
  );
}

function normalizeAdcode(value?: string | null) {
  const digits = String(value ?? "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length < 6) return digits.padEnd(6, "0");
  return digits.slice(0, 6);
}

function adcodeDepth(code: string) {
  if (code === "100000") return 0;
  if (code.endsWith("0000")) return 2;
  if (code.endsWith("00")) return 4;
  return 6;
}

function normalizePlaceName(value?: string | null) {
  let text = String(value ?? "")
    .trim()
    .replace(/\s+/g, "");
  for (const suffix of NAME_SUFFIXES) {
    if (text.endsWith(suffix) && text.length > suffix.length) {
      text = text.slice(0, -suffix.length);
      break;
    }
  }
  return text;
}

/**
 * 按足迹涉及的行政区自动判断应展示的地图层级：
 * 跨省 -> 全国；同省跨市 -> 省级；同市 -> 市级（直辖市直接到省/市级区县图）。
 */
export function suggestMapAdcode(places: ChartPlace[]) {
  const codes = places
    .map((place) => normalizeAdcode(place.adcode))
    .filter((code): code is string => Boolean(code));
  if (codes.length === 0) return "100000";
  const first2 = codes[0]!.slice(0, 2);
  if (!codes.every((code) => code.slice(0, 2) === first2)) return "100000";
  if (MUNICIPALITY_PREFIXES.has(first2)) return `${first2}0000`;
  const first4 = codes[0]!.slice(0, 4);
  if (!codes.every((code) => code.slice(0, 4) === first4)) {
    return `${first2}0000`;
  }
  return `${first4}00`;
}

function placeCoversRegion(
  place: ChartPlace,
  regionCode: string,
  regionName: string,
  mapName?: string,
) {
  const placeCode = normalizeAdcode(place.adcode);
  if (placeCode && regionCode) {
    const placeDepth = adcodeDepth(placeCode);
    if (placeDepth === 0) return true;
    const regionDepth = adcodeDepth(regionCode);
    const length = Math.min(placeDepth, regionDepth);
    return placeCode.slice(0, length) === regionCode.slice(0, length);
  }
  const target = normalizePlaceName(regionName);
  if (!target) return false;
  if (
    normalizePlaceName(place.district) === target ||
    normalizePlaceName(place.city) === target
  ) {
    return true;
  }
  // 未记录区县且缺少 adcode 时，只要城市与当前市级地图一致，整个市都涂色
  if (!placeCode && !place.district && mapName) {
    const current = normalizePlaceName(mapName);
    if (current && normalizePlaceName(place.city) === current) return true;
  }
  return false;
}

function regionLevelOf(adcode: string) {
  if (!adcode || adcode === "100000") return "country";
  if (adcode.endsWith("0000")) return "province";
  if (adcode.endsWith("00")) return "city";
  return "district";
}

function PinGlyph({ kind }: { kind: "travel" | "stay" | "current" | "sibling" }) {
  return (
    <svg
      className={`fmap-pin-svg ${kind}`}
      viewBox="0 0 30 40"
      aria-hidden="true"
    >
      <path
        className="fmap-pin-shape"
        d="M15 1.8c-7 0-12.6 5.5-12.6 12.3 0 9.6 12.6 24.6 12.6 24.6S27.6 23.7 27.6 14.1C27.6 7.3 22 1.8 15 1.8Z"
      />
      {kind === "current" ? (
        <path
          className="fmap-pin-house"
          d="M10.2 15.2 15 10.8l4.8 4.4M11.9 14.6v5h6.2v-5"
        />
      ) : (
        <circle className="fmap-pin-core" cx="15" cy="14" r="4.4" />
      )}
    </svg>
  );
}

export function FootprintChartMap({
  boundary,
  regions,
  visitedPlaces,
  level,
  breadcrumb,
  onSelectAdcode,
  markers,
  routes = [],
  variant,
  chartTitle,
  filterLabel,
  stamp,
  emptyText = "暂无地图边界数据",
}: {
  boundary?: ChartBoundary | null;
  regions?: ChartRegion[];
  visitedPlaces?: ChartPlace[];
  level?: string | null;
  breadcrumb?: ChartBreadcrumb[];
  onSelectAdcode?: (adcode: string, name: string) => void;
  markers: ChartMarker[];
  routes?: ChartRoute[];
  variant: "overview" | "trip" | "footprint";
  chartTitle?: string;
  filterLabel?: string;
  stamp?: string;
  emptyText?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  const features = boundary?.features ?? [];
  const projection = useMemo(() => makeProjection(features), [boundary]);

  useLayoutEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const update = () => {
      setSize((previous) => {
        const next = { width: element.clientWidth, height: element.clientHeight };
        if (
          previous.width === next.width &&
          previous.height === next.height
        ) {
          return previous;
        }
        return next;
      });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const regionStats = useMemo(() => {
    const map = new Map<string, ChartRegion>();
    for (const region of regions ?? []) {
      const code = normalizeAdcode(region.adcode);
      if (code) map.set(code, region);
    }
    return map;
  }, [regions]);

  const markersWithPoint = useMemo(() => {
    if (!projection) return [];
    return markers
      .map((marker) => {
        if (!validPoint(marker)) return null;
        const lat = Number(marker.lat);
        const lng = Number(marker.lng);
        if (
          lat < projection.minLat - 0.02 ||
          lat > projection.maxLat + 0.02 ||
          lng < projection.minLng - 0.02 ||
          lng > projection.maxLng + 0.02
        ) {
          return null;
        }
        const point = projection.project(lng, lat);
        return { ...marker, point };
      })
      .filter((item): item is ChartMarker & { point: Point } => item !== null);
  }, [markers, projection]);

  if (!projection) {
    return <div className="fmap-empty">{emptyText}</div>;
  }

  const baseAspect = projection.width / projection.height;
  const aspect =
    size.width > 0 && size.height > 0 ? size.width / size.height : baseAspect;
  const viewWidth =
    Math.max(projection.width, projection.height * aspect) * 1.02;
  const viewHeight = viewWidth / aspect;
  const viewBox = {
    x: (projection.width - viewWidth) / 2,
    y: (projection.height - viewHeight) / 2,
    w: viewWidth,
    h: viewHeight,
  };

  const canDrillLevel = level === "country" || level === "province";
  const mapName = breadcrumb?.[breadcrumb.length - 1]?.name;

  const renderedRegions = features
    .map((feature, index) => {
      const adcode = normalizeAdcode(
        String(feature.properties?.adcode ?? ""),
      );
      const d = geometryPath(feature.geometry, projection.project);
      if (!d) return null;
      const stat = regionStats.get(adcode);
      const name = String(
        feature.properties?.name ?? stat?.name ?? adcode,
      );
      const regionLevel = stat?.level ?? regionLevelOf(adcode);
      const matches = visitedPlaces
        ? visitedPlaces.filter((place) =>
            placeCoversRegion(place, adcode, name, mapName),
          ).length
        : 0;
      const visited = visitedPlaces ? matches > 0 : Boolean(stat?.visited);
      const count = visitedPlaces
        ? matches
        : Number(stat?.footprint_count ?? 0);
      const clickable = Boolean(
        canDrillLevel &&
          onSelectAdcode &&
          adcode &&
          (regionLevel === "province" || regionLevel === "city"),
      );
      return {
        key: `${adcode || "region"}-${index}`,
        adcode,
        name,
        d,
        visited,
        count,
        clickable,
      };
    })
    .filter(
      (
        item,
      ): item is {
        key: string;
        adcode: string;
        name: string;
        d: string;
        visited: boolean;
        count: number;
        clickable: boolean;
      } => item !== null,
    );

  const hasDrillableRegions = renderedRegions.some((item) => item.clickable);

  const routePaths = routes
    .map((route) => {
      const points = route.points
        .filter((item) => {
          if (!validPoint(item)) return false;
          const lat = Number(item.lat);
          const lng = Number(item.lng);
          return (
            lat >= projection.minLat - 0.02 &&
            lat <= projection.maxLat + 0.02 &&
            lng >= projection.minLng - 0.02 &&
            lng <= projection.maxLng + 0.02
          );
        })
        .map((item) => projection.project(Number(item.lng), Number(item.lat)));
      if (points.length < 2) return null;
      const segments: string[] = [];
      for (let index = 1; index < points.length; index += 1) {
        const from = points[index - 1];
        const to = points[index];
        if (!from || !to) continue;
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const distance = Math.hypot(dx, dy);
        const bend = -Math.min(46, Math.max(10, distance * 0.18));
        const midX = (from.x + to.x) / 2;
        const midY = (from.y + to.y) / 2 + bend;
        segments.push(
          `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`,
        );
      }
      return { id: route.id, d: segments.join(" ") };
    })
    .filter((item): item is { id: string | number; d: string } => Boolean(item?.d));

  const visibleMarkers = markersWithPoint
    .map((marker) => {
      const x = ((marker.point.x - viewBox.x) / viewBox.w) * 100;
      const y = ((marker.point.y - viewBox.y) / viewBox.h) * 100;
      return { ...marker, x, y };
    })
    .filter(
      (marker) =>
        marker.x >= -6 && marker.x <= 106 && marker.y >= -6 && marker.y <= 106,
    );

  const placedMarkers = (() => {
    const widthPx = size.width > 0 ? size.width : 900;
    const heightPx = size.height > 0 ? size.height : 560;
    const placedBoxes: Box[] = [];
    const markerBoxes = visibleMarkers.map((marker) => {
      const cx = (marker.x / 100) * widthPx;
      const cy = (marker.y / 100) * heightPx;
      return {
        left: cx - 12,
        right: cx + 12,
        top: cy - 12,
        bottom: cy + 12,
      };
    });
    return visibleMarkers.map((marker, index) => {
      const cx = (marker.x / 100) * widthPx;
      const cy = (marker.y / 100) * heightPx;
      const text = marker.prefix
        ? `${marker.prefix} · ${marker.label}`
        : marker.label;
      const labelWidth = Math.max(36, text.length * 11 + 4);
      const labelHeight = 16;
      const boxes: Box[] = [
        ...placedBoxes,
        ...markerBoxes.filter((_, boxIndex) => boxIndex !== index),
      ];
      const boxFor = (placement: LabelPlacement): Box => {
        if (placement === "left") {
          const right = cx - 20;
          return {
            left: right - labelWidth,
            right,
            top: cy - labelHeight / 2,
            bottom: cy + labelHeight / 2,
          };
        }
        if (placement === "above") {
          const bottom = cy - 24;
          return {
            left: cx - labelWidth / 2,
            right: cx + labelWidth / 2,
            top: bottom - labelHeight,
            bottom,
          };
        }
        if (placement === "below") {
          const top = cy + 24;
          return {
            left: cx - labelWidth / 2,
            right: cx + labelWidth / 2,
            top,
            bottom: top + labelHeight,
          };
        }
        const left = cx + 20;
        return {
          left,
          right: left + labelWidth,
          top: cy - labelHeight / 2,
          bottom: cy + labelHeight / 2,
        };
      };
      const preferred: LabelPlacement =
        cx > widthPx * 0.58 ? "left" : "right";
      const opposite: LabelPlacement =
        preferred === "left" ? "right" : "left";
      const candidates: LabelPlacement[] =
        marker.type === "fp-current"
          ? ["below"]
          : [preferred, opposite, "above", "below"];
      let bestPlacement = candidates[0]!;
      let bestScore = Infinity;
      let bestBox = boxFor(bestPlacement);
      for (const placement of candidates) {
        const box = boxFor(placement);
        let score = boxes.reduce(
          (total, obstacle) => total + overlapArea(box, obstacle),
          0,
        );
        if (
          box.left < 4 ||
          box.right > widthPx - 4 ||
          box.top < 4 ||
          box.bottom > heightPx - 4
        ) {
          score += 100000;
        }
        if (score < bestScore) {
          bestScore = score;
          bestPlacement = placement;
          bestBox = box;
        }
        if (score === 0) break;
      }
      placedBoxes.push(bestBox);
      return { ...marker, placement: bestPlacement };
    });
  })();

  return (
    <div className="fmap-card">
      {chartTitle ? <div className="fmap-chart-title">{chartTitle}</div> : null}
      {filterLabel ? <div className="fmap-filter">{filterLabel}</div> : null}

      <div ref={containerRef} className="fmap-surface">
        <svg
          className="fmap-svg"
          viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="足迹地图"
        >
          <defs>
            <marker
              id="fmap-arrow"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#c8553d" opacity="0.85" />
            </marker>
          </defs>
          <g>
            {renderedRegions.map((region) => (
              <path
                key={region.key}
                d={region.d}
                className={`fmap-region${region.visited ? " visited" : ""}${region.clickable ? " clickable" : ""}`}
                fillRule="evenodd"
                role={region.clickable ? "button" : undefined}
                tabIndex={region.clickable ? 0 : undefined}
                onClick={
                  region.clickable
                    ? () => onSelectAdcode?.(region.adcode, region.name)
                    : undefined
                }
                onKeyDown={
                  region.clickable
                    ? (event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          onSelectAdcode?.(region.adcode, region.name);
                        }
                      }
                    : undefined
                }
              >
                <title>
                  {region.name}
                  {region.visited
                    ? ` · 已造访${region.count > 0 ? ` · ${region.count} 条足迹` : ""}`
                    : ""}
                  {region.clickable ? " · 点击查看下一级地图" : ""}
                </title>
              </path>
            ))}
          </g>
          <g>
            {routePaths.map((route) => (
              <path
                key={`route-${route.id}`}
                d={route.d}
                className="fmap-route"
                markerEnd="url(#fmap-arrow)"
              />
            ))}
          </g>
        </svg>

        <div className="fmap-markers">
          {placedMarkers.map((marker) => {
            const side = `side-${marker.placement}`;
            const style = { left: `${marker.x}%`, top: `${marker.y}%` };

            if (
              marker.type === "travel" ||
              marker.type === "stay" ||
              marker.type === "current"
            ) {
              const content = (
                <>
                  {marker.type === "current" ? (
                    <span className="fmap-pulse" aria-hidden="true" />
                  ) : null}
                  <span className="fmap-marker-body">
                    <PinGlyph kind={marker.type} />
                  </span>
                  <span className="fmap-label">{marker.label}</span>
                </>
              );
              const className = `fmap-marker fmap-pin ${marker.type} ${side}`;
              return marker.href ? (
                <Link
                  key={marker.id}
                  to={marker.href}
                  className={className}
                  style={style}
                >
                  {content}
                </Link>
              ) : (
                <div key={marker.id} className={className} style={style}>
                  {content}
                </div>
              );
            }

            if (marker.type === "stop") {
              const state = marker.state ?? "mid";
              const inner = (
                <>
                  <span className={`fmap-stop-dot ${state}`}>
                    {marker.number}
                  </span>
                  <span className="fmap-label">{marker.label}</span>
                </>
              );
              const className = `fmap-marker fmap-stop ${state} ${side}`;
              return marker.href ? (
                <Link
                  key={marker.id}
                  to={marker.href}
                  className={className}
                  style={style}
                >
                  {inner}
                </Link>
              ) : (
                <div key={marker.id} className={className} style={style}>
                  {inner}
                </div>
              );
            }

            if (marker.type === "fp-current") {
              const inner = (
                <>
                  <span className="fmap-pulse p1" aria-hidden="true" />
                  <span className="fmap-pulse p2" aria-hidden="true" />
                  <span className="fmap-current-dot">{marker.number}</span>
                  <span className="fmap-label below">{marker.label}</span>
                </>
              );
              return marker.href ? (
                <Link
                  key={marker.id}
                  to={marker.href}
                  className="fmap-marker fmap-fp-current"
                  style={style}
                >
                  {inner}
                </Link>
              ) : (
                <div
                  key={marker.id}
                  className="fmap-marker fmap-fp-current"
                  style={style}
                >
                  {inner}
                </div>
              );
            }

            if (marker.type === "fp-neighbor") {
              const inner = (
                <>
                  <span className="fmap-neighbor-dot">{marker.number}</span>
                  <span className="fmap-label">
                    {marker.prefix ? `${marker.prefix} · ` : ""}
                    {marker.label}
                  </span>
                </>
              );
              const className = `fmap-marker fmap-fp-neighbor ${side}`;
              return marker.href ? (
                <Link
                  key={marker.id}
                  to={marker.href}
                  className={className}
                  style={style}
                >
                  {inner}
                </Link>
              ) : (
                <div key={marker.id} className={className} style={style}>
                  {inner}
                </div>
              );
            }

            const siblingInner = (
              <>
                <span className="fmap-marker-body">
                  <PinGlyph kind="sibling" />
                </span>
                <span className="fmap-label muted">{marker.label}</span>
              </>
            );
            const siblingClass = `fmap-marker fmap-pin sibling ${side}`;
            return marker.href ? (
              <Link
                key={marker.id}
                to={marker.href}
                className={siblingClass}
                style={style}
              >
                {siblingInner}
              </Link>
            ) : (
              <div key={marker.id} className={siblingClass} style={style}>
                {siblingInner}
              </div>
            );
          })}
        </div>

        {breadcrumb && breadcrumb.length > 0 ? (
          <nav className="fmap-crumbs" aria-label="地图层级">
            {breadcrumb.map((item, index) => {
              const current = index === breadcrumb.length - 1;
              return (
                <span className="fmap-crumb-item" key={`${item.adcode}-${index}`}>
                  {current || !onSelectAdcode ? (
                    <span className="fmap-crumb-current">{item.name}</span>
                  ) : (
                    <button
                      type="button"
                      className="fmap-crumb"
                      onClick={() => onSelectAdcode(item.adcode, item.name)}
                    >
                      {item.name}
                    </button>
                  )}
                  {!current ? (
                    <span className="fmap-crumb-sep" aria-hidden="true">
                      /
                    </span>
                  ) : null}
                </span>
              );
            })}
            {hasDrillableRegions ? (
              <span className="fmap-crumb-hint">点击区域下钻</span>
            ) : null}
          </nav>
        ) : null}

        {variant === "overview" ? (
          <div className="fmap-legend" aria-label="图例">
            <div className="fmap-legend-item">
              <PinGlyph kind="travel" />
              旅行
            </div>
            <div className="fmap-legend-item">
              <PinGlyph kind="stay" />
              常驻
            </div>
            <div className="fmap-legend-item">
              <PinGlyph kind="current" />
              现居
            </div>
            <div className="fmap-legend-item fmap-legend-region">
              <span className="fmap-legend-region-swatch" />
              已造访区域
            </div>
          </div>
        ) : null}

        {variant === "trip" ? (
          <div className="fmap-legend" aria-label="图例">
            <div className="fmap-legend-item">
              <span className="fmap-legend-num start">1</span>
              起点
            </div>
            <div className="fmap-legend-item">
              <span className="fmap-legend-num mid">2</span>
              途经
            </div>
            <div className="fmap-legend-item">
              <span className="fmap-legend-num end">3</span>
              终点
            </div>
            <div className="fmap-legend-item fmap-legend-region">
              <span className="fmap-legend-region-swatch" />
              已造访区域
            </div>
          </div>
        ) : null}

        {variant === "footprint" ? (
          <div className="fmap-legend" aria-label="图例">
            <div className="fmap-legend-item">
              <span className="fmap-legend-dot current" />
              当前足迹
            </div>
            <div className="fmap-legend-item">
              <span className="fmap-legend-dot neighbor" />
              上一站 / 下一站
            </div>
            <div className="fmap-legend-item">
              <span className="fmap-legend-dot sibling" />
              同行程足迹
            </div>
            <div className="fmap-legend-item fmap-legend-region">
              <span className="fmap-legend-region-swatch" />
              已造访区域
            </div>
          </div>
        ) : null}

        {stamp ? (
          <div className="fmap-stamp" aria-hidden="true">
            {stamp}
          </div>
        ) : null}
      </div>
    </div>
  );
}
