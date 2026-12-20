import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMenu, getSeatByQr } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { MenuView } from "@/components/MenuView";

export const metadata: Metadata = { title: "Меню на месте", robots: { index: false } };

/** QR-табличка на месте: меню с плашкой «Ряд · место». Заказ и оплата — этап Б. */
export default async function SeatMenuPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^[A-Za-z0-9]{4,16}$/.test(code)) notFound();
  const [seat, menu, s] = await Promise.all([getSeatByQr(code), getMenu(), getSettings()]);
  if (!seat) notFound();
  return (
    <>
      <div className="seat-plaque" role="status">
        Ряд {seat.row} · место {seat.number}
      </div>
      <div className="container">
        <div className="notice small" style={{ marginTop: 14 }}>
          Сверьте номер с табличкой на вашем месте.{" "}
          {s.ordersEnabled ? null : <>Заказ с телефона скоро появится — пока позовите официанта, он примет заказ на ваше место.</>}
        </div>
        <MenuView menu={menu} />
      </div>
    </>
  );
}
