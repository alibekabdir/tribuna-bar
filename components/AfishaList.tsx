"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { EventCard } from "@/lib/queries";
import { SPORTS } from "@/lib/sports";
import { Poster, SeatsLeft, When } from "./EventBits";

export function AfishaList({ events }: { events: EventCard[] }) {
  const [sport, setSport] = useState("all");
  const [query, setQuery] = useState("");
  // Фильтры появляются по мере появления событий этого вида
  const sports = useMemo(() => Object.keys(SPORTS).filter((k) => events.some((e) => e.sport === k)), [events]);
  const q = query.trim().toLowerCase();
  const list = events.filter((e) => (sport === "all" || e.sport === sport) && (!q || `${e.title} ${e.stage ?? ""} ${SPORTS[e.sport] ?? ""}`.toLowerCase().includes(q)));
  return (
    <>
      <div className="chips" role="group" aria-label="Вид спорта">
        {["all", ...sports].map((k) => (
          <button key={k} type="button" className="chip" aria-pressed={sport === k} onClick={() => setSport(k)}>
            {k === "all" ? "Все" : SPORTS[k]}
          </button>
        ))}
      </div>
      <input className="q" type="search" placeholder="Поиск" aria-label="Поиск по афише" value={query} onChange={(e) => setQuery(e.target.value)} enterKeyHint="search" />
      <div className="evs">
        {list.map((e) => (
          <Link key={e.id} className="ev" href={`/events/${e.slug}`}>
            <Poster e={e} />
            <div className="ev-b">
              <h2>{e.title}</h2>
              <p className="small"><When e={e} /></p>
              <div className="row" style={{ gap: 6 }}>
                <SeatsLeft e={e} />
                {e.seat_price > 0 && <span className="tag y">Депозит</span>}
                {e.status === "postponed" && <span className="tag y">Перенесено</span>}
              </div>
            </div>
          </Link>
        ))}
        {list.length === 0 && <p className="muted">{events.length ? "Ничего не нашлось." : "Скоро здесь появятся события на две недели."}</p>}
      </div>
    </>
  );
}
