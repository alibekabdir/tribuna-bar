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
    const body: Partial<Settings> = { ...s };
    delete (body as Record<string, unknown>).demoSeedVersion;
    if (!canBookingRules) {
      delete body.confirmationMode;
      delete body.holdMinutes;
      delete body.maxGroup;
      delete body.servicePercent;
      delete body.ordersEnabled;
    }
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
      <div className="notice notice-warn small">Перед запуском впишите телефон и WhatsApp администратора: пока их нет, кнопка WhatsApp на сайте предлагает гостю самому выбрать чат.</div>
      <div className="card form-grid cols-2">
        {input("Адрес", "address")}
        {input("Уточнение к адресу", "addressNote")}
        {input("График", "schedule")}
        {input("Телефон", "phone", "+7 7xx xxx xx xx")}
        {input("WhatsApp", "whatsapp", "Только цифры: 77011234567")}
        {input("Instagram", "instagram", "Логин без @")}
        {input("Дополнение к графику", "scheduleNote")}
        {input("Ссылка 2ГИС", "twoGisUrl")}
        {input("Ссылка Яндекс Карты", "yandexUrl")}
        {input("Ссылка Google Карты", "googleUrl")}
        {input("Парковка", "parking")}
        {input("Ссылка на схему парковки", "parkingPhoto", "Добавляется в сообщение WhatsApp после брони")}
      </div>
      <div className="card form-grid cols-2">
        <Photo label="Карта или фото на странице «Адрес»" url={s.mapPhoto} onFile={(f) => upload(f, (url) => set("mapPhoto", url))} onClear={() => set("mapPhoto", "")} />
        {([["trib", "Фото трибуны (и главной)"], ["f1", "Фото 1 этажа"], ["f2", "Фото 2 этажа"]] as const).map(([z, l]) => (
          <Photo key={z} label={l} url={s.zonePhotos[z]} onFile={(f) => upload(f, (url) => set("zonePhotos", { ...s.zonePhotos, [z]: url }))} onClear={() => set("zonePhotos", { ...s.zonePhotos, [z]: "" })} />
        ))}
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
        <div className="field">
          <label>Обслуживание, %</label>
          <input type="number" min={0} max={30} disabled={!canBookingRules} value={s.servicePercent} onChange={(e) => set("servicePercent", Number(e.target.value))} />
        </div>
        <div className="field">
          <label>Заказы с мест через сайт</label>
          <select value={s.ordersEnabled ? "1" : "0"} disabled={!canBookingRules} onChange={(e) => set("ordersEnabled", e.target.value === "1")}>
            <option value="1">Принимаем</option>
            <option value="0">Выключены: меню только для просмотра</option>
          </select>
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

function Photo({ label, url, onFile, onClear }: { label: string; url: string; onFile: (f: File | undefined) => void; onClear: () => void }) {
  return (
    <div className="field">
      <label>{label}</label>
      {url && <img src={url} alt="" style={{ height: 110, borderRadius: 8, objectFit: "cover" }} />}
      <input type="file" accept="image/*" onChange={(e) => onFile(e.target.files?.[0])} />
      {url && <button type="button" className="btn btn-ghost btn-sm" style={{ justifySelf: "start" }} onClick={onClear}>Убрать</button>}
    </div>
  );
}
