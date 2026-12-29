"use client";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { addMonths, cap, dayWords, fmtDate, fmtTime, isNight, localYmd, monthGrid, monthIn, monthName, weekdayWord } from "@/lib/format";
import type { ScheduleEvent } from "@/lib/queries";
import { SPORTS, sportStyle } from "@/lib/sports";
import { bookingAction, SeatsLeft } from "./EventBits";
import { Icon } from "./icons";
import { Sheet } from "./Sheet";

function byDay(list: ScheduleEvent[]) {
  const m = new Map<string, ScheduleEvent[]>();
  for (const e of list) {
    const d = localYmd(e.starts_at);
    m.set(d, [...(m.get(d) ?? []), e]);
  }
  // Внутри дня — по времени; события без точного времени в конце дня
  for (const v of m.values()) v.sort((a, b) => Number(b.time_known) - Number(a.time_known) || +new Date(a.starts_at) - +new Date(b.starts_at));
  return [...m];
}

function Row({ e }: { e: ScheduleEvent }) {
  const c = sportStyle(e.sport);
  const act = e.over ? null : bookingAction(e);
  return (
    <li className={`tk ${e.over || e.status === "cancelled" ? "off" : ""}`}>
      <div className="tk-t">
        {e.time_known ? <b>{fmtTime(e.starts_at)}</b> : <span>Время уточняется</span>}
        {e.time_known && isNight(e.starts_at) && <span>ночь</span>}
      </div>
      <div className="tk-b">
        <p className="tk-s"><i style={{ background: c.bg }} />{c.label}</p>
        <h4><Link href={`/events/${e.slug}`}>{e.title}</Link></h4>
        {(e.tournament_name || e.stage) && <p className="muted">{[e.tournament_name, e.stage].filter(Boolean).join(" · ")}</p>}
        <p className="tk-st">
          {e.over ? <span className="left none">Завершено</span> : <SeatsLeft e={e} />}
          {!e.over && e.status === "postponed" && <span className="tag y">Перенесено</span>}
          {!e.over && e.seat_price > 0 && <span className="tag y">Депозит</span>}
        </p>
      </div>
      {act && (
        <Link className={`tk-go ${act.kind}`} href={act.href} aria-label={`${act.long}: ${e.title}, ${fmtDate(e.starts_at)}`}>
          {act.short}
        </Link>
      )}
    </li>
  );
}

function Days({ list }: { list: ScheduleEvent[] }) {
  return byDay(list).map(([d, evs]) => {
    const nights = evs.filter((e) => e.time_known && isNight(e.starts_at));
    return (
      <section key={d} className="day">
        <h3>
          {fmtDate(evs[0].starts_at)} <span>{weekdayWord(evs[0].starts_at)}</span>
        </h3>
        {nights.length > 0 && <p className="muted small">{fmtTime(nights[0].starts_at)} — это {dayWords(nights[0].starts_at)}</p>}
        <ul>{evs.map((e) => <Row key={e.id} e={e} />)}</ul>
      </section>
    );
  });
}

