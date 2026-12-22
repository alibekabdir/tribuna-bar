import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icons";
import { fmtMoney } from "@/lib/format";
import { guestKeys } from "@/lib/http";
import { getOwnOrder } from "@/lib/orders";

export const metadata: Metadata = { title: "Заказ", robots: { index: false } };

export default async function OrderedPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const { owner } = await guestKeys();
  const o = owner && Number.isInteger(id) ? await getOwnOrder(id, owner) : null;
  if (!o) notFound();
  return (
    <div className="wrap">
      <div className="ok">
        <Icon name="ok" />
        <h1>Заказ у официанта</h1>
        <p>Принесём на место:<br /><b>{o.seat}</b></p>
        <p className="muted num">Сумма {fmtMoney(o.total)}</p>
      </div>
      <Link className="btn" href="/menu">Вернуться в меню</Link>
    </div>
  );
}
