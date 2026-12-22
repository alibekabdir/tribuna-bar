"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { adminApi } from "./api";

export function ScoreForm({ eventId, teams, initial }: { eventId: number; teams: [string, string]; initial: [number | null, number | null] }) {
  const router = useRouter();
  const [v, setV] = useState(initial.map((x) => (x === null ? "" : String(x))));
  const [err, setErr] = useState<string | null>(null);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (v.some((x) => x === "")) return setErr("Впишите оба числа");
    const r = await adminApi(`/api/admin/events/${eventId}/score`, "POST", { a: Number(v[0]), b: Number(v[1]) });
    setErr(r.ok ? null : (r.data.message ?? "Ошибка"));
    router.refresh();
  };
  return (
    <form className="card row-flex" onSubmit={save}>
      {teams.map((t, i) => (
        <label key={t} className="field" style={{ width: 170 }}>
          {t}
          <input type="number" min={0} max={99} value={v[i]} onChange={(e) => setV(v.map((x, k) => (k === i ? e.target.value : x)))} />
        </label>
      ))}
      <button className="btn btn-primary">Показать победителей</button>
      {err && <span className="field-error">{err}</span>}
    </form>
  );
}
