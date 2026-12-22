import type { Settings } from "@/lib/settings";
import { whatsappLink } from "@/lib/links";
import { prettyPhone } from "@/lib/format";

type S = Pick<Settings, "phone" | "whatsapp">;

export function AdminContact({ s }: { s: S }) {
  if (s.phone)
    return (
      <>
        Напиши администратору: <a href={`tel:${s.phone.replace(/[^\d+]/g, "")}`}><b>{prettyPhone(s.phone)}</b></a>
      </>
    );
  return (
    <>
      Напиши администратору <a href={whatsappLink(s)} target="_blank" rel="noopener">в WhatsApp</a>
    </>
  );
}

/** Правила брони — раздел 6 ТЗ. */
export function RulesList({ s, deposit }: { s: S & Pick<Settings, "maxGroup">; deposit?: boolean }) {
  return (
    <ol className="rules">
      <li>Бронь держится до начала трансляции. После начала место отдаём гостям без брони.</li>
      {deposit && <li>На это событие бронь идёт с депозитом. Депозит оплачивается в баре, когда приходишь.</li>}
      <li>Планы изменились? Отмени бронь в разделе «Мои брони», чтобы место досталось другому болельщику.</li>
      <li>
        Один гость бронирует до {s.maxGroup} мест. Компания больше? <AdminContact s={s} />
      </li>
    </ol>
  );
}
