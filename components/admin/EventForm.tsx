"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SPORTS } from "@/lib/sports";
import { adminApi, isoToLocalInput, localInputToIso, uploadImage } from "./api";

export type EventFormValue = {
  id?: number;
  slug: string;
  tournament_id: number | null;
  sport: string;
  title: string;
  participant_a: string | null;
  participant_b: string | null;
  stage: string | null;
  starts_at: string;
  seating_start: string;
  seating_end: string;
  screen: string;
  sound: boolean;
  entry_rules: string | null;
  conditions: string | null;
  seat_price: number;
  seating_mode: "seats" | "free";
  booking_open: boolean;
  status: "draft" | "published" | "postponed" | "cancelled";
  status_note: string | null;
  poster_url: string | null;
  sort_order: number;
  description: string | null;
  time_known: boolean;
  game_enabled: boolean;
};


const TR: Record<string, string> = { а:"a",б:"b",в:"v",г:"g",д:"d",е:"e",ё:"e",ж:"zh",з:"z",и:"i",й:"y",к:"k",л:"l",м:"m",н:"n",о:"o",п:"p",р:"r",с:"s",т:"t",у:"u",ф:"f",х:"h",ц:"c",ч:"ch",ш:"sh",щ:"sch",ъ:"",ы:"y",ь:"",э:"e",ю:"yu",я:"ya",ә:"a",ғ:"g",қ:"k",ң:"n",ө:"o",ұ:"u",ү:"u",һ:"h",і:"i" };
function slugify(title: string, startsLocal: string) {
  const base = title
    .toLowerCase()
    .split("")
    .map((ch) => TR[ch] ?? ch)
    .join("")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${base || "match"}-${startsLocal.slice(5, 10).replace("-", "")}`;
}

export function EventForm({ initial, tournaments, canPublish = true }: { initial: EventFormValue | null; tournaments: { id: number; name: string }[]; canPublish?: boolean }) {
  const router = useRouter();
  const isNew = !initial?.id;
  const [v, setV] = useState(() => {
    const now = new Date(Date.now() + 86400e3);
    const kick = initial ? isoToLocalInput(initial.starts_at) : isoToLocalInput(new Date(Math.ceil(now.getTime() / 3600e3) * 3600e3));
    return {
      ...(initial ?? {
        slug: "",
        tournament_id: null,
        sport: "football",
        title: "",
        participant_a: "",
        participant_b: "",
        stage: "",
        screen: "Главный экран",
        sound: true,
        entry_rules: "",
        conditions: "Бронь бесплатная.",
        seat_price: 0,
        seating_mode: "seats" as const,
        booking_open: true,
        status: "draft" as const,
        status_note: "",
        poster_url: null,
        sort_order: 0,
        description: "",
        time_known: true,
        game_enabled: false,
      }),
      kick,
      before: initial ? Math.round((new Date(initial.starts_at).getTime() - new Date(initial.seating_start).getTime()) / 60e3) : 45,
      endLocal: initial ? isoToLocalInput(initial.seating_end) : isoToLocalInput(new Date(new Date(localInputToIso(kick)).getTime() + 150 * 60e3)),
      priceTenge: initial ? initial.seat_price / 100 : 0,
      slugTouched: !!initial,
    };
  });
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [conflicts, setConflicts] = useState<{ label: string; number: number; other_event: string; name: string | null; phone: string | null; booking_code: string | null }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [postpone, setPostpone] = useState(false);
  const [cancelNote, setCancelNote] = useState<string | null>(null);

  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) =>
    setV((p) => {
      const next = { ...p, [k]: val };
      if ((k === "title" || k === "kick") && !p.slugTouched) next.slug = slugify(next.title, next.kick);
      if (k === "participant_a" || k === "participant_b") {
        if (!p.title || p.title === `${p.participant_a} — ${p.participant_b}`) next.title = `${next.participant_a ?? ""} — ${next.participant_b ?? ""}`;
        if (!p.slugTouched) next.slug = slugify(next.title, next.kick);
      }
      if (k === "kick" && isNew) {
        next.endLocal = isoToLocalInput(new Date(new Date(localInputToIso(String(val))).getTime() + 150 * 60e3));
      }
      return next;
    });

  const payload = () => {
    const kickIso = localInputToIso(v.kick);
    return {
      slug: v.slug,
      tournament_id: v.tournament_id,
      sport: v.sport,
      title: v.title.trim(),
      participant_a: v.participant_a || null,
      participant_b: v.participant_b || null,
      stage: v.stage || null,
      starts_at: kickIso,
      seating_start: new Date(new Date(kickIso).getTime() - v.before * 60e3).toISOString(),
      seating_end: new Date(localInputToIso(v.endLocal)).toISOString(),
      screen: v.screen,
      sound: v.sound,
      entry_rules: v.entry_rules || null,
      conditions: v.conditions || null,
      seat_price: Math.round(Number(v.priceTenge) * 100),
      seating_mode: v.seating_mode,
      booking_open: v.booking_open,
      status: v.status === "cancelled" ? "published" : v.status,
      status_note: v.status_note || null,
      poster_url: v.poster_url,
      sort_order: Number(v.sort_order) || 0,
      description: v.description || null,
      time_known: v.time_known,
      game_enabled: v.game_enabled,
    };
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    setConflicts(null);
    const body = { ...payload(), ...(postpone ? { postpone: true } : {}) };
    if (isNew && body.status === "postponed") body.status = "published";
    const r = isNew
      ? await adminApi<{ id: number; message?: string }>("/api/admin/events", "POST", body)
      : await adminApi<{ message?: string; conflicts?: typeof conflicts }>(`/api/admin/events/${initial!.id}`, "PATCH", initial?.status === "cancelled" ? { ...body, status: undefined } : body);
    setBusy(false);
    if (r.status === 409 && "conflicts" in r.data && r.data.conflicts) {
      setConflicts(r.data.conflicts);
      setMsg({ text: "Новое время пересекается с бронями другого события — изменения не сохранены.", bad: true });
      return;
    }
    if (!r.ok) return setMsg({ text: r.data.message ?? "Ошибка", bad: true });
    setMsg({ text: postpone ? "Матч перенесён. Гости видят новое время по прежней ссылке." : "Сохранено" });
    setPostpone(false);
    if (isNew) router.push(`/admin/events/${(r.data as { id: number }).id}/edit`);
    else router.refresh();
  };

  const cancelEvent = async () => {
    if (cancelNote === null) return setCancelNote("");
    const r = await adminApi(`/api/admin/events/${initial!.id}/cancel`, "POST", { note: cancelNote });
    if (r.ok) {
      setMsg({ text: "Трансляция отменена. Места освобождены, список гостей — на экране «Схема и гости»." });
      setCancelNote(null);
      router.refresh();
    } else setMsg({ text: r.data.message ?? "Ошибка", bad: true });
  };

  const field = (label: string, el: React.ReactNode, hint?: string, full = false) => (
    <div className={`field ${full ? "full" : ""}`}>
      <label>{label}</label>
      {el}
      {hint && <span className="hint">{hint}</span>}
    </div>
  );

  return (
    <form className="stack" onSubmit={save}>
      {initial?.status === "cancelled" && <div className="notice notice-bad">Трансляция отменена. {initial.status_note}</div>}
      <div className="card form-grid cols-2">
        {field("Участник 1", <input value={v.participant_a ?? ""} onChange={(e) => set("participant_a", e.target.value)} placeholder="Реал Мадрид" />)}
        {field("Участник 2", <input value={v.participant_b ?? ""} onChange={(e) => set("participant_b", e.target.value)} placeholder="Барселона" />)}
        {field("Название на афише", <input value={v.title} onChange={(e) => set("title", e.target.value)} required />, undefined, true)}
        {field(
          "Вид спорта",
          <select value={v.sport} onChange={(e) => set("sport", e.target.value)}>
            {Object.entries(SPORTS).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>,
        )}
        {field(
          "Турнир",
          <select value={v.tournament_id ?? ""} onChange={(e) => set("tournament_id", e.target.value ? Number(e.target.value) : null)}>
            <option value="">— без турнира —</option>
            {tournaments.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>,
          "Обложка турнира подставится, если у события нет своей",
        )}
        {field("Стадия / тур", <input value={v.stage ?? ""} onChange={(e) => set("stage", e.target.value)} placeholder="1/4 финала" />)}
        {field("Описание для гостей", <textarea value={v.description ?? ""} onChange={(e) => set("description", e.target.value)} placeholder="Пара предложений о событии" />, undefined, true)}
        {field("Экран", <input value={v.screen} onChange={(e) => set("screen", e.target.value)} />)}
      </div>

      <div className="card form-grid cols-2">
        {field("Начало матча (время Астаны)", <input type="datetime-local" value={v.kick} onChange={(e) => set("kick", e.target.value)} required />, "Для ночной игры укажите дату после полуночи")}
        {field("Посадка начинается за, минут", <input type="number" min={0} max={240} value={v.before} onChange={(e) => set("before", Number(e.target.value))} />)}
        {field(
          "Окончание посадки (время Астаны)",
          <input type="datetime-local" value={v.endLocal} onChange={(e) => set("endLocal", e.target.value)} required />,
          "До этого времени место занято за гостем. Учитывайте овертайм.",
        )}
        {field(
          "Время начала",
          <select value={v.time_known ? "1" : "0"} onChange={(e) => set("time_known", e.target.value === "1")}>
            <option value="1">Известно, показываем</option>
            <option value="0">Ещё не известно: только дата и день недели</option>
          </select>,
        )}
        {field(
          "Игра «Угадай счёт»",
          <select value={v.game_enabled ? "1" : "0"} onChange={(e) => set("game_enabled", e.target.value === "1")}>
            <option value="0">Выключена</option>
            <option value="1">Включена (нужны два участника)</option>
          </select>,
        )}
        {field(
          "Звук",
          <select value={v.sound ? "1" : "0"} onChange={(e) => set("sound", e.target.value === "1")}>
            <option value="1">Со звуком</option>
            <option value="0">Без звука</option>
          </select>,
        )}
      </div>

      <div className="card form-grid cols-2">
        {field(
          "Посадка",
          <select value={v.seating_mode} onChange={(e) => set("seating_mode", e.target.value as "seats" | "free")}>
            <option value="seats">Бронь конкретных мест</option>
            <option value="free">Вход без брони</option>
          </select>,
        )}
        {field(
          "Онлайн-бронь",
          <select value={v.booking_open ? "1" : "0"} onChange={(e) => set("booking_open", e.target.value === "1")}>
            <option value="1">Открыта</option>
            <option value="0">Закрыта</option>
          </select>,
        )}
        {field("Депозит на 1 персону, ₸ (0 — без депозита)", <input type="number" min={0} step={100} value={v.priceTenge} onChange={(e) => set("priceTenge", Number(e.target.value))} />)}
        {field("Порядок на афише", <input type="number" value={v.sort_order} onChange={(e) => set("sort_order", Number(e.target.value))} />, "Меньше — левее. При равенстве — по времени")}
        {field("Условия брони (для команды)", <textarea value={v.conditions ?? ""} onChange={(e) => set("conditions", e.target.value)} />, undefined, true)}
        {field("Правила входа", <textarea value={v.entry_rules ?? ""} onChange={(e) => set("entry_rules", e.target.value)} />, undefined, true)}
      </div>

      <div className="card form-grid cols-2">
        {field(
          "Афиша (обложка)",
          <div className="stack" style={{ gap: 6 }}>
            {v.poster_url && <img src={v.poster_url} alt="" style={{ maxHeight: 140, borderRadius: 10, objectFit: "cover" }} />}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const r = await uploadImage(f);
                if ("error" in r) setMsg({ text: r.error, bad: true });
                else set("poster_url", r.url);
              }}
            />
            {v.poster_url && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => set("poster_url", null)}>
                Убрать обложку
              </button>
            )}
          </div>,
          "Без обложки карточка оформляется в фирменном стиле автоматически",
        )}
        {field(
          "Адрес страницы",
          <input value={v.slug} onChange={(e) => setV((p) => ({ ...p, slug: e.target.value, slugTouched: true }))} pattern="[a-z0-9-]{3,80}" required />,
          `Ссылка для сторис: /events/${v.slug}`,
        )}
        {field(
          "Статус",
          <select value={v.status === "cancelled" ? "published" : v.status} onChange={(e) => set("status", e.target.value as EventFormValue["status"])} disabled={!canPublish}>
            <option value="draft">Черновик — не виден гостям</option>
            <option value="published">Опубликовано</option>
            {!isNew && <option value="postponed">Перенесено</option>}
          </select>,
        )}
        {field("Пояснение для гостей (перенос/отмена)", <input value={v.status_note ?? ""} onChange={(e) => set("status_note", e.target.value)} />)}
      </div>

      {!isNew && (
        <label className="check">
          <input type="checkbox" checked={postpone} onChange={(e) => setPostpone(e.target.checked)} />
          <span>Это перенос матча: пометить «Перенесено» и показать гостям новое время по прежней ссылке. Гости не пересаживаются автоматически.</span>
        </label>
      )}

      {msg && <div className={`notice ${msg.bad ? "notice-bad" : "notice-ok"} small`}>{msg.text}</div>}
      {conflicts && (
        <div className="notice notice-bad small">
          Затронутые брони:
          <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
            {conflicts.map((c, i) => (
              <li key={i}>
                {c.label}, место {c.number} — «{c.other_event}» {c.name ? `— ${c.name}, ${c.phone} (${c.booking_code})` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="actions">
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Сохраняем…" : isNew ? "Создать" : "Сохранить"}
        </button>
        {!isNew && (
          <a className="btn btn-ghost" href={`/events/${v.slug}?preview=1`} target="_blank">
            Предпросмотр
          </a>
        )}
        {!isNew && initial?.status !== "cancelled" && (
          <button type="button" className="btn btn-danger" onClick={cancelEvent}>
            {cancelNote === null ? "Отменить трансляцию" : "Подтвердить отмену"}
          </button>
        )}
      </div>
      {cancelNote !== null && (
        <div className="field">
          <label>Причина отмены (увидят гости)</label>
          <input value={cancelNote} onChange={(e) => setCancelNote(e.target.value)} placeholder="Матч перенесён организатором" />
          <span className="hint">Места освободятся, брони останутся в списке для обзвона.</span>
        </div>
      )}
      {!isNew && <UtmBuilder slug={v.slug} />}
    </form>
  );
}

function UtmBuilder({ slug }: { slug: string }) {
  const [src, setSrc] = useState("instagram");
  const [campaign, setCampaign] = useState(slug);
  const [origin, setOrigin] = useState(""); // адрес сайта известен только в браузере
  useEffect(() => setOrigin(window.location.origin), []);
  const url = origin ? `${origin}/events/${slug}?utm_source=${encodeURIComponent(src)}&utm_medium=social&utm_campaign=${encodeURIComponent(campaign)}` : "";
  return (
    <div className="card stack">
      <strong>Ссылка для сторис и рекламы</strong>
      <div className="row-flex">
        <select value={src} onChange={(e) => setSrc(e.target.value)} style={{ minHeight: 40, borderRadius: 10, background: "var(--graphite-2)", color: "var(--text)", border: "1px solid var(--line)", padding: "0 8px" }}>
          <option value="instagram">Instagram</option>
          <option value="whatsapp">WhatsApp</option>
          <option value="partner">Партнёр</option>
          <option value="print">Печать</option>
          <option value="2gis">2ГИС</option>
        </select>
        <input value={campaign} onChange={(e) => setCampaign(e.target.value)} style={{ flex: 1, minHeight: 40, borderRadius: 10, background: "var(--graphite-2)", color: "var(--text)", border: "1px solid var(--line)", padding: "0 10px" }} aria-label="Кампания" />
      </div>
      <code className="small" style={{ wordBreak: "break-all" }}>{url}</code>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigator.clipboard.writeText(url)} style={{ justifySelf: "start" }}>
        Скопировать
      </button>
    </div>
  );
}
