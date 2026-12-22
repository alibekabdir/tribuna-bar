import type { Metadata } from "next";
import Link from "next/link";
import { RulesList } from "@/components/Contact";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Правила брони" };

export default async function RulesPage() {
  const s = await getSettings();
  return (
    <div className="wrap">
      <h1>Правила брони</h1>
      <RulesList s={s} />
      <section className="card" id="privacy">
        <h3>Имя и телефон</h3>
        <p className="muted" style={{ whiteSpace: "pre-line" }}>{s.privacyText}</p>
      </section>
      <Link className="btn" href="/afisha">К афише</Link>
    </div>
  );
}
