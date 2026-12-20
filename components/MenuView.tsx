import type { MenuCategory } from "@/lib/queries";
import { fmtMoney } from "@/lib/format";

export function MenuView({ menu }: { menu: MenuCategory[] }) {
  if (!menu.length) return <div className="empty">Меню скоро появится.</div>;
  return (
    <>
      <nav className="menu-tabs" aria-label="Категории меню">
        <div className="chips">
          {menu.map((c) => (
            <a key={c.id} className="chip" href={`#cat-${c.id}`}>
              {c.name}
            </a>
          ))}
        </div>
      </nav>
      {menu.map((c) => (
        <section key={c.id} id={`cat-${c.id}`} className="menu-cat section" aria-labelledby={`cat-h-${c.id}`}>
          <h2 className="section-title" id={`cat-h-${c.id}`} style={{ fontSize: 22 }}>
            {c.name}
          </h2>
          <div className="menu-grid">
            {c.items.map((i) => (
              <div key={i.id} className={`dish ${i.photo_url ? "has-photo" : ""} ${i.available ? "" : "off"}`}>
                {i.photo_url && <img src={i.photo_url} alt="" loading="lazy" />}
                <div>
                  <div className="dish-name">{i.name}</div>
                  {i.composition && <div className="dish-comp">{i.composition}</div>}
                  {i.portion && <div className="dish-portion">{i.portion}</div>}
                  {i.variants.length > 0 && (
                    <div className="dish-variants">
                      {i.variants.map((v, k) => (
                        <span key={k}>
                          {v.name}
                          {v.portion ? `, ${v.portion}` : ""} — <span className="num">{fmtMoney(v.price)}</span>
                        </span>
                      ))}
                    </div>
                  )}
                  {!i.available && <span className="badge badge-bad" style={{ marginTop: 6 }}>Закончилось</span>}
                </div>
                <div className="dish-price num">{fmtMoney(i.price)}</div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