export function Schedule({ events, today }: { events: ScheduleEvent[]; today: string }) {
  const first = today.slice(0, 7);
  const [month, setMonth] = useState(first);
  const [day, setDay] = useState<string | null>(null);
  const [sport, setSport] = useState("all");
  const [query, setQuery] = useState("");
  const [cal, setCal] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  const last = events.reduce((m, e) => (localYmd(e.starts_at).slice(0, 7) > m ? localYmd(e.starts_at).slice(0, 7) : m), addMonths(first, 1));
  const sports = useMemo(() => Object.keys(SPORTS).filter((k) => events.some((e) => e.sport === k)), [events]);
  const ofSport = events.filter((e) => sport === "all" || e.sport === sport);
  const q = query.trim().toLowerCase();
  const shown = ofSport.filter((e) => {
    // Поиск идёт по всем месяцам сразу, чтобы не листать их в поисках одного матча
    if (q) return `${e.title} ${e.stage ?? ""} ${e.tournament_name ?? ""} ${SPORTS[e.sport] ?? ""}`.toLowerCase().includes(q);
    const d = localYmd(e.starts_at);
    return day ? d === day : d.startsWith(month);
  });
  const next = shown.filter((e) => !e.over);
  const past = shown.filter((e) => e.over);
  const count = new Map<string, number>();
  for (const e of ofSport) count.set(localYmd(e.starts_at), (count.get(localYmd(e.starts_at)) ?? 0) + 1);

  // После выбора месяца, даты или вида спорта поднимаем панель к шапке, чтобы результат был сразу виден
  const toTop = () => requestAnimationFrame(() => top.current?.scrollIntoView());
  const go = (n: number) => {
    setMonth(addMonths(month, n));
    setDay(null);
    setQuery("");
    if (!cal) toTop();
  };
  const arrows = (n: -1 | 1) => {
    const to = addMonths(month, n);
    return (
      <button type="button" className="arr" disabled={to < first || to > last} onClick={() => go(n)} aria-label={`${n < 0 ? "Предыдущий" : "Следующий"} месяц`}>
        {n < 0 ? "‹" : "›"}
      </button>
    );
  };

  return (
    <section className="sch" aria-labelledby="sch-t">
      <h2 id="sch-t">Расписание трансляций</h2>
      {events.some((e) => e.is_demo) && <p className="muted small">Это пример афиши. Настоящие события появятся перед открытием.</p>}
      <div className="sch-d">
        <div className="sch-a" ref={top} />
        <div className="sch-nav">
          <div className="mon">
            {arrows(-1)}
            <b aria-live="polite">{q ? "Все месяцы" : monthName(month)}</b>
            {arrows(1)}
            <button type="button" className="calb" onClick={() => setCal(true)} aria-haspopup="dialog"><Icon name="afisha" />Дата</button>
          </div>
          <div className="chips" role="group" aria-label="Вид спорта">
            {["all", ...sports].map((k) => (
              <button key={k} type="button" className="chip" aria-pressed={sport === k} onClick={() => { setSport(k); toTop(); }}>
                {k === "all" ? "Все" : SPORTS[k]}
              </button>
            ))}
          </div>
        </div>
        <input className="q" type="search" placeholder="Поиск" aria-label="Поиск по афише" value={query} onChange={(e) => { setQuery(e.target.value); setDay(null); }} enterKeyHint="search" />
        {day && !q && (
          <div className="row between">
            <p>Только {fmtDate(`${day}T12:00:00Z`)}</p>
            <button type="button" className="link" onClick={() => setDay(null)}>Весь месяц</button>
          </div>
        )}
        <Days list={next} />
        {next.length === 0 && (
          <div className="empty">
            <p>{q ? "Ничего не нашлось." : day ? "В этот день трансляций нет." : `${month === first ? "Предстоящих трансляций" : "Трансляций"} ${monthIn(month)} ${month === first ? "больше нет" : "пока нет"}${sport === "all" ? "" : ` в разделе «${SPORTS[sport]}»`}.`}</p>
            {!q && !day && month < last && <button type="button" className="btn ghost" onClick={() => go(1)}>Смотреть {monthName(addMonths(month, 1)).toLowerCase()}</button>}
          </div>
        )}
        {past.length > 0 && (
          <details className="past">
            <summary>Прошедшие трансляции ({past.length})</summary>
            <Days list={[...past].reverse()} />
          </details>
        )}
        {cal && (
          <Sheet title="Выбери дату" onClose={() => setCal(false)}>
            <div className="mon">{arrows(-1)}<b aria-live="polite">{monthName(month)}</b>{arrows(1)}</div>
            <div className="cal">
              {["пн", "вт", "ср", "чт", "пт", "сб", "вс"].map((d) => <span key={d} aria-hidden>{d}</span>)}
              {monthGrid(month).map((d, i) =>
                d ? (
                  <button key={d} type="button" disabled={!count.has(d)} aria-pressed={d === day} aria-current={d === today ? "date" : undefined}
                    aria-label={`${fmtDate(`${d}T12:00:00Z`)}${count.has(d) ? `, трансляций: ${count.get(d)}` : ", трансляций нет"}`}
                    onClick={() => { setDay(d); setQuery(""); setCal(false); toTop(); }}>
                    {Number(d.slice(8))}
                  </button>
                ) : <i key={`x${i}`} />,
              )}
            </div>
            <p className="muted small">Светлым отмечены дни, когда есть трансляции.</p>
          </Sheet>
        )}
      </div>
    </section>
  );
}
