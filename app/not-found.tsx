import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <div className="container" style={{ padding: "48px 16px" }}>
        <h1 style={{ fontFamily: "var(--font-display)", textTransform: "uppercase" }}>Страница не найдена</h1>
        <p className="muted">Возможно, ссылка устарела или трансляцию сняли с афиши.</p>
        <Link className="btn btn-primary" href="/">
          На афишу
        </Link>
      </div>
    </>
  );
}
