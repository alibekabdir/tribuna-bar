import Link from "next/link";

export function SiteHeader({ showBookCta = true }: { showBookCta?: boolean }) {
  return (
    <header className="site-header">
      <div className="container">
        <Link href="/" className="logo" aria-label="Tribuna Bar — на главную">
          <span className="logo-mark" aria-hidden>
            TB
          </span>
          <span className="logo-text">Tribuna Bar</span>
        </Link>
        {/* Переключатель языка появится, когда будут готовы переводы RU/KZ */}
        <nav className="nav" aria-label="Основное меню">
          <Link href="/#afisha">Афиша</Link>
          <Link href="/menu">Меню</Link>
          <Link href="/route">
            <span className="long">Как добраться</span>
            <span className="short">Маршрут</span>
          </Link>
          {showBookCta && (
            <Link href="/#afisha" className="nav-cta">
              Бронь
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
