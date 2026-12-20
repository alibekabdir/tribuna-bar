"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { adminApi, uploadImage } from "./api";

type Seat = { id: number; row: number; number: number };
type Photo = { id: number; url: string; width: number; height: number; is_mockup: boolean; published: boolean };

/** Редактор меток: выберите место в списке и нажмите на кресло на фото. */
export function PhotoMarkers({ photos, seats, markersByPhoto }: { photos: Photo[]; seats: Seat[]; markersByPhoto: Record<number, Record<number, { x: number; y: number }>> }) {
  const router = useRouter();
  const [photoId, setPhotoId] = useState<number | null>(photos[0]?.id ?? null);
  const photo = photos.find((p) => p.id === photoId) ?? null;
  const [markers, setMarkers] = useState<Record<number, { x: number; y: number }>>(photoId ? markersByPhoto[photoId] ?? {} : {});
  const [cur, setCur] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [dirty, setDirty] = useState(false);
  const missing = useMemo(() => seats.filter((s) => !markers[s.id]), [seats, markers]);

  const choose = (id: number) => {
    setPhotoId(id);
    setMarkers(markersByPhoto[id] ?? {});
    setDirty(false);
    setCur(null);
  };
  const place = (e: React.MouseEvent<HTMLImageElement>) => {
    if (!cur) return setMsg({ text: "Сначала выберите место в списке справа", bad: true });
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    setMarkers({ ...markers, [cur]: { x: Number(x.toFixed(5)), y: Number(y.toFixed(5)) } });
    setDirty(true);
    // Следующее неотмеченное место
    const idx = seats.findIndex((s) => s.id === cur);
    const next = seats.slice(idx + 1).find((s) => !markers[s.id] && s.id !== cur);
    setCur(next?.id ?? null);
  };
  const save = async (publish?: boolean) => {
    if (!photo) return;
    const r = await adminApi(`/api/admin/photos/${photo.id}`, "PATCH", {
      markers: Object.entries(markers).map(([seatId, m]) => ({ seatId: Number(seatId), ...m })),
      ...(publish !== undefined ? { publish } : {}),
    });
    setMsg(r.ok ? { text: publish ? "Опубликовано: гости видят режим «Фото»" : "Разметка сохранена" } : { text: r.data.message ?? "Ошибка", bad: true });
    if (r.ok) {
      setDirty(false);
      router.refresh();
    }
  };

  return (
    <div className="stack">
      <div className="card row-flex">
        <span>Новый снимок трибуны со стороны экрана:</span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const up = await uploadImage(f);
            if ("error" in up) return setMsg({ text: up.error, bad: true });
            if (!up.width || !up.height) return setMsg({ text: "Не удалось определить размеры снимка", bad: true });
            const r = await adminApi<{ id: number }>("/api/admin/photos", "POST", { url: up.url, width: up.width, height: up.height });
            if (r.ok) {
              setMsg({ text: "Снимок добавлен. Метки скопированы с прошлого снимка — проверьте каждую и опубликуйте." });
              router.refresh();
            } else setMsg({ text: r.data.message ?? "Ошибка", bad: true });
          }}
        />
      </div>
      <div className="row-flex">
        {photos.map((p) => (
          <button key={p.id} className={`chip ${p.id === photoId ? "active" : ""}`} onClick={() => choose(p.id)}>
            Снимок #{p.id} {p.published ? "· опубликован" : "· черновик"} {p.is_mockup ? "(макет)" : ""}
          </button>
        ))}
      </div>
      {msg && <div className={`notice ${msg.bad ? "notice-bad" : "notice-ok"} small`}>{msg.text}</div>}
      {photo && (
        <div className="grid-board">
          <div className="stack">
            <div className="marker-editor" style={{ aspectRatio: `${photo.width} / ${photo.height}` }}>
              <img src={photo.url} alt="Снимок трибуны" onClick={place} draggable={false} />
              {seats.map((s) => {
                const m = markers[s.id];
                if (!m) return null;
                return (
                  <span
                    key={s.id}
                    className={`marker ${cur === s.id ? "current" : ""}`}
                    style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%`, fontSize: 11, minWidth: 26, height: 26 }}
                    onClick={() => setCur(s.id)}
                    title={`Ряд ${s.row}, место ${s.number}`}
                  >
                    {s.row}·{s.number}
                  </span>
                );
              })}
            </div>
            <div className="actions">
              <button className="btn btn-primary btn-sm" onClick={() => save()} disabled={!dirty}>Сохранить разметку</button>
              <button className="btn btn-ghost btn-sm" onClick={() => save(true)} disabled={missing.length > 0}>
                Опубликовать для гостей
              </button>
              {photo.published && <button className="btn btn-danger btn-sm" onClick={() => save(false)}>Снять с публикации</button>}
            </div>
            <div className="muted small">
              {missing.length ? `Не отмечено мест: ${missing.length}. Пока разметка неполная, гости видят только схему.` : "Все места отмечены."} Проверьте каждую метку на ширине телефона через «Открыть на сайте».
            </div>
          </div>
          <div className="card stack" style={{ maxHeight: "70vh", overflow: "auto" }}>
            <strong>Места</strong>
            {[...new Set(seats.map((s) => s.row))].map((row) => (
              <div key={row}>
                <div className="muted small">Ряд {row}</div>
                <div className="seat-chips">
                  {seats.filter((s) => s.row === row).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`seat-chip ${cur === s.id ? "st-selected" : markers[s.id] ? "" : "st-unavailable"}`}
                      onClick={() => setCur(s.id)}
                      title={markers[s.id] ? "Отмечено — нажмите и кликните по фото, чтобы переставить" : "Не отмечено"}
                    >
                      {s.number}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {cur && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { const m = { ...markers }; delete m[cur]; setMarkers(m); setDirty(true); }}>
                Убрать метку выбранного места
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
