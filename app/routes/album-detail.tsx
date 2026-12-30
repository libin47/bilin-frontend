import { Link } from "react-router";

import { SmartImage } from "../components/smart-image";
import { api } from "../lib/api";
import type { components } from "../lib/schema";
import { pageMeta, rootConfig, summarize } from "../lib/seo";

type AlbumPage = components["schemas"]["AlbumPage"];

type AlbumView = {
  id: number;
  name: string;
  description: string | null;
  cover_url: string | null;
  cover_color: string | null;
  cover_lqip: string | null;
  volume_count: number;
  image_count: number | null;
  created_at: string | null;
};

type PreviewItem = {
  url: string | null;
  dominant_color: string | null;
  lqip: string | null;
};

type VolumeView = {
  id: number;
  name: string;
  cover_url: string | null;
  cover_color: string | null;
  cover_lqip: string | null;
  preview_urls: string[];
  preview_items: PreviewItem[];
  image_count: number;
  restricted: boolean;
  updated_at: string | null;
  created_at: string | null;
};

export async function clientLoader({
  params,
}: {
  params: Record<string, string | undefined>;
}) {
  const albumId = Number(params.albumId);
  const { data, error } = await api.GET("/api/v1/albums/{album_id}", {
    params: { path: { album_id: albumId } },
  });
  const raw = data?.data as AlbumPage | undefined;
  if (error || !raw?.album) {
    throw new Response("册不存在", { status: 404 });
  }
  const album: AlbumView = {
    id: raw.album.id ?? 0,
    name: raw.album.name ?? "",
    description: raw.album.description ?? null,
    cover_url: raw.album.cover_url ?? null,
    cover_color: raw.album.cover_color ?? null,
    cover_lqip: raw.album.cover_lqip ?? null,
    volume_count: raw.album.volume_count ?? 0,
    image_count: raw.album.image_count ?? null,
    created_at: raw.album.created_at ?? null,
  };
  const volumes: VolumeView[] = (raw.volumes ?? []).map((volume) => ({
    id: volume.id ?? 0,
    name: volume.name ?? "",
    cover_url: volume.cover_url ?? null,
    cover_color: volume.cover_color ?? null,
    cover_lqip: volume.cover_lqip ?? null,
    preview_urls: volume.preview_urls ?? [],
    preview_items: (volume.preview_items ?? []).map((item) => ({
      url: item.url ?? null,
      dominant_color: item.dominant_color ?? null,
      lqip: item.lqip ?? null,
    })),
    image_count: volume.image_count ?? 0,
    restricted: Boolean(volume.restricted),
    updated_at: volume.updated_at ?? null,
    created_at: volume.created_at ?? null,
  }));
  return { page: { album, volumes } };
}

export function meta({
  loaderData,
  matches,
}: {
  loaderData?: { page: { album: AlbumView; volumes: VolumeView[] } };
  matches?: readonly { id?: string; loaderData?: unknown }[];
}) {
  const album = loaderData?.page.album;
  return pageMeta(rootConfig(matches), {
    title: album?.name || "相册",
    description: summarize(album?.description),
  });
}

function formatDay(value?: string | null) {
  if (!value) return "";
  return value.slice(0, 10).replace(/-/g, ".");
}

function coverList(volume: VolumeView) {
  const list: { url: string; color: string | null; lqip: string | null }[] = [];
  const seen = new Set<string>();
  function push(url: string | null, color: string | null, lqip: string | null) {
    if (!url || seen.has(url)) return;
    seen.add(url);
    list.push({ url, color, lqip });
  }
  push(volume.cover_url, volume.cover_color, volume.cover_lqip);
  if (volume.preview_items.length > 0) {
    for (const item of volume.preview_items) {
      push(item.url, item.dominant_color, item.lqip);
    }
  } else {
    for (const url of volume.preview_urls) push(url, null, null);
  }
  return list.slice(0, 3);
}

export default function AlbumDetail({
  loaderData,
}: {
  loaderData: { page: { album: AlbumView; volumes: VolumeView[] } };
}) {
  const { album, volumes } = loaderData.page;

  return (
    <div className="album-detail-view">
      <div className="album-detail-top">
        <Link to="/albums" className="album-back-btn">
          ← 返回总览
        </Link>
      </div>

      <header className="album-detail-head">
        <p className="eyebrow">ALBUM</p>
        <h1>
          <span>{album.name}</span>
        </h1>
        {album.description ? (
          <p className="album-detail-desc">{album.description}</p>
        ) : null}
        <div className="album-detail-meta">
          <span>{formatDay(album.created_at)} 创建</span>
          <span className="dot">·</span>
          <span>{album.volume_count} 卷</span>
          {album.image_count !== null ? (
            <>
              <span className="dot">·</span>
              <span>{album.image_count} 张</span>
            </>
          ) : null}
        </div>
      </header>

      {volumes.length === 0 ? (
        <p className="empty">这一册还没有整理卷。</p>
      ) : (
        <div className="volume-grid-cards">
          {volumes.map((volume) => {
            const covers = coverList(volume);
            const first = volume.name.slice(0, 1);
            return (
              <Link
                key={volume.id}
                className="volume-card"
                to={`/albums/${album.id}/${volume.id}`}
                aria-label={`打开卷《${volume.name}》`}
              >
                <span className="album-tape" aria-hidden="true" />
                <div className="volume-cover-collage">
                  <div className="volume-cover-item main">
                    {covers[0] ? (
                      <SmartImage
                        src={covers[0].url}
                        color={covers[0].color}
                        lqip={covers[0].lqip}
                        className="fill"
                        alt=""
                      />
                    ) : (
                      <span className="initial">{first}</span>
                    )}
                  </div>
                  <div className="volume-cover-item small">
                    {covers[1] ? (
                      <SmartImage
                        src={covers[1].url}
                        color={covers[1].color}
                        lqip={covers[1].lqip}
                        className="fill"
                        alt=""
                      />
                    ) : (
                      <span className="initial">{first}</span>
                    )}
                  </div>
                  <div className="volume-cover-item small">
                    {covers[2] ? (
                      <SmartImage
                        src={covers[2].url}
                        color={covers[2].color}
                        lqip={covers[2].lqip}
                        className="fill"
                        alt=""
                      />
                    ) : (
                      <span className="initial">{first}</span>
                    )}
                  </div>
                </div>
                <div className="volume-card-info">
                  <h3>{volume.name}</h3>
                  <div className="volume-meta-row">
                    <span>
                      {formatDay(volume.updated_at ?? volume.created_at)}
                    </span>
                    <span className="dot">·</span>
                    <span>{volume.image_count} 张</span>
                    {volume.restricted ? (
                      <span className="volume-flag">受限</span>
                    ) : null}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
