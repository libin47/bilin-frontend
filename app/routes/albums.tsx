import { Link, useOutletContext } from "react-router";

import { SmartImage } from "../components/smart-image";
import { api } from "../lib/api";
import type { components } from "../lib/schema";
import { pageMeta, rootConfig } from "../lib/seo";

type Album = components["schemas"]["Album"];
type SiteConfig = components["schemas"]["SiteConfig"];

const FALLBACK_DESC = "一册一卷，都是走过的光景。";

export async function clientLoader() {
  const { data } = await api.GET("/api/v1/albums");
  return {
    albums: (data?.data ?? []) as Album[],
  };
}

export function meta({ matches }: { matches?: readonly { id?: string; loaderData?: unknown }[] }) {
  return pageMeta(rootConfig(matches), {
    title: "相册",
    description: FALLBACK_DESC,
  });
}

function formatMonth(value?: string | null) {
  if (!value) return "";
  return value.slice(0, 7).replace("-", ".");
}

export default function AlbumOverview({
  loaderData,
}: {
  loaderData: { albums: Album[] };
}) {
  const { albums } = loaderData;
  const { config } = useOutletContext<{ config: SiteConfig | null }>();
  const desc = config?.site?.album_gallery_desc?.trim() || FALLBACK_DESC;
  const visible = albums.filter((album) => !album.is_system);
  const totalVolumes = visible.reduce(
    (sum, album) => sum + (album.volume_count ?? 0),
    0,
  );

  return (
    <div className="album-overview">
      <header className="album-overview-head">
        <p className="eyebrow">ALBUM LIBRARY</p>
        <h1 className="album-script-title">
          <span>相册</span>
        </h1>
        <p className="album-overview-desc">{desc}</p>
        {visible.length > 0 ? (
          <div className="album-overview-meta">
            <span>{visible.length} 本</span>
            <span className="dot">·</span>
            <span>{totalVolumes} 卷</span>
          </div>
        ) : null}
      </header>

      {visible.length === 0 ? (
        <p className="empty">相册还是空的，主人还没整理照片。</p>
      ) : (
        <div className="album-grid">
          {visible.map((album, index) => (
            <Link
              key={album.id}
              to={`/albums/${album.id}`}
              className="album-card"
              aria-label={`打开相册《${album.name}》`}
            >
              <span className="album-tape" aria-hidden="true" />
              <div className="album-shelf-cover">
                {album.cover_url ? (
                  <SmartImage
                    src={album.cover_url}
                    color={album.cover_color}
                    lqip={album.cover_lqip}
                    className="fill"
                    alt={album.name ?? ""}
                  />
                ) : (
                  <span className="initial">{(album.name ?? "").slice(0, 1)}</span>
                )}
                <span className="album-badge">
                  Vol. {String(index + 1).padStart(2, "0")}
                </span>
              </div>
              <div className="album-shelf-info">
                <h2>{album.name}</h2>
                {album.description ? (
                  <p className="album-shelf-desc">{album.description}</p>
                ) : null}
                <div className="album-shelf-meta">
                  <span>{formatMonth(album.created_at)}</span>
                  <span className="dot">·</span>
                  <span>{album.volume_count ?? 0} 卷</span>
                  {typeof album.image_count === "number" ? (
                    <span className="count">{album.image_count} 张</span>
                  ) : null}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
