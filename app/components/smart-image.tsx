import { useEffect, useRef, useState } from "react";

export function SmartImage({
  src,
  alt = "",
  className,
  lqip,
  color,
  loading = "lazy",
  width,
  height,
  draggable,
}: {
  src: string;
  alt?: string;
  className?: string;
  lqip?: string | null;
  color?: string | null;
  loading?: "lazy" | "eager";
  width?: number;
  height?: number;
  draggable?: boolean;
}) {
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setLoaded(false);
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth > 0) setLoaded(true);
  }, [src]);

  return (
    <span
      className={`smart-image${loaded ? " is-loaded" : ""}${className ? ` ${className}` : ""}`}
      style={{
        backgroundColor: color || undefined,
        backgroundImage: lqip ? `url("${lqip}")` : undefined,
      }}
    >
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        loading={loading}
        width={width}
        height={height}
        draggable={draggable}
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(true)}
      />
    </span>
  );
}
