"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { MenuCategory, MenuItem } from "@/lib/queries";
import { fmtMoney } from "@/lib/format";
import { useCart } from "@/lib/cart";
import { Chili, Star } from "./icons";
import { Qty } from "./Qty";
import { Sheet } from "./Sheet";

const Marks = ({ i }: { i: MenuItem }) => <>{i.recommended && <Star />}{i.spicy && <Chili />}</>;

export function MenuView({ menu, game, seat, orders, servicePercent }: {
  menu: MenuCategory[];
  game: { slug: string } | null;
  seat?: { id: number; label: string };
  orders: boolean;
  servicePercent: number;
}) {
  const { cart, add, setSeat } = useCart();
  const [tab, setTab] = useState(menu[0]?.id);
  const [zoom, setZoom] = useState<MenuItem | null>(null);
  // QR на месте: запоминаем, куда нести заказ
  useEffect(() => {
    if (seat) setSeat(seat.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seat?.id]);

  const prices = new Map(menu.flatMap((c) => c.items.flatMap((i) => i.options.map((o, k) => [`${i.id}:${k}`, o.price] as [string, number]))));
  const inCart = Object.entries(cart.items).filter(([k]) => prices.has(k));
  const count = inCart.reduce((n, [, q]) => n + q, 0);
  const sum = inCart.reduce((n, [k, q]) => n + q * prices.get(k)!, 0);
  const sec = menu.find((c) => c.id === tab) ?? menu[0];
  const groups = sec ? [...new Set(sec.items.map((i) => i.group_name))] : [];

  const Options = ({ i }: { i: MenuItem }) => (
    <>
      {i.options.map((o, k) => (
        <div key={k} className="opt">
          <div>{o.name && <div className="small">{o.name}</div>}<span className="price">{fmtMoney(o.price)}</span></div>
          {!i.available ? <span className="tag">Закончилось</span> : orders && <Qty n={cart.items[`${i.id}:${k}`] ?? 0} name={o.name ? `${i.name}, ${o.name}` : i.name} onAdd={(d) => add(`${i.id}:${k}`, d)} />}
        </div>
      ))}
    </>
  );

  return (
    <div className="wrap">
      {seat && <div className="note" role="status"><b>{seat.label}</b><span>Закажи здесь, и официант принесёт всё на это место.</span></div>}
      {game && (
        <section className="game">
          <h2>Угадай счёт и&nbsp;получи приз</h2>
          <Link className="btn sm" href={`/game/${game.slug}`}>Участвовать</Link>
        </section>
      )}
      <h1>Меню</h1>
      {!sec && <p className="muted">Меню скоро появится.</p>}
      {sec && (
        <>
          <div className="stick">
            <div className="chips" role="group" aria-label="Разделы меню">
              {menu.map((c) => (
                <button key={c.id} type="button" className="chip" aria-pressed={c.id === sec.id} onClick={() => setTab(c.id)}>{c.name}</button>
              ))}
            </div>
          </div>
          <p className="small muted">
            Скажи официанту, если у тебя есть пищевая аллергия. Обслуживание {servicePercent}%.<br />
            <Star /> рекомендуем &nbsp; <Chili /> остро
          </p>
          <div>
            {groups.map((g) => (
              <section key={g ?? ""} className="mg">
                {g && <h3>{g}</h3>}
                {sec.items.filter((i) => i.group_name === g).map((i) => (
                  <div key={i.id} className={`mi ${i.available ? "" : "off"}`}>
                    <button type="button" className="pic" onClick={() => setZoom(i)} aria-label={`Подробнее: ${i.name}`}>
                      {i.photo_url ? <img src={i.photo_url} alt="" loading="lazy" /> : "фото"}
                    </button>
                    <div>
                      <p className="n">{i.name}<Marks i={i} /></p>
                      {i.composition && <p className="d">{i.composition}</p>}
                      {i.portion && <p className="d">{i.portion}</p>}
                      <Options i={i} />
                    </div>
                  </div>
                ))}
              </section>
            ))}
          </div>
        </>
      )}
      {orders && count > 0 && <div className="bar"><Link className="btn num" href="/cart">Корзина · {count} · {fmtMoney(sum)}</Link></div>}
      {zoom && (
        <Sheet title={<>{zoom.name}<Marks i={zoom} /></>} onClose={() => setZoom(null)}>
          <div className="bigpic">{zoom.photo_url ? <img src={zoom.photo_url} alt={zoom.name} /> : "фото"}</div>
          {zoom.composition && <p>{zoom.composition}</p>}
          {zoom.portion && <p className="muted">{zoom.portion}</p>}
          <div><Options i={zoom} /></div>
        </Sheet>
      )}
    </div>
  );
}
