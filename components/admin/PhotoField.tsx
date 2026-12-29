"use client";
import { useId, useState } from "react";
import { photoSize } from "@/lib/photo";
import { uploadImage } from "./api";

/** Фото в панели: загрузить, заменить, убрать. min — ширина, меньше которой фото на телефоне будет нечётким. */
export function PhotoField({ label, url, onChange, hint, min = 0 }: { label: string; url: string | null; onChange: (url: string | null) => void; hint?: string; min?: number }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fresh, setFresh] = useState(false);
  const size = photoSize(url);
  const pick = async (input: HTMLInputElement) => {
    const f = input.files?.[0];
    input.value = ""; // чтобы тот же файл можно было выбрать ещё раз
    if (!f) return;
    setBusy(true);
    setErr(null);
    const r = await uploadImage(f).catch(() => ({ error: "Нет связи. Попробуйте ещё раз" }));
    setBusy(false);
    if ("error" in r) return setErr(r.error);
    onChange(r.url);
    setFresh(true);
  };
  return (
    <div className="field photo">
      <span className="photo-l">{label}</span>
      {url && <img src={url} alt={`Сейчас: ${label}`} />}
      <div className="row-flex">
        <input id={id} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => void pick(e.currentTarget)} />
        <label htmlFor={id} className="btn btn-ghost btn-sm">{busy ? "Загружаем…" : url ? "Заменить фото" : "Добавить фото"}</label>
        {url && !busy && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { onChange(null); setFresh(true); }}>Убрать</button>}
      </div>
      {err && <div className="notice notice-bad small" role="alert">{err}</div>}
      {size && size.width < min && <div className="notice notice-warn small">Фото маленькое, {size.width}×{size.height}: на телефоне будет нечётким. Лучше от {min} точек в ширину.</div>}
      {fresh && !err && <div className="notice notice-ok small" role="status">Изменение появится на сайте, когда вы сохраните форму кнопкой внизу.</div>}
      {hint && <span className="hint">{hint}</span>}
    </div>
  );
}
