import type { Metadata } from "next";
import { AfishaList } from "@/components/AfishaList";
import { addDaysYmd, fmtDate, localDayRange, localYmd } from "@/lib/format";
import { listUpcoming } from "@/lib/queries";

export const metadata: Metadata = { title: "Афиша" };

/** Один список событий на две недели вперёд. */
export default async function AfishaPage() {
  const today = localYmd(new Date());
  const last = localDayRange(addDaysYmd(today, 13));
  const events = await listUpcoming({ to: last[1], includeCancelled: true });
  return (
    <div className="wrap">
      <div>
        <h1>Афиша</h1>
        <p className="muted" style={{ marginTop: 4 }}>{fmtDate(new Date())} – {fmtDate(last[0])}</p>
      </div>
      {events.some((e) => e.is_demo) && <p className="muted small">Это пример афиши. Настоящие события появятся перед открытием.</p>}
      <AfishaList events={events} />
    </div>
  );
}
