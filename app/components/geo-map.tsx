type Geometry = {
  type?: string;
  coordinates?: unknown;
};

export type GeoFeature = {
  type?: string;
  properties?: {
    name?: string;
    adcode?: string | number;
    center?: number[];
    centroid?: number[];
    [key: string]: unknown;
  };
  geometry?: Geometry;
};

export type GeoBoundary = { features?: GeoFeature[] };

export type RegionStat = {
  adcode?: string | null;
  name?: string | null;
  visited?: boolean | null;
  footprint_count?: number | null;
};

export type MapMarker = {
  id?: number | null;
  lat?: number | null;
  lng?: number | null;
  type?: string | null;
  current?: boolean | null;
  /** 归属行程序号，用于给不同行程的标记与路线区分颜色（0-5） */
  colorIndex?: number | null;
};

export type MapRoute = {
  id: number | string;
  colorIndex?: number | null;
  points: MapMarker[];
};

type Point = { x: number; y: number };
type Projector = (lng: number, lat: number) => Point;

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

function makeProjection(features: GeoFeature[]) {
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
  // 统一缩放比例，避免经纬度方向被拉伸（此前上下方向存在额外缩放）
  const scale = Math.min(
    (width - padding * 2) / spanX,
    (height - padding * 2) / spanY,
  );
  const offsetX = (width - spanX * scale) / 2;
  const offsetY = (height - spanY * scale) / 2;

  return {
    width,
    height,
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
  } else if (geometry.type === "MultiPolygon" && Array.isArray(geometry.coordinates)) {
    for (const polygon of geometry.coordinates) polygonPath(polygon);
  }
  return parts.join(" ");
}

function intensityClass(count: number | null | undefined) {
  if (!count) return "";
  if (count >= 6) return " dense";
  if (count >= 3) return " warm";
  return "";
}

export function GeoMap({
  boundary,
  regions,
  footprints,
  routes,
  onSelect,
  focusAdcode,
  compact,
}: {
  boundary?: GeoBoundary | null;
  regions?: RegionStat[];
  footprints?: MapMarker[];
  routes?: MapRoute[];
  onSelect?: (adcode: string, name: string) => void;
  focusAdcode?: string;
  compact?: boolean;
}) {
  const features = boundary?.features ?? [];
  const projection = makeProjection(features);

  if (!projection) {
    return <div className="geo-map-empty">暂无行政区划边界数据</div>;
  }

  const stats = new Map<string, RegionStat>();
  for (const region of regions ?? []) {
    if (region.adcode) stats.set(String(region.adcode), region);
  }

  const markers = (footprints ?? []).filter(
    (item) =>
      typeof item.lat === "number" &&
      typeof item.lng === "number" &&
      Number.isFinite(item.lat) &&
      Number.isFinite(item.lng),
  );

  return (
    <div className={`geo-map${compact ? " compact" : ""}`}>
      <svg
        viewBox={`0 0 ${projection.width} ${projection.height}`}
        role="img"
        aria-label="足迹地图"
      >
        <g className="geo-regions">
          {features.map((feature, index) => {
            const adcode = String(feature.properties?.adcode ?? "");
            const name = feature.properties?.name ?? adcode;
            const stat = stats.get(adcode);
            const path = geometryPath(feature.geometry, projection.project);
            if (!path) return null;
            const classes = [
              "geo-region",
              stat?.visited ? "visited" : "",
              stat?.visited ? intensityClass(stat.footprint_count) : "",
              focusAdcode && focusAdcode === adcode ? " focused" : "",
            ]
              .filter(Boolean)
              .join(" ");
            return (
              <path
                key={`${adcode || "region"}-${index}`}
                d={path}
                className={classes}
                fillRule="evenodd"
                onClick={
                  onSelect && adcode
                    ? () => onSelect(adcode, name)
                    : undefined
                }
              >
                <title>
                  {name}
                  {stat?.visited ? ` · ${stat.footprint_count ?? 0} 条足迹` : ""}
                </title>
              </path>
            );
          })}
        </g>
        <g className="geo-routes">
          {(routes ?? []).map((route, index) => {
            const tag = route.colorIndex ?? index;
            const points = route.points
              .filter(
                (item) =>
                  typeof item.lat === "number" &&
                  typeof item.lng === "number" &&
                  Number.isFinite(item.lat) &&
                  Number.isFinite(item.lng),
              )
              .map((item) => {
                const point = projection.project(
                  Number(item.lng),
                  Number(item.lat),
                );
                return `${point.x.toFixed(1)},${point.y.toFixed(1)}`;
              });
            if (points.length < 2) return null;
            return (
              <polyline
                key={`route-${route.id}`}
                className={`geo-route trip-${tag % 6}`}
                points={points.join(" ")}
              />
            );
          })}
        </g>
        <g className="geo-markers">
          {markers.map((marker, index) => {
            const point = projection.project(
              Number(marker.lng),
              Number(marker.lat),
            );
            const classes = [
              "geo-marker",
              marker.type === "stay" ? "stay" : "travel",
              marker.current ? "current" : "",
              typeof marker.colorIndex === "number"
                ? `trip-${marker.colorIndex % 6}`
                : "",
            ]
              .filter(Boolean)
              .join(" ");
            return (
              <g
                key={`${marker.id ?? index}`}
                className={classes}
                transform={`translate(${point.x.toFixed(1)} ${point.y.toFixed(1)})`}
              >
                <circle r={marker.current ? 7 : 4.5} />
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
