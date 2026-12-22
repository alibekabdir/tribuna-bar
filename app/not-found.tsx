import "./(site)/site.css";
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="wrap" style={{ paddingTop: 48 }}>
      <img src="/brand/logo-cream.svg" alt="TRIBUNA BAR" width={132} height={73} />
      <h1>Такой страницы нет</h1>
      <p className="muted">Возможно, ссылка устарела или событие сняли с афиши.</p>
      <Link className="btn" href="/">На главную</Link>
    </div>
  );
}
