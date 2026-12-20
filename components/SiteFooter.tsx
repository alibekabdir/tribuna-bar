import Link from "next/link";
import type { Settings } from "@/lib/settings";

export function SiteFooter({ s }: { s: Settings }) {
  return (
    <footer className="site-footer">
      <div className="container">
        <strong style={{ color: "var(--text)" }}>{s.barName}</strong>
        <span>{s.address}</span>
        <span>{s.schedule}</span>
        <span className="row-flex">
          {s.phone && <a href={`tel:${s.phone}`}>{s.phone}</a>}
          {s.whatsapp && <a href={`https://wa.me/${s.whatsapp}`}>WhatsApp</a>}
          {s.instagram && <a href={`https://instagram.com/${s.instagram}`}>Instagram</a>}
          <Link href="/rules">Правила брони и обработка данных</Link>
        </span>
      </div>
    </footer>
  );
}
