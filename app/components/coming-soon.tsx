import { Link } from "react-router";

export function ComingSoon({ title, note }: { title: string; note: string }) {
  return (
    <div className="coming-soon">
      <p className="eyebrow">COMING SOON</p>
      <h1>{title}</h1>
      <p>{note}</p>
      <Link to="/" className="btn-line">
        回到首页
      </Link>
    </div>
  );
}
