"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { Icon } from "./icons";

const TABS = [
  { href: "/", label: "Главная", icon: "home", match: ["/address"] },
  { href: "/afisha", label: "Афиша", icon: "afisha", match: ["/afisha", "/events", "/booking"] },
  { href: "/menu", label: "Меню", icon: "menu", match: ["/menu", "/cart", "/ordered", "/game", "/s/"] },
  { href: "/my", label: "Мои брони", icon: "my", match: ["/my", "/rules", "/faq"] },
];

/** Шапка с «Назад» и нижняя панель. На главной нет ни того, ни другого. */
export function Chrome({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const inside = useRef(0); // сколько переходов сделано внутри сайта
  useEffect(() => {
    inside.current += 1;
  }, [path]);
  if (path === "/") return <main>{children}</main>;
  const back = () => {
    // После оформления «Назад» ведёт на главную, а не в пройденную форму
    if (path.startsWith("/booking") || path.startsWith("/ordered")) return router.push("/");
    if (inside.current > 1) router.back();
    else router.push(path.startsWith("/events/") ? "/afisha" : "/");
  };
  return (
    <div className="has-nav">
      <header className="top">
        <button type="button" className="back" onClick={back}>← Назад</button>
        <Link href="/" aria-label="TRIBUNA BAR, на главную">
          <img src="/brand/logo-cream.svg" alt="" width={69} height={38} />
        </Link>
      </header>
      <main>{children}</main>
      <nav className="nav" aria-label="Разделы">
        {TABS.map((t) => (
          <Link key={t.href} href={t.href} aria-current={t.match.some((m) => path.startsWith(m)) ? "page" : undefined}>
            <Icon name={t.icon} />
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
