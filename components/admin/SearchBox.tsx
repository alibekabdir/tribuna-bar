"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { adminApi } from "./api";

type R = { id: number; code: string; name: string; phone: string; status: string; guests: number; event_id: number; title: string; starts_at: string };

export function SearchBox() {
  const [qv, setQ] = useState("");
  const [res, setRes] = useState<R[]>([]);
  useEffect(() => {
    if (qv.trim().length < 2) return setRes([]);
    const t = setTimeout(async () => {
      const r = await adminApi<{ results: R[] }>(`/api/admin/search?q=${encodeURIComponent(qv)}`);
      if (r.ok) setRes(r.data.results);
    }, 250);
    return () => clearTimeout(t);
  }, [qv]);
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="field">
        <label htmlFor="search">Найти бронь: имя, номер брони или телефон</label>
        <input id="search" value={qv} onChange={(e) => setQ(e.target.value)} placeholder="Например, TB-7K2… или 701 123" />
      </div>
      {res.length > 0 && (
        <div className="table-wrap">
          <table className="t">
            <tbody>
              {res.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link href={`/admin/events/${r.event_id}?booking=${r.id}`}>{r.code}</Link>
                  </td>
                  <td>{r.name}</td>
                  <td className="num">{r.phone}</td>
                  <td className={`st-${r.status}`}>{r.status}</td>
                  <td>{r.title}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {qv.trim().length >= 2 && res.length === 0 && <div className="muted small">Ничего не найдено</div>}
    </div>
  );
}
