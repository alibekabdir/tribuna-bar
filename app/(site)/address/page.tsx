import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Адрес" };

export default async function AddressPage() {
  const s = await getSettings();
  return (
    <div className="wrap">
      <h1>Адрес</h1>
      {s.mapPhoto ? <img className="mapph" src={s.mapPhoto} alt="TRIBUNA BAR на карте" /> : <div className="mapph">Место под фото на карте</div>}
      <div className="card" style={{ gap: 2 }}>
        <p className="big">{s.address}</p>
        <p className="muted">{s.addressNote}</p>
      </div>
      <a className="btn gis" href={s.twoGisUrl} target="_blank" rel="noopener">Посмотреть в 2ГИС</a>
      <div className="row" style={{ flexWrap: "nowrap" }}>
        <a className="btn sm ya grow" href={s.yandexUrl} target="_blank" rel="noopener">Яндекс Карты</a>
        <a className="btn sm gg grow" href={s.googleUrl} target="_blank" rel="noopener">Google Карты</a>
      </div>
      <div className="card" style={{ gap: 2 }}>
        <p className="small muted">Режим работы</p>
        <p className="big">{s.schedule}</p>
        <p className="muted">{s.scheduleNote}</p>
      </div>
      {s.parking && <div className="card" style={{ gap: 2 }}><p className="small muted">Парковка</p><p>{s.parking}</p></div>}
    </div>
  );
}
