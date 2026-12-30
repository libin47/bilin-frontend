import { useEffect, useState } from "react";

export function AuthBackground({
  url,
  color,
  lqip,
}: {
  url?: string | null;
  color?: string | null;
  lqip?: string | null;
}) {
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setLoaded(false);
  }, [url]);

  if (!url) return null;

  return (
    <div
      className="auth-bg"
      style={{ backgroundColor: color || undefined }}
      aria-hidden="true"
    >
      {lqip && !loaded ? <img className="auth-bg-lqip" src={lqip} alt="" /> : null}
      <img
        className={`auth-bg-image${loaded ? " is-loaded" : ""}`}
        src={url}
        alt=""
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(true)}
      />
    </div>
  );
}
