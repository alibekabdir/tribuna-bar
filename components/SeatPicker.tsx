"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { HallData, HallSeat } from "@/lib/queries";
import { fmtMoney, guestsLabel, plural, seatsLabel } from "@/lib/format";

type Status = "free" | "taken" | "unavailable" | "held";
type View = "free" | "selected" | "taken" | "unavailable";
type Mode = "scheme" | "photo" | "list";

export type PickerEvent = {
  id: number;
  slug: string;
  title: string;
  whenLabel: string;
  arriveLabel: string;
  seatPrice: number;
  conditions: string | null;
};
export type PickerSettings = {
  maxGroup: number;
  rulesText: string;
  privacyText: string;
  confirmationMode: "auto" | "manual";
  manualReplyNote: string;
};

const HOLD_KEY = "tb_hold";
export type StoredHold = { holdId: string; slug: string; eventId: number; expiresAt: number; seatIds: number[]; guests: number; title: string };

const STATUS_TEXT: Record<View, string> = {
  free: "свободно",
  selected: "выбрано",
  taken: "занято",
  unavailable: "недоступно",
};

function seatName(s: HallSeat) {
  return `ряд ${s.row}, место ${s.number}`;
}

async function api<T>(url: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: T }> {
  const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  let data: T;
  try {
    data = await res.json();
  } catch {
    data = {} as T;
  }
  return { ok: res.ok, status: res.status, data };
}

