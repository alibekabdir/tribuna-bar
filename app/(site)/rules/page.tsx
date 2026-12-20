import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Правила брони" };

export default async function RulesPage() {
  const s = await getSettings();
  return (
    <div className="container">
      <div className="event-head">
        <h1>Правила брони</h1>
      </div>
      <div className="stack">
        <section className="card">
          <p style={{ margin: 0, whiteSpace: "pre-line" }}>{s.rulesText}</p>
        </section>
        <section className="card" id="privacy">
          <h2 className="section-title" style={{ fontSize: 22 }}>Обработка персональных данных</h2>
          <p style={{ margin: 0, whiteSpace: "pre-line" }}>{s.privacyText}</p>
        </section>
      </div>
    </div>
  );
}
