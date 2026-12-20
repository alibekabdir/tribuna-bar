"use client";
import { useState } from "react";
import type { Settings } from "@/lib/settings";
import { adminApi, uploadImage } from "./api";

export function SettingsForm({ initial, canBookingRules }: { initial: Settings; canBookingRules: boolean }) {
  const [s, setS] = useState(initial);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS({ ...s, [k]: v });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const { ordersEnabled: _o, ...rest } = s;
    const body: Partial<Settings> = { ...rest };
    if (!canBookingRules) {
      delete body.confirmationMode;
      delete body.holdMinutes;
      delete body.maxGroup;
    }
    if (!body.entrancePhoto) delete body.entrancePhoto;
    const r = await adminApi("/api/admin/settings", "PATCH", body);
    setMsg(r.ok ? { text: "Сохранено — изменения уже на сайте" } : { text: r.data.message ?? "Ошибка", bad: true });
  };
  const upload = async (f: File | undefined, cb: (url: string) => void) => {
    if (!f) return;
    const r = await uploadImage(f);
    if ("error" in r) setMsg({ text: r.error, bad: true });
    else cb(r.url);
  };
  const input = (label: string, k: keyof Settings, hint?: string) => (
    <div className="field">
      <label>{label}</label>
      <input value={String(s[k] ?? "")} onChange={(e) => set(k, e.target.value as never)} />
      {hint && <span className="hint">{hint}</span>}
    </div>
  );
  return (
    <form className="stack" onSubmit={save}>
      <div className="notice notice-warn small">Перед публикацией сверьте график, точку входа и контакты — в стратегии они указаны предварительно.</div>
      <div className="card form-grid cols-2">
        {input("Адрес", "address")}
        {input("Уточнение к адресу", "addressNote")}
        {input("График", "schedule")}
        {input("Телефон", "phone", "+7 7xx xxx xx xx")}
        {input("WhatsApp", "whatsapp", "Только цифры: 77011234567")}
        {input("Instagram", "instagram", "Логин без @")}
        {input("Ссылка 2ГИС", "twoGisUrl")}
        {input("Парковка", "parking")}
      </div>
      <div className="card stack">
        <strong>Путь от улицы до двери</strong>
        {s.routeSteps.map((st, i) => (
          <div key={i} className="row-flex" style={{ alignItems: "flex-start" }}>
            <span className="badge">{i + 1}</span>
            <textarea value={st.text} onChange={(e) => set("routeSteps", s.routeSteps.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} style={{ flex: 1, minHeight: 60, borderRadius: 10, background: "var(--graphite-2)", color: "var(--text)", border: "1px solid var(--line)", padding: 8 }} />
            <div className="stack" style={{ gap: 4 }}>
              {st.photo && <img src={st.photo} alt="" style={{ width: 80, borderRadius: 6 }} />}
              <input type="file" accept="image/*" style={{ width: 110 }} onChange={(e) => upload(e.target.files?.[0], (url) => set("routeSteps", s.routeSteps.map((x, j) => (j === i ? { ...x, photo: url } : x))))} />
              <button type="button" className="btn btn-danger btn-sm" onClick={() => set("routeSteps", s.routeSteps.filter((_, j) => j !== i))}>Удалить шаг</button>
            </div>
          </div>
        ))}
        <button type="button" className="btn btn-ghost btn-sm" style={{ justifySelf: "start" }} onClick={() => set("routeSteps", [...s.routeSteps, { text: "" }])}>+ Шаг</button>
        <div className="field">
          <label>Фото входа</label>
          {s.entrancePhoto && <img src={s.entrancePhoto} alt="" style={{ maxWidth: 240, borderRadius: 8 }} />}
          <input type="file" accept="image/*" onChange={(e) => upload(e.target.files?.[0], (url) => set("entrancePhoto", url))} />
        </div>
      </div>
      <div className="card stack">
        <strong>Фото зала на главной</strong>
        <div className="row-flex">
          {s.hallPhotos.map((p, i) => (
            <div key={i} className="stack" style={{ gap: 4 }}>
              <img src={p} alt="" style={{ width: 140, height: 100, objectFit: "cover", borderRadius: 8 }} />
              <button type="button" className="btn btn-danger btn-sm" onClick={() => set("hallPhotos", s.hallPhotos.filter((_, j) => j !== i))}>Убрать</button>
            </div>
          ))}
        </div>
        <input type="file" accept="image/*" onChange={(e) => upload(e.target.files?.[0], (url) => set("hallPhotos", [...s.hallPhotos, url]))} />
      </div>
      <div className="card form-grid cols-2">
        <div className="field">
          <label>Подтверждение брони</label>
          <select value={s.confirmationMode} disabled={!canBookingRules} onChange={(e) => set("confirmationMode", e.target.value as Settings["confirmationMode"])}>
            <option value="auto">Автоматически</option>
            <option value="manual">Вручную администратором («Заявка получена»)</option>
          </select>
        </div>
        <div className="field">
          <label>Срок ответа в ручном режиме (текст для гостя)</label>
          <input value={s.manualReplyNote} onChange={(e) => set("manualReplyNote", e.target.value)} />
        </div>
        <div className="field">
          <label>Удержание мест, минут</label>
          <input type="number" min={2} max={30} disabled={!canBookingRules} value={s.holdMinutes} onChange={(e) => set("holdMinutes", Number(e.target.value))} />
        </div>
        <div className="field">
          <label>Максимум мест в одной онлайн-брони</label>
          <input type="number" min={1} max={60} disabled={!canBookingRules} value={s.maxGroup} onChange={(e) => set("maxGroup", Number(e.target.value))} />
        </div>
        {!canBookingRules && <div className="muted small full">Правила брони меняет управляющий.</div>}
        <div className="field full">
          <label>Правила брони (опоздание, отмена, депозит)</label>
          <textarea value={s.rulesText} onChange={(e) => set("rulesText", e.target.value)} style={{ minHeight: 120 }} />
        </div>
        <div className="field full">
          <label>Обработка персональных данных</label>
          <textarea value={s.privacyText} onChange={(e) => set("privacyText", e.target.value)} style={{ minHeight: 120 }} />
        </div>
      </div>
      {msg && <div className={`notice ${msg.bad ? "notice-bad" : "notice-ok"} small`}>{msg.text}</div>}
      <button className="btn btn-primary" style={{ justifySelf: "start" }}>Сохранить</button>
    </form>
  );
}