export function SeatPicker({
  event,
  hall,
  initial,
  settings,
  soldOut = false,
}: {
  event: PickerEvent;
  hall: HallData;
  initial: { id: number; status: Status }[];
  settings: PickerSettings;
  soldOut?: boolean;
}) {
  const router = useRouter();
  const seatsById = useMemo(() => new Map(hall.seats.map((s) => [s.id, s])), [hall.seats]);
  const [statuses, setStatuses] = useState<Map<number, Status>>(() => new Map(initial.map((s) => [s.id, s.status])));
  const [guests, setGuests] = useState(1);
  const [selected, setSelected] = useState<number[]>([]);
  const [mode, setMode] = useState<Mode>("scheme");
  const [zoom, setZoom] = useState(1);
  const [phase, setPhase] = useState<"select" | "form">("select");
  const [hold, setHold] = useState<{ holdId: string; expiresAt: number } | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [toast, setToast] = useState<{ text: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: "", code: "+7", phone: "", comment: "", consent: false });
  const [formError, setFormError] = useState<string | null>(null);
  const idemKey = useRef<string>("");
  const tracked = useRef(false);
  const viewportRef = useRef<HTMLDivElement>(null);

  const showToast = useCallback((text: string, ok = false) => {
    setToast({ text, ok });
    window.setTimeout(() => setToast((t) => (t?.text === text ? null : t)), 4500);
  }, []);

  const viewOf = useCallback(
    (id: number): View => {
      if (selected.includes(id)) return "selected";
      const st = statuses.get(id) ?? "unavailable";
      if (st === "held") return "free"; // собственное удержание
      return st;
    },
    [selected, statuses],
  );

  // ---------- Обновление доступности: каждые 10 секунд и при возврате на вкладку
  const refresh = useCallback(async () => {
    const r = await api<{ seats: { id: number; status: Status }[] }>(`/api/events/${event.id}/availability`);
    if (!r.ok) return;
    const map = new Map(r.data.seats.map((s) => [s.id, s.status]));
    setStatuses(map);
    setSelected((sel) => {
      const lost = sel.filter((id) => {
        const st = map.get(id);
        return st !== "free" && st !== "held";
      });
      if (lost.length && phase === "select") {
        const names = lost.map((id) => seatsById.get(id)).filter(Boolean).map((s) => seatName(s!));
        showToast(`Пока вы выбирали, ${names.join(", ")} ${lost.length > 1 ? "заняли" : "заняли"}. Выберите другое место.`);
        return sel.filter((id) => !lost.includes(id));
      }
      return sel;
    });
  }, [event.id, phase, seatsById, showToast]);

  useEffect(() => {
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 10_000);
    const onVis = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [refresh]);

  // ---------- Восстановление удержания после перехода в меню и обратно
  useEffect(() => {
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem(HOLD_KEY);
    } catch {}
    if (!raw) return;
    const stored = JSON.parse(raw) as StoredHold;
    if (stored.slug !== event.slug) return;
    (async () => {
      const r = await api<{ holdId: string; seatIds: number[]; guests: number; expiresAt: string; serverNow: string }>(
        `/api/holds/${stored.holdId}`,
      );
      if (!r.ok) {
        sessionStorage.removeItem(HOLD_KEY);
        return;
      }
      const expiresAt = Date.now() + (new Date(r.data.expiresAt).getTime() - new Date(r.data.serverNow).getTime());
      setGuests(r.data.guests);
      setSelected(r.data.seatIds);
      setHold({ holdId: r.data.holdId, expiresAt });
      idemKey.current = crypto.randomUUID();
      setPhase("form");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- Таймер удержания
  useEffect(() => {
    if (!hold) return;
    const tick = () => {
      const left = Math.max(0, Math.round((hold.expiresAt - Date.now()) / 1000));
      setRemaining(left);
      if (left <= 0) {
        setHold(null);
        setPhase("select");
        try {
          sessionStorage.removeItem(HOLD_KEY);
        } catch {}
        fetch(`/api/holds/${hold.holdId}`, { method: "DELETE" }).catch(() => {});
        showToast("Время удержания истекло, места освобождены. Проверьте доступность и выберите снова.");
        refresh();
      }
    };
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [hold, refresh, showToast]);

  // ---------- Выбор мест
  const trackStart = () => {
    if (tracked.current) return;
    tracked.current = true;
    fetch("/api/track", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ eventId: event.id, type: "seat_select_start" }) }).catch(() => {});
  };

  const toggleSeat = (id: number) => {
    if (phase !== "select") return;
    const v = viewOf(id);
    const s = seatsById.get(id)!;
    if (v === "taken") return showToast(`Ряд ${s.row}, место ${s.number} уже занято.`);
    if (v === "unavailable") return showToast(`Ряд ${s.row}, место ${s.number} сейчас недоступно.`);
    trackStart();
    if (v === "selected") {
      setSelected((sel) => sel.filter((x) => x !== id));
      return;
    }
    if (selected.length < guests) setSelected((sel) => [...sel, id]);
    else if (guests === 1) setSelected([id]);
    else
      showToast(
        `Уже выбрано ${selected.length} ${plural(selected.length, "место", "места", "мест")} на ${guestsLabel(guests)}. Снимите выбор с места или добавьте гостя.`,
      );
  };

  const changeGuests = (n: number) => {
    const next = Math.max(1, Math.min(settings.maxGroup, n));
    setGuests(next);
    setSelected((sel) => sel.slice(0, next));
  };

  /** Соседние места в одном ряду без прохода между ними. */
  const suggestAdjacent = () => {
    trackStart();
    const rows = [...new Set(hall.seats.map((s) => s.row))];
    const mid = (Math.min(...rows) + Math.max(...rows)) / 2;
    const order = [...rows].sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid) || a - b);
    for (const row of order) {
      const blocks = new Map<number, HallSeat[]>();
      for (const s of hall.seats.filter((x) => x.row === row)) blocks.set(s.block, [...(blocks.get(s.block) ?? []), s]);
      const candidates: { ids: number[]; score: number }[] = [];
      for (const seats of blocks.values()) {
        const sorted = seats.sort((a, b) => a.number - b.number);
        const center = (sorted.length - 1) / 2;
        for (let i = 0; i + guests <= sorted.length; i++) {
          const win = sorted.slice(i, i + guests);
          const consecutive = win.every((s, k) => k === 0 || s.number === win[k - 1].number + 1);
          const allFree = win.every((s) => {
            const st = statuses.get(s.id);
            return st === "free" || st === "held";
          });
          if (consecutive && allFree) candidates.push({ ids: win.map((s) => s.id), score: Math.abs(i + (guests - 1) / 2 - center) });
        }
      }
      if (candidates.length) {
        candidates.sort((a, b) => a.score - b.score);
        setSelected(candidates[0].ids);
        showToast(`Подобрали: ${seatsLabel(candidates[0].ids.map((id) => seatsById.get(id)!))}`, true);
        return;
      }
    }
    showToast(`Нет ${guests} соседних мест в одном ряду без прохода. Выберите места раздельно — например, в соседних рядах.`);
  };

  // ---------- Удержание и бронь
  const goToBooking = async () => {
    if (selected.length !== guests || busy) return;
    setBusy(true);
    try {
      const r = await api<{ holdId: string; expiresAt: string; serverNow: string; seats?: { id: number; status: Status }[]; seatIds?: number[]; message?: string }>(
        "/api/holds",
        { method: "POST", body: JSON.stringify({ eventId: event.id, seatIds: selected, guests }) },
      );
      if (r.status === 409) {
        if (r.data.seats) setStatuses(new Map(r.data.seats.map((s) => [s.id, s.status])));
        const lost = r.data.seatIds ?? [];
        setSelected((sel) => sel.filter((id) => !lost.includes(id)));
        const names = lost.map((id) => seatsById.get(id)).filter(Boolean).map((s) => seatName(s!));
        showToast(names.length ? `Только что заняли: ${names.join(", ")}. Выберите другое место — остальные места сохранены.` : r.data.message ?? "Места уже заняты");
        return;
      }
      if (!r.ok) {
        showToast(r.data.message ?? "Не удалось удержать места. Попробуйте ещё раз.");
        return;
      }
      const expiresAt = Date.now() + (new Date(r.data.expiresAt).getTime() - new Date(r.data.serverNow).getTime());
      setHold({ holdId: r.data.holdId, expiresAt });
      idemKey.current = crypto.randomUUID();
      setPhase("form");
      try {
        const stored: StoredHold = { holdId: r.data.holdId, slug: event.slug, eventId: event.id, expiresAt, seatIds: selected, guests, title: event.title };
        sessionStorage.setItem(HOLD_KEY, JSON.stringify(stored));
      } catch {}
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      showToast("Нет соединения. Проверьте интернет и попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  };

  const backToSelect = async () => {
    if (hold) fetch(`/api/holds/${hold.holdId}`, { method: "DELETE" }).catch(() => {});
    try {
      sessionStorage.removeItem(HOLD_KEY);
    } catch {}
    setHold(null);
    setPhase("select");
    refresh();
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!hold || busy) return;
    setFormError(null);
    if (form.name.trim().length < 2) return setFormError("Укажите имя");
    const digits = form.phone.replace(/\D/g, "");
    if (digits.length < 6) return setFormError("Укажите номер телефона");
    if (!form.consent) return setFormError("Нужно согласие на обработку данных");
    setBusy(true);
    try {
      const r = await api<{ token?: string; message?: string; error?: string }>("/api/bookings", {
        method: "POST",
        body: JSON.stringify({
          holdId: hold.holdId,
          name: form.name,
          phone: `${form.code}${digits}`,
          comment: form.comment || null,
          consent: true,
          idempotencyKey: idemKey.current,
        }),
      });
      if (r.ok && r.data.token) {
        try {
          sessionStorage.removeItem(HOLD_KEY);
        } catch {}
        router.push(`/booking/${r.data.token}?new=1`);
        return;
      }
      if (r.status === 410) {
        setHold(null);
        setPhase("select");
        refresh();
        showToast(r.data.message ?? "Время удержания истекло. Выберите места заново.");
        return;
      }
      setFormError(r.data.message ?? "Не удалось оформить бронь. Попробуйте ещё раз.");
    } catch {
      // Повторная отправка с тем же ключом вернёт ту же бронь — дублей не будет
      setFormError("Нет соединения. Нажмите «Подтвердить бронь» ещё раз — повторная отправка не создаст вторую бронь.");
    } finally {
      setBusy(false);
    }
  };

  // ---------- Масштаб: кнопки, щипок двумя пальцами, Ctrl + колесо
  useEffect(() => {
    // На узком экране фото по умолчанию крупнее, чтобы метки не слипались
    const narrow = window.innerWidth < 640;
    const z = mode === "photo" && narrow ? 2 : mode === "scheme" && narrow ? 1.25 : 1;
    setZoom(z);
    // После перерисовки центрируем область с местами
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const el = viewportRef.current;
        if (!el) return;
        el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
        el.scrollTop = mode === "photo" ? (el.scrollHeight - el.clientHeight) * 0.6 : 0;
      }),
    );
  }, [mode]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    let startDist = 0;
    let startZoom = 1;
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const onStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        startDist = dist(e.touches);
        startZoom = zoomRef.current;
      }
    };
    const onMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && startDist > 0) {
        e.preventDefault();
        applyZoom(startZoom * (dist(e.touches) / startDist));
      }
    };
    const onEnd = () => (startDist = 0);
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      applyZoom(zoomRef.current * (e.deltaY < 0 ? 1.1 : 0.9));
    };
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("wheel", onWheel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, mode]);

  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const applyZoom = (z: number) => {
    const el = viewportRef.current;
    const next = Math.max(1, Math.min(4, z));
    if (!el) return setZoom(next);
    // Сохраняем центр видимой области
    const cx = (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth;
    const cy = (el.scrollTop + el.clientHeight / 2) / el.scrollHeight;
    setZoom(next);
    requestAnimationFrame(() => {
      el.scrollLeft = cx * el.scrollWidth - el.clientWidth / 2;
      el.scrollTop = cy * el.scrollHeight - el.clientHeight / 2;
    });
  };

  // ---------- Отрисовка
  const selectedSeats = selected.map((id) => seatsById.get(id)!).filter(Boolean);
  const summaryLine = selectedSeats.length
    ? `${seatsLabel(selectedSeats)} · ${guestsLabel(guests)}`
    : `Выберите ${guests} ${plural(guests, "место", "места", "мест")} на схеме`;
  const sum = event.seatPrice * guests;
  const missing = guests - selected.length;
  const photoAvailable = !!hall.photo;
  const rows = useMemo(() => {
    const m = new Map<number, HallSeat[]>();
    for (const s of hall.seats) m.set(s.row, [...(m.get(s.row) ?? []), s]);
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  }, [hall.seats]);

  if (phase === "form" && hold) {
    const mm = String(Math.floor(remaining / 60)).padStart(1, "0");
    const ss = String(remaining % 60).padStart(2, "0");
    return (
      <div className="sheet">
        <div className={`timer ${remaining < 60 ? "low" : ""}`} role="timer" aria-live="off">
          <span>Места удержаны за вами</span>
          <span className="num" aria-label={`Осталось ${mm} минут ${ss} секунд`}>
            {mm}:{ss}
          </span>
        </div>
        <div className="card stack" style={{ gap: 6 }}>
          <div className="summary-line">{summaryLine}</div>
          <div className="muted small">
            {event.title} · {event.whenLabel}
          </div>
          <div className="muted small">Приходите к {event.arriveLabel}</div>
          {sum > 0 && <div className="small">Депозит: <strong className="num">{fmtMoney(sum)}</strong></div>}
          <button type="button" className="btn btn-ghost btn-sm" onClick={backToSelect} style={{ justifySelf: "start" }}>
            ← Изменить места
          </button>
        </div>
        <form className="stack" onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="bk-name">Имя</label>
            <input id="bk-name" autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required maxLength={80} />
          </div>
          <div className="field">
            <label htmlFor="bk-phone">Телефон</label>
            <div className="phone-row">
              <select aria-label="Код страны" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })}>
                <option value="+7">🇰🇿 +7</option>
                <option value="+998">🇺🇿 +998</option>
                <option value="+996">🇰🇬 +996</option>
                <option value="+992">🇹🇯 +992</option>
                <option value="+993">🇹🇲 +993</option>
                <option value="+994">🇦🇿 +994</option>
                <option value="+995">🇬🇪 +995</option>
                <option value="+90">🇹🇷 +90</option>
                <option value="+">Другой</option>
              </select>
              <input
                id="bk-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                placeholder="701 123 45 67"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                required
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="bk-comment">
              Комментарий <span className="muted">(необязательно)</span>
            </label>
            <textarea id="bk-comment" maxLength={500} value={form.comment} onChange={(e) => setForm({ ...form, comment: e.target.value })} placeholder="Например, придём к перерыву" />
          </div>
          <div className="notice small">
            <strong>Условия.</strong> {event.conditions ? event.conditions + " " : ""}
            {settings.rulesText}{" "}
            <Link href="/rules" target="_blank">
              Правила брони
            </Link>
          </div>
          {settings.confirmationMode === "manual" && <div className="notice notice-warn small">Бронь подтверждает администратор. {settings.manualReplyNote}</div>}
          <label className="check">
            <input type="checkbox" checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} />
            <span>
              Согласен(на) на обработку имени и телефона для связи по брони. {settings.privacyText}{" "}
              <Link href="/rules#privacy" target="_blank">
                Подробнее
              </Link>
            </span>
          </label>
          {formError && (
            <div className="notice notice-bad small" role="alert">
              {formError}
            </div>
          )}
          <button className="btn btn-primary btn-block" disabled={busy}>
            {busy ? "Отправляем…" : "Подтвердить бронь"}
          </button>
          <Link href={`/menu?event=${event.slug}`} className="btn btn-ghost btn-block">
            Посмотреть меню — таймер продолжит идти
          </Link>
        </form>
        {toast && <div className={`toast ${toast.ok ? "ok" : ""}`} role="status">{toast.text}</div>}
      </div>
    );
  }

  const seatButtonProps = (s: HallSeat) => {
    const v = viewOf(s.id);
    return {
      role: "button" as const,
      tabIndex: v === "taken" || v === "unavailable" ? -1 : 0,
      "aria-pressed": v === "selected",
      "aria-disabled": v === "taken" || v === "unavailable",
      "aria-label": `Ряд ${s.row}, место ${s.number}: ${STATUS_TEXT[v]}`,
      onClick: () => toggleSeat(s.id),
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggleSeat(s.id);
        }
      },
    };
  };

  return (
    <div className="picker">
      <div className="picker-bar">
        <div className="picker-bar-row">
          <div className="seg" role="group" aria-label="Вид">
            <button type="button" aria-pressed={mode === "scheme"} onClick={() => setMode("scheme")}>
              Схема
            </button>
            {photoAvailable && (
              <button type="button" aria-pressed={mode === "photo"} onClick={() => setMode("photo")}>
                Фото
              </button>
            )}
            <button type="button" aria-pressed={mode === "list"} onClick={() => setMode("list")}>
              Список
            </button>
          </div>
          <div className="stepper" aria-label="Количество гостей">
            <button type="button" onClick={() => changeGuests(guests - 1)} disabled={guests <= 1} aria-label="Меньше гостей">
              −
            </button>
            <output aria-live="polite" aria-label={guestsLabel(guests)} title="Гостей">
              <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden style={{ verticalAlign: "-2px", marginRight: 4 }}>
                <circle cx="12" cy="8" r="4" fill="currentColor" />
                <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" fill="currentColor" />
              </svg>
              {guests}
            </output>
            <button type="button" onClick={() => changeGuests(guests + 1)} disabled={guests >= settings.maxGroup} aria-label="Больше гостей">
              +
            </button>
          </div>
        </div>
      </div>
      <div className="picker-bar-row">
        <div className="legend" aria-label="Обозначения">
          <span>
            <i className="lg-free" /> свободно
          </span>
          <span>
            <i className="lg-sel">✓</i> выбрано
          </span>
          <span>
            <i className="lg-taken">✕</i> занято
          </span>
          <span>
            <i className="lg-na" /> недоступно
          </span>
        </div>
        {guests > 1 && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={suggestAdjacent}>
            Подобрать места рядом
          </button>
        )}
      </div>

      {mode === "list" ? (
        <div className="card rows-list" aria-label="Выбор мест списком по рядам">
          {rows.map(([row, seats]) => (
            <div key={row}>
              <h3>Ряд {row}</h3>
              <div className="seat-chips">
                {seats.map((s, i) => {
                  const v = viewOf(s.id);
                  const gap = i > 0 && seats[i - 1].block !== s.block;
                  return (
                    <span key={s.id} style={{ display: "contents" }}>
                      {gap && <span className="aisle-gap" aria-label="проход" />}
                      <span className={`seat-chip st-${v}`} {...seatButtonProps(s)}>
                        {v === "taken" ? "✕" : s.number}
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="viewport-wrap">
          <div className="zoom-ctl no-print">
            <button type="button" onClick={() => applyZoom(zoom * 1.35)} aria-label="Приблизить">
              +
            </button>
            <button type="button" onClick={() => applyZoom(zoom / 1.35)} aria-label="Отдалить" disabled={zoom <= 1}>
              −
            </button>
          </div>
          <div className="viewport" ref={viewportRef}>
            <div className="viewport-inner" style={{ width: `${zoom * 100}%` }}>
              {mode === "scheme" ? <Scheme hall={hall} viewOf={viewOf} seatProps={seatButtonProps} /> : <PhotoView hall={hall} viewOf={viewOf} seatProps={seatButtonProps} zoom={zoom} />}
            </div>
          </div>
        </div>
      )}
      <p className="muted small" style={{ margin: 0 }}>
        Увеличить: кнопка «+» или щипок двумя пальцами. Номера совпадают с табличками в зале.
      </p>

      <div className="summary" aria-live="polite" hidden={soldOut && selected.length === 0}>
        <div className="container">
          <div>
            <div className="summary-line">{summaryLine}</div>
            <div className="summary-sub">
              <span className="ellipsis">{event.conditions ?? "Бронь без предоплаты"}</span>
              {sum > 0 && <span className="num">Депозит {fmtMoney(sum)}</span>}
            </div>
          </div>
          <button className="btn btn-primary" disabled={missing !== 0 || busy} onClick={goToBooking}>
            {busy ? "Удерживаем места…" : missing > 0 ? `Выберите ещё ${missing}` : "Перейти к брони"}
          </button>
        </div>
      </div>
      {toast && <div className={`toast ${toast.ok ? "ok" : ""}`} role="status">{toast.text}</div>}
    </div>
  );
}

// ---------------------------------------------------------------- Схема

type SeatProps = (s: HallSeat) => Record<string, unknown>;

function Scheme({ hall, viewOf, seatProps }: { hall: HallData; viewOf: (id: number) => View; seatProps: SeatProps }) {
  const L = hall.layout;
  const S = 56;
  const rowsY = new Map<number, { y: number; minX: number; maxX: number }>();
  for (const s of hall.seats) {
    const r = rowsY.get(s.row) ?? { y: s.y, minX: s.x, maxX: s.x };
    r.minX = Math.min(r.minX, s.x);
    r.maxX = Math.max(r.maxX, s.x);
    rowsY.set(s.row, r);
  }
  const fill: Record<View, string> = { free: "#0e2a1f", selected: "#c6f04a", taken: "#3a403d", unavailable: "url(#hatch)" };
  const stroke: Record<View, string> = { free: "#2f8a62", selected: "#c6f04a", taken: "#4a514d", unavailable: "#3a403d" };
  const ink: Record<View, string> = { free: "#eef2ee", selected: "#10170c", taken: "#b9c1bc", unavailable: "#8a948f" };
  return (
    <div className="scheme">
      <svg viewBox={`0 0 ${hall.width} ${hall.height}`} role="group" aria-label="Схема трибуны, экран сверху">
        <defs>
          <pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="8" height="8" fill="#1c201e" />
            <rect width="3" height="8" fill="#2a2f2d" />
          </pattern>
          <linearGradient id="scr" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#7cc4ff" stopOpacity=".55" />
            <stop offset="1" stopColor="#7cc4ff" stopOpacity="0" />
          </linearGradient>
        </defs>
        {L.screen && (
          <g aria-hidden>
            <rect x={L.screen.x} y={L.screen.y} width={L.screen.w} height={L.screen.h} rx="8" fill="#dfe9ff" />
            <polygon points={`${L.screen.x},${L.screen.y + L.screen.h} ${L.screen.x + L.screen.w},${L.screen.y + L.screen.h} ${L.screen.x + L.screen.w + 80},${L.screen.y + 150} ${L.screen.x - 80},${L.screen.y + 150}`} fill="url(#scr)" />
            <text x={L.screen.x + L.screen.w / 2} y={L.screen.y + L.screen.h / 2 + 9} textAnchor="middle" fontSize="26" fontWeight="800" fill="#0f1311" letterSpacing="6">
              {L.screen.label}
            </text>
          </g>
        )}
        {L.aisles?.map((a, i) => (
          <g key={i} aria-hidden>
            <rect x={a.x} y={a.y} width={a.w} height={a.h} fill="none" stroke="#2e3532" strokeDasharray="6 8" rx="6" />
            {a.label && (
              <text x={a.x + a.w / 2} y={a.y + a.h / 2} textAnchor="middle" fontSize="18" fill="#6c7772" transform={`rotate(-90 ${a.x + a.w / 2} ${a.y + a.h / 2})`}>
                {a.label}
              </text>
            )}
          </g>
        ))}
        {L.entrance && (
          <g aria-hidden>
            <rect x={L.entrance.x} y={L.entrance.y} width={L.entrance.w} height={L.entrance.h} rx="8" fill="#133a2b" stroke="#2f8a62" />
            <text x={L.entrance.x + L.entrance.w / 2} y={L.entrance.y + L.entrance.h / 2 + 7} textAnchor="middle" fontSize="20" fontWeight="800" fill="#c6f04a">
              ↓ {L.entrance.label}
            </text>
          </g>
        )}
        {L.bar && (
          <g aria-hidden>
            <rect x={L.bar.x} y={L.bar.y} width={L.bar.w} height={L.bar.h} rx="8" fill="#232826" stroke="#2e3532" />
            <text x={L.bar.x + L.bar.w / 2} y={L.bar.y + L.bar.h / 2 + 7} textAnchor="middle" fontSize="18" fill="#9aa6a0">
              {L.bar.label}
            </text>
          </g>
        )}
        {[...rowsY.entries()].map(([row, r]) => (
          <g key={row} aria-hidden>
            <text x={r.minX - S / 2 - 16} y={r.y + 8} textAnchor="end" fontSize="22" fontWeight="800" fill="#9aa6a0">
              {row}
            </text>
            <text x={r.maxX + S / 2 + 16} y={r.y + 8} textAnchor="start" fontSize="22" fontWeight="800" fill="#9aa6a0">
              {row}
            </text>
          </g>
        ))}
        {hall.seats.map((s) => {
          const v = viewOf(s.id);
          return (
            <g key={s.id} className="seat-svg" {...seatProps(s)}>
              <rect x={s.x - S / 2} y={s.y - S / 2} width={S} height={S} rx="12" fill={fill[v]} stroke={stroke[v]} strokeWidth="3" />
              <text x={s.x} y={s.y + 9} textAnchor="middle" fontSize="26" fontWeight="800" fill={ink[v]} style={{ pointerEvents: "none" }}>
                {v === "taken" ? "✕" : s.number}
              </text>
              {v === "selected" && (
                <circle cx={s.x + S / 2 - 4} cy={s.y - S / 2 + 4} r="11" fill="#10170c" stroke="#c6f04a" strokeWidth="2" style={{ pointerEvents: "none" }} />
              )}
              {v === "selected" && (
                <text x={s.x + S / 2 - 4} y={s.y - S / 2 + 10} textAnchor="middle" fontSize="15" fontWeight="900" fill="#c6f04a" style={{ pointerEvents: "none" }}>
                  ✓
                </text>
              )}
            </g>
          );
        })}
        <text x={hall.width / 2} y={hall.height - 14} textAnchor="middle" fontSize="16" fill="#6c7772" aria-hidden>
          Ряды пронумерованы от экрана · места слева направо, если смотреть на экран
        </text>
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------- Фото

function PhotoView({ hall, viewOf, seatProps, zoom }: { hall: HallData; viewOf: (id: number) => View; seatProps: SeatProps; zoom: number }) {
  const photo = hall.photo!;
  const stageRef = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, [zoom]);
  // Размер метки зависит от ширины фото на экране; при плотной посадке номер скрывается
  const size = Math.max(14, Math.min(36, w * 0.036));
  const compact = size < 20;
  return (
    <div className="photo-stage" ref={stageRef} style={{ aspectRatio: `${photo.width} / ${photo.height}` }}>
      <img src={photo.url} alt="Трибуна со стороны экрана" draggable={false} />
      {photo.isMockup && <span className="badge badge-demo mock-flag">Макет вместо фото</span>}
      {hall.seats.map((s) => {
        const m = photo.markers[s.id];
        if (!m) return null;
        const v = viewOf(s.id);
        return (
          <span
            key={s.id}
            className={`marker st-${v}`}
            style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%`, minWidth: size, height: size, fontSize: Math.max(10, size * 0.42), borderRadius: size * 0.3 }}
            {...seatProps(s)}
          >
            {compact ? (v === "selected" ? "✓" : "") : v === "taken" ? "✕" : s.number}
          </span>
        );
      })}
      {compact && (
        <span className="badge" style={{ position: "absolute", right: 10, bottom: 10 }}>
          Приблизьте, чтобы увидеть номера
        </span>
      )}
    </div>
  );
}
