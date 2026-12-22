"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { BoardBooking, BoardSeat, HallPlan } from "@/lib/admin";
import { seatLines } from "@/lib/format";
import { adminApi } from "./api";

type Board = {
  seats: BoardSeat[];
  bookings: BoardBooking[];
  waitlist: { id: number; name: string; phone: string; group_size: number; comment: string | null; status: string; created_at: string }[];
};

const STATUS_RU: Record<string, string> = {
  pending: "Заявка",
  confirmed: "Подтверждена",
  arrived: "Пришли",
  cancelled: "Отменена",
  no_show: "Неявка",
};
const CHANNEL_RU: Record<string, string> = { site: "Сайт", whatsapp: "WhatsApp", phone: "Звонок", walk_in: "С улицы" };
const WL_RU: Record<string, string> = { waiting: "Ждёт", offered: "Предложили", booked: "Забронировал", closed: "Закрыто" };

const fmtTime = (d: string | Date) =>
  new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Almaty", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(d));

export function AdminBoard({
  eventId,
  hall,
  initial,
  canManage,
  focusBooking,
  startsAt,
}: {
  eventId: number;
  hall: HallPlan;
  initial: Board;
  canManage: boolean;
  focusBooking: number | null;
  startsAt: string;
}) {
  const [board, setBoard] = useState<Board>(initial);
  const [tab, setTab] = useState<"scheme" | "guests" | "waitlist">("scheme");
  const [sel, setSel] = useState<number[]>([]);
  const [current, setCurrent] = useState<number | null>(focusBooking);
  const [reseat, setReseat] = useState<number | null>(null);
  const [panel, setPanel] = useState<"none" | "book" | "block">("none");
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [filter, setFilter] = useState("");
  const [form, setForm] = useState({ name: "", phone: "", comment: "", channel: "whatsapp", arrived: false, guests: "" });
  const [reason, setReason] = useState("Частное мероприятие");
  const [confirmCancel, setConfirmCancel] = useState<number | null>(null);

  const reload = useCallback(async () => {
    const r = await adminApi<Board>(`/api/admin/events/${eventId}/board`);
    if (r.ok) setBoard(r.data);
  }, [eventId]);
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && reload(), 10_000);
    return () => clearInterval(t);
  }, [reload]);

  const say = (text: string, bad = false) => {
    setMsg({ text, bad });
    setTimeout(() => setMsg((m) => (m?.text === text ? null : m)), 6000);
  };

  const bookingById = useMemo(() => new Map(board.bookings.map((b) => [b.id, b])), [board.bookings]);
  const active = board.bookings.filter((b) => ["pending", "confirmed", "arrived"].includes(b.status));
  const people = active.reduce((n, b) => n + b.seats.length, 0);
  const arrived = board.bookings.filter((b) => b.status === "arrived").reduce((n, b) => n + b.seats.length, 0);
  const free = board.seats.filter((s) => s.state === "free").length;
  const cur = current ? bookingById.get(current) ?? null : null;

  const clickSeat = (s: BoardSeat) => {
    if (reseat) {
      // Режим пересадки: выбираем новые места (свои текущие места тоже можно оставить)
      const mine = s.booking_id === reseat;
      if (s.state !== "free" && !mine) return say(`${s.label}, место ${s.number}: занято`, true);
      setSel((x) => (x.includes(s.id) ? x.filter((i) => i !== s.id) : [...x, s.id]));
      return;
    }
    if (s.state === "booking" && s.booking_id) {
      setCurrent(s.booking_id);
      setSel([]);
      setPanel("none");
      return;
    }
    if (s.state === "free" || s.state === "block") {
      setCurrent(null);
      setSel((x) => (x.includes(s.id) ? x.filter((i) => i !== s.id) : [...x, s.id]));
      return;
    }
    if (s.state === "other_event") say(`Место занято на параллельной трансляции «${s.other_event}»`, true);
    if (s.state === "hold") say("Место сейчас выбирает гость на сайте (удержание до 5 минут)", true);
  };

  const selectRow = (row: number | "all") => {
    setCurrent(null);
    setSel(board.seats.filter((s) => (row === "all" || s.row === row) && (s.state === "free" || s.state === "block")).map((s) => s.id));
  };

  const act = async (url: string, method: string, body: unknown, ok: string) => {
    const r = await adminApi<{ message?: string; skipped?: number[] }>(url, method, body);
    if (r.ok) {
      say(ok);
      await reload();
    } else {
      say(r.data.message ?? "Ошибка", true);
      await reload();
    }
    return r.ok;
  };

  const selSeats = sel.map((id) => board.seats.find((s) => s.id === id)!).filter(Boolean);
  const selFree = selSeats.filter((s) => s.state === "free");
  const selBlocked = selSeats.filter((s) => s.state === "block");
  const label = (seats: { label: string; number: number }[]) => seatLines(seats).join("; ");

  const visibleBookings = board.bookings.filter((b) => {
    const f = filter.trim().toLowerCase();
    if (!f) return true;
    const digits = f.replace(/\D/g, "");
    return b.name.toLowerCase().includes(f) || b.code.toLowerCase().includes(f) || (digits.length > 2 && b.phone.replace(/\D/g, "").includes(digits));
  });

  return (
    <div className="stack">
      <div className="kpis">
        <div className="kpi">
          <b>{people}</b>
          <span>мест в бронях</span>
        </div>
        <div className="kpi">
          <b>{active.length}</b>
          <span>групп</span>
        </div>
        <div className="kpi">
          <b>{arrived}</b>
          <span>пришли</span>
        </div>
        <div className="kpi">
          <b>{free}</b>
          <span>свободно</span>
        </div>
        <div className="kpi">
          <b>{board.waitlist.filter((w) => w.status === "waiting").length}</b>
          <span>ждут места</span>
        </div>
      </div>

      <div className="seg" role="group" aria-label="Раздел">
        <button aria-pressed={tab === "scheme"} onClick={() => setTab("scheme")}>
          Схема
        </button>
        <button aria-pressed={tab === "guests"} onClick={() => setTab("guests")}>
          Гости ({board.bookings.length})
        </button>
        <button aria-pressed={tab === "waitlist"} onClick={() => setTab("waitlist")}>
          Ожидание ({board.waitlist.length})
        </button>
      </div>

      {canManage && Date.parse(startsAt) <= Date.now() && active.length > board.bookings.filter((b) => b.status === "arrived").length && (
        <button
          className="btn btn-ghost btn-sm"
          style={{ justifySelf: "start" }}
          onClick={() => confirm("Трансляция началась. Освободить места всех, кто ещё не отмечен как пришедший?") && act(`/api/admin/events/${eventId}/release`, "POST", undefined, "Места непришедших свободны")}
        >
          Матч начался: освободить места непришедших
        </button>
      )}
      {msg && <div className={`notice ${msg.bad ? "notice-bad" : "notice-ok"} small`} role="status">{msg.text}</div>}

      {tab === "scheme" && (
        <div className="grid-board">
          <div className="stack">
            {canManage && !reseat && (
              <div className="actions">
                {[...new Map(board.seats.map((s) => [s.row, s.label]))].map(([r, name]) => (
                  <button key={r} className="btn btn-ghost btn-sm" onClick={() => selectRow(r)}>
                    {name.replace("Трибуна, ", "")}
                  </button>
                ))}
                <button className="btn btn-ghost btn-sm" onClick={() => selectRow("all")}>
                  Весь зал
                </button>
                {sel.length > 0 && (
                  <button className="btn btn-ghost btn-sm" onClick={() => setSel([])}>
                    Снять выбор
                  </button>
                )}
              </div>
            )}
            {reseat && (
              <div className="notice notice-warn small">
                Пересадка брони {bookingById.get(reseat)?.code}: выберите новые места на схеме ({sel.length} выбрано).{" "}
                <button
                  className="btn btn-primary btn-sm"
                  disabled={!sel.length}
                  onClick={async () => {
                    if (await act(`/api/admin/bookings/${reseat}`, "PATCH", { seatIds: sel }, "Гости пересажены")) {
                      setReseat(null);
                      setSel([]);
                    }
                  }}
                >
                  Сохранить пересадку
                </button>{" "}
                <button className="btn btn-ghost btn-sm" onClick={() => (setReseat(null), setSel([]))}>
                  Отмена
                </button>
              </div>
            )}
            <AdminScheme hall={hall} seats={board.seats} sel={sel} current={cur} bookingById={bookingById} onSeat={clickSeat} />
            <div className="legend">
              <span><i className="lg-free" /> свободно</span>
              <span><i style={{ background: "#1f5c43", border: "2px solid #7fe0ae" }} /> бронь</span>
              <span><i style={{ background: "#5a4a12", border: "2px solid #f2c94c" }} /> заявка</span>
              <span><i style={{ background: "#1b3a57", border: "2px solid #7cc4ff" }} /> пришли</span>
              <span><i className="lg-na" /> закрыто</span>
              <span><i style={{ background: "#2a2f2d", border: "2px dashed #6c7772" }} /> выбирает гость / др. трансляция</span>
            </div>
          </div>

          <div className="stack">
            {cur ? (
              <BookingCard
                b={cur}
                canManage={canManage}
                confirmCancel={confirmCancel === cur.id}
                onAction={async (action) => {
                  if (action === "reseat") {
                    setReseat(cur.id);
                    setSel(cur.seats.map((s) => s.id));
                    return;
                  }
                  if (action === "cancel" && confirmCancel !== cur.id) return setConfirmCancel(cur.id);
                  setConfirmCancel(null);
                  const map: Record<string, [string, string]> = {
                    arrived: ["arrived", "Отмечен приход"],
                    no_show: ["no_show", "Отмечена неявка, места освобождены"],
                    confirmed: ["confirmed", "Бронь подтверждена"],
                    cancel: ["cancelled", "Бронь отменена, места свободны"],
                  };
                  const [status, ok] = map[action];
                  await act(`/api/admin/bookings/${cur.id}`, "PATCH", { status }, ok);
                }}
                onClose={() => setCurrent(null)}
              />
            ) : sel.length > 0 && canManage && !reseat ? (
              <div className="card stack">
                <strong>Выбрано: {label(selSeats)}</strong>
                <div className="actions">
                  {selFree.length > 0 && (
                    <button className="btn btn-primary btn-sm" onClick={() => setPanel("book")}>
                      Забронировать вручную ({selFree.length})
                    </button>
                  )}
                  {selFree.length > 0 && (
                    <button className="btn btn-ghost btn-sm" onClick={() => setPanel("block")}>
                      Закрыть места
                    </button>
                  )}
                  {selBlocked.length > 0 && (
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={async () => {
                        await act("/api/admin/seats", "POST", { eventId, seatIds: selBlocked.map((s) => s.id), action: "unblock" }, "Места открыты");
                        setSel([]);
                      }}
                    >
                      Открыть закрытые ({selBlocked.length})
                    </button>
                  )}
                </div>
                {panel === "book" && selFree.length > 0 && (
                  <form
                    className="stack"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const ok = await act(
                        "/api/admin/bookings",
                        "POST",
                        {
                          eventId,
                          seatIds: selFree.map((s) => s.id),
                          name: form.name,
                          phone: form.phone,
                          comment: form.comment || null,
                          channel: form.channel,
                          arrived: form.arrived,
                          guests: form.guests ? Number(form.guests) : undefined,
                        },
                        "Бронь создана и сразу видна на сайте",
                      );
                      if (ok) {
                        setSel([]);
                        setPanel("none");
                        setForm({ name: "", phone: "", comment: "", channel: form.channel, arrived: false, guests: "" });
                      }
                    }}
                  >
                    <div className="field">
                      <label>Канал</label>
                      <select value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}>
                        <option value="whatsapp">WhatsApp</option>
                        <option value="phone">Звонок</option>
                        <option value="walk_in">Гость с улицы</option>
                      </select>
                    </div>
                    <div className="field">
                      <label>Имя</label>
                      <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                    </div>
                    <div className="field">
                      <label>Телефон с кодом страны</label>
                      <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+7 701 123 45 67" required />
                    </div>
                    <div className="field">
                      <label>Гостей (если не равно числу мест)</label>
                      <input type="number" min={1} value={form.guests} onChange={(e) => setForm({ ...form, guests: e.target.value })} placeholder={String(selFree.length)} />
                    </div>
                    <div className="field">
                      <label>Комментарий</label>
                      <input value={form.comment} onChange={(e) => setForm({ ...form, comment: e.target.value })} />
                    </div>
                    <label className="check">
                      <input type="checkbox" checked={form.arrived} onChange={(e) => setForm({ ...form, arrived: e.target.checked })} />
                      <span>Гости уже в зале — сразу отметить приход</span>
                    </label>
                    <button className="btn btn-primary">Создать бронь</button>
                  </form>
                )}
                {panel === "block" && selFree.length > 0 && (
                  <form
                    className="stack"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await act("/api/admin/seats", "POST", { eventId, seatIds: selFree.map((s) => s.id), action: "block", reason }, "Места закрыты");
                      setSel([]);
                      setPanel("none");
                    }}
                  >
                    <div className="field">
                      <label>Причина (видна только команде)</label>
                      <input value={reason} onChange={(e) => setReason(e.target.value)} />
                    </div>
                    <button className="btn btn-primary">Закрыть {selFree.length} мест</button>
                  </form>
                )}
              </div>
            ) : (
              <div className="card muted small">
                Нажмите на занятое место, чтобы открыть бронь. Нажмите на свободные места, чтобы внести бронь из WhatsApp или звонка, или закрыть их.
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "guests" && (
        <div className="stack">
          <div className="row-flex">
            <input className="field" style={{ flex: 1, minHeight: 44, borderRadius: 10, border: "1px solid var(--line)", background: "var(--graphite)", color: "var(--text)", padding: "0 12px" }} placeholder="Фильтр: имя, номер, телефон" value={filter} onChange={(e) => setFilter(e.target.value)} />
            {canManage && (
              <a className="btn btn-ghost btn-sm" href={`/api/admin/export?kind=guests&event=${eventId}`}>
                Скачать список гостей (CSV)
              </a>
            )}
          </div>
          <div className="table-wrap">
            <table className="t">
              <thead>
                <tr>
                  <th>Номер</th>
                  <th>Гость</th>
                  <th>Места</th>
                  <th>Статус</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {visibleBookings.map((b) => (
                  <tr key={b.id}>
                    <td className="num">
                      {b.code}
                      <div className="muted small">{CHANNEL_RU[b.channel] ?? b.channel}</div>
                    </td>
                    <td>
                      <strong>{b.name}</strong>
                      <div className="num small">
                        <a href={`tel:${b.phone}`}>{b.phone}</a>
                      </div>
                      {b.comment && <div className="muted small">«{b.comment}»</div>}
                    </td>
                    <td className="num">
                      {label(b.seats)}
                      <div className="muted small">гостей: {b.guests}</div>
                    </td>
                    <td className={`st-${b.status}`}>{STATUS_RU[b.status]}</td>
                    <td>
                      <div className="actions">
                        {["confirmed", "pending"].includes(b.status) && (
                          <button className="btn btn-primary btn-sm" onClick={() => act(`/api/admin/bookings/${b.id}`, "PATCH", { status: "arrived" }, `${b.name}: приход отмечен`)}>
                            Пришли
                          </button>
                        )}
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setCurrent(b.id);
                            setTab("scheme");
                          }}
                        >
                          На схеме
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {visibleBookings.length === 0 && (
                  <tr>
                    <td colSpan={5} className="muted">
                      Броней нет
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "waitlist" && (
        <div className="stack">
          <div className="muted small">Освободившееся место предлагайте вручную — по порядку заявок и размеру группы.</div>
          <div className="table-wrap">
            <table className="t">
              <thead>
                <tr>
                  <th>Время заявки</th>
                  <th>Контакт</th>
                  <th>Группа</th>
                  <th>Статус</th>
                </tr>
              </thead>
              <tbody>
                {board.waitlist.map((w) => (
                  <tr key={w.id}>
                    <td className="num">{fmtTime(w.created_at)}</td>
                    <td>
                      <strong>{w.name}</strong>
                      <div className="num small">
                        <a href={`tel:${w.phone}`}>{w.phone}</a>
                      </div>
                      {w.comment && <div className="muted small">{w.comment}</div>}
                    </td>
                    <td className="num">{w.group_size}</td>
                    <td>
                      {canManage ? (
                        <select value={w.status} onChange={(e) => act("/api/admin/waitlist", "PATCH", { id: w.id, status: e.target.value }, "Статус обновлён")}>
                          {Object.entries(WL_RU).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      ) : (
                        WL_RU[w.status]
                      )}
                    </td>
                  </tr>
                ))}
                {board.waitlist.length === 0 && (
                  <tr>
                    <td colSpan={4} className="muted">
                      Лист ожидания пуст
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function BookingCard({
  b,
  canManage,
  confirmCancel,
  onAction,
  onClose,
}: {
  b: BoardBooking;
  canManage: boolean;
  confirmCancel: boolean;
  onAction: (a: "arrived" | "no_show" | "confirmed" | "cancel" | "reseat") => void;
  onClose: () => void;
}) {
  const activeB = ["pending", "confirmed", "arrived"].includes(b.status);
  return (
    <div className="booking-card focus">
      <div className="row-flex" style={{ justifyContent: "space-between" }}>
        <strong className="num">{b.code}</strong>
        <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Закрыть">
          ✕
        </button>
      </div>
      <div style={{ fontSize: 18, fontWeight: 800 }}>{b.name}</div>
      <a className="num" href={`tel:${b.phone}`}>
        {b.phone}
      </a>
      <div>
        Места: <strong className="num">{seatLines(b.seats).join("; ") || "—"}</strong> · гостей: {b.guests}
      </div>
      <div className={`st-${b.status}`}>
        {STATUS_RU[b.status]} · {CHANNEL_RU[b.channel] ?? b.channel} · создана {fmtTime(b.created_at)}
        {b.arrived_at && <> · пришли {fmtTime(b.arrived_at)}</>}
      </div>
      {b.comment && <div className="muted small">«{b.comment}»</div>}
      <div className="actions">
        {b.status === "pending" && canManage && (
          <button className="btn btn-primary btn-sm" onClick={() => onAction("confirmed")}>
            Подтвердить
          </button>
        )}
        {["pending", "confirmed", "no_show"].includes(b.status) && (
          <button className="btn btn-primary btn-sm" onClick={() => onAction("arrived")}>
            Пришли
          </button>
        )}
        {canManage && activeB && b.status !== "arrived" && (
          <button className="btn btn-ghost btn-sm" onClick={() => onAction("no_show")}>
            Неявка
          </button>
        )}
        {canManage && activeB && (
          <button className="btn btn-ghost btn-sm" onClick={() => onAction("reseat")}>
            Пересадить
          </button>
        )}
        {canManage && activeB && (
          <button className="btn btn-danger btn-sm" onClick={() => onAction("cancel")}>
            {confirmCancel ? "Точно отменить?" : "Отменить"}
          </button>
        )}
      </div>
    </div>
  );
}

function AdminScheme({
  hall,
  seats,
  sel,
  current,
  bookingById,
  onSeat,
}: {
  hall: HallPlan;
  seats: BoardSeat[];
  sel: number[];
  current: BoardBooking | null;
  bookingById: Map<number, BoardBooking>;
  onSeat: (s: BoardSeat) => void;
}) {
  const S = 56;
  const L = hall.layout;
  const style = (s: BoardSeat) => {
    if (sel.includes(s.id)) return { fill: "#c6f04a", stroke: "#c6f04a", ink: "#10170c", dash: undefined };
    if (s.state === "booking") {
      const b = s.booking_id ? bookingById.get(s.booking_id) : null;
      if (b?.status === "arrived") return { fill: "#1b3a57", stroke: "#7cc4ff", ink: "#eef2ee", dash: undefined };
      if (b?.status === "pending") return { fill: "#5a4a12", stroke: "#f2c94c", ink: "#eef2ee", dash: undefined };
      return { fill: "#1f5c43", stroke: "#7fe0ae", ink: "#eef2ee", dash: undefined };
    }
    if (s.state === "block") return { fill: "url(#hatchA)", stroke: "#4a514d", ink: "#9aa6a0", dash: undefined };
    if (s.state === "hold" || s.state === "other_event") return { fill: "#2a2f2d", stroke: "#6c7772", ink: "#9aa6a0", dash: "5 4" };
    return { fill: "#0e2a1f", stroke: "#2f8a62", ink: "#eef2ee", dash: undefined };
  };
  return (
    <div className="viewport" style={{ maxHeight: "none" }}>
      <svg viewBox={`0 0 ${hall.width} ${hall.height}`} style={{ width: "100%", display: "block", minWidth: 560 }}>
        <defs>
          <pattern id="hatchA" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="8" height="8" fill="#1c201e" />
            <rect width="3" height="8" fill="#2a2f2d" />
          </pattern>
        </defs>
        {L.screen && (
          <g>
            <rect x={L.screen.x} y={L.screen.y} width={L.screen.w} height={L.screen.h} rx="8" fill="#dfe9ff" />
            <text x={L.screen.x + L.screen.w / 2} y={L.screen.y + L.screen.h / 2 + 9} textAnchor="middle" fontSize="26" fontWeight="800" fill="#0f1311" letterSpacing="6">
              {L.screen.label}
            </text>
          </g>
        )}
        {L.entrance && (
          <text x={L.entrance.x + L.entrance.w / 2} y={L.entrance.y + L.entrance.h / 2 + 7} textAnchor="middle" fontSize="20" fontWeight="800" fill="#c6f04a">
            ↓ {L.entrance.label}
          </text>
        )}
        {seats.map((s) => {
          const st = style(s);
          const isCur = current?.seats.some((x) => x.id === s.id);
          const b = s.booking_id ? bookingById.get(s.booking_id) : null;
          return (
            <g key={s.id} onClick={() => onSeat(s)} style={{ cursor: "pointer" }} role="button" aria-label={`${s.label}, место ${s.number}`}>
              <title>
                {`${s.label}, место ${s.number}` +
                  (b ? ` — ${b.name}, ${b.code}` : s.state === "block" ? ` — закрыто: ${s.block_reason}` : s.state === "other_event" ? ` — ${s.other_event}` : "")}
              </title>
              <rect x={s.x - S / 2} y={s.y - S / 2} width={S} height={S} rx="12" fill={st.fill} stroke={isCur ? "#ffffff" : st.stroke} strokeWidth={isCur ? 6 : 3} strokeDasharray={st.dash} />
              <text x={s.x} y={s.y + 9} textAnchor="middle" fontSize="26" fontWeight="800" fill={st.ink} style={{ pointerEvents: "none" }}>
                {s.number}
              </text>
              {b && (
                <text x={s.x} y={s.y + S / 2 + 16} textAnchor="middle" fontSize="13" fill="#9aa6a0" style={{ pointerEvents: "none" }}>
                  {b.name.split(" ")[0].slice(0, 8)}
                </text>
              )}
            </g>
          );
        })}
        {[...new Set(seats.map((s) => s.row))].map((r) => {
          // Подпись ряда: у трибуны слева, у столов, стойки и балкона сверху
          const first = seats.find((s) => s.row === r)!;
          const left = r < 10;
          const top = seats.filter((s) => s.row === r).reduce((a, b) => (b.y < a.y ? b : a));
          return (
            <text key={r} x={left ? first.x - S / 2 - 12 : top.x - S / 2} y={left ? first.y + 8 : top.y - S / 2 - 8} textAnchor={left ? "end" : "start"} fontSize={left ? 22 : 16} fontWeight="700" fill="#a9b8ab">
              {left || r === 21 ? first.short : first.label.replace(", ", " · ")}
            </text>
          );
        })}
      </svg>
    </div>
  );
}
