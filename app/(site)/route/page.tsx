import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Как добраться" };

export default async function RoutePage() {
  const s = await getSettings();
  return (
    <div className="container">
      <div className="event-head">
        <h1>Как добраться</h1>
        <div className="when">{s.address}</div>
        <div className="muted">{s.addressNote}</div>
        <div className="muted small">{s.schedule}</div>
      </div>
      <div className="stack">
        <div className="row-flex">
          <a className="btn btn-primary" href={s.twoGisUrl} target="_blank" rel="noopener">
            Открыть в 2ГИС
          </a>
          {s.whatsapp && (
            <a className="btn btn-ghost" href={`https://wa.me/${s.whatsapp}`} target="_blank" rel="noopener">
              WhatsApp
            </a>
          )}
          {s.instagram && (
            <a className="btn btn-ghost" href={`https://instagram.com/${s.instagram}`} target="_blank" rel="noopener">
              Instagram
            </a>
          )}
          {s.phone && (
            <a className="btn btn-ghost" href={`tel:${s.phone}`}>
              Позвонить
            </a>
          )}
        </div>
        {s.entrancePhoto && (
          <figure className="card" style={{ margin: 0 }}>
            <img src={s.entrancePhoto} alt="Вход в Tribuna Bar" style={{ borderRadius: 10 }} />
            <figcaption className="muted small" style={{ marginTop: 8 }}>Вход</figcaption>
          </figure>
        )}
        <section className="card">
          <h2 className="section-title" style={{ fontSize: 22 }}>От улицы до двери</h2>
          <ol className="steps">
            {s.routeSteps.map((st, i) => (
              <li key={i}>
                <div>
                  {st.text}
                  {st.photo && <img src={st.photo} alt={`Шаг ${i + 1}`} loading="lazy" />}
                </div>
              </li>
            ))}
          </ol>
        </section>
        <section className="card">
          <h2 className="section-title" style={{ fontSize: 22 }}>Парковка</h2>
          <p style={{ margin: 0 }}>{s.parking}</p>
        </section>
      </div>
    </div>
  );
}
