import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { q } from "@/lib/db";
import { currentStaff, hasRole } from "@/lib/auth";
import { PrintButton } from "@/components/admin/PrintButton";

/** Листы для печати QR-табличек: постоянная ссылка с места на меню + ссылка с окна на афишу. */
export default async function QrPage() {
  if (!hasRole((await currentStaff())!, "hall_admin", "marketer")) redirect("/admin");
  // На Render адрес сайта приходит в RENDER_EXTERNAL_URL
  const base = (process.env.PUBLIC_BASE_URL || process.env.RENDER_EXTERNAL_URL || "").replace(/\/$/, "");
  const seats = await q<{ id: number; row: number; number: number; qr_code: string }>(
    `SELECT s.id, r.number AS row, s.number, s.qr_code FROM seats s JOIN hall_rows r ON r.id = s.row_id WHERE s.active ORDER BY r.number, s.number`,
  );
  const cards = await Promise.all(
    seats.map(async (s) => ({ ...s, url: `${base}/s/${s.qr_code}`, svg: await QRCode.toString(`${base}/s/${s.qr_code}`, { type: "svg", margin: 1, errorCorrectionLevel: "M" }) })),
  );
  const windowSvg = await QRCode.toString(`${base}/?src=window`, { type: "svg", margin: 1 });
  return (
    <>
      <div className="row-flex no-print" style={{ justifyContent: "space-between" }}>
        <h1>QR-таблички</h1>
        <PrintButton />
      </div>
      <p className="muted small no-print">
        Ссылки постоянные: таблички работают после смены афиши и меню. Перед запуском сверьте каждую табличку с номером кресла в зале. Адрес сайта: {base || "не задан PUBLIC_BASE_URL"}
      </p>
      <div className="qr-sheet">
        <div className="qr-card">
          <div dangerouslySetInnerHTML={{ __html: windowSvg }} />
          <b>Афиша · бронь мест</b>
          <small>Для окна и входа</small>
        </div>
        {cards.map((c) => (
          <div key={c.id} className="qr-card">
            <div dangerouslySetInnerHTML={{ __html: c.svg }} />
            <b>Ряд {c.row} · место {c.number}</b>
            <small>Меню · {c.qr_code}</small>
          </div>
        ))}
      </div>
    </>
  );
}
