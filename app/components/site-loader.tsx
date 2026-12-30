export function SiteLoader({
  leaving = false,
  onDone,
}: {
  leaving?: boolean;
  onDone?: () => void;
}) {
  return (
    <div
      className={`site-loader${leaving ? " is-leaving" : ""}`}
      role="status"
      aria-label="正在加载站点"
    >
      <div className="site-loader-circle" aria-hidden="true" />
      <div className="site-loader-mark" aria-hidden="true">
        <div
          className="site-loader-mark-inner"
          onAnimationEnd={(event) => {
            if (leaving && event.target === event.currentTarget) onDone?.();
          }}
        >
          <img src="/site-loader-sun.svg" alt="" draggable={false} />
        </div>
      </div>
    </div>
  );
}
