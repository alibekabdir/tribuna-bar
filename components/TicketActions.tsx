"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export function TicketActions({ token, canCancel, eventSlug, isNew }: { token: string; canCancel: boolean; eventSlug: string; isNew: boolean }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const cancel = async () => {
    setBusy(true);
    setErr(null);
    const r = await fetch(`/api/bookings/${token}/cancel`, { method: "POST" }).catch(() => null);
    setBusy(false);
    if (r?.ok) {
      setConfirming(false);
      router.refresh();
    } else setErr((await r?.json().catch(() => null))?.message ?? "Не удалось отменить. Попробуйте ещё раз или позвоните в бар.");
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin + `/booking/${token}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {}
  };
  return (
    <div className="ticket-actions">
      {isNew && (
        <div className="notice notice-ok small">
          Сохраните эту страницу — по личной ссылке можно посмотреть и отменить бронь. Регистрация не нужна.
        </div>
      )}
      <div className="row-flex" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <button className="btn btn-primary" onClick={() => window.print()}>
          Сохранить билет
        </button>
        <a className="btn btn-ghost" href={`/api/bookings/${token}/ics`}>
          В календарь
        </a>
        <button className="btn btn-ghost" onClick={copy}>
          {copied ? "Скопировано" : "Копировать ссылку"}
        </button>
        <Link className="btn btn-ghost" href="/route">
          Как добраться
        </Link>
      </div>
      <Link className="btn btn-ghost" href={`/menu?event=${eventSlug}`}>
        Меню бара
      </Link>
      {canCancel &&
        (confirming ? (
          <div className="card stack" role="alertdialog" aria-labelledby="cancel-q">
            <strong id="cancel-q">Отменить бронь? Места сразу вернутся в продажу.</strong>
            {err && <div className="notice notice-bad small">{err}</div>}
            <div className="row-flex">
              <button className="btn btn-danger" onClick={cancel} disabled={busy}>
                {busy ? "Отменяем…" : "Да, отменить"}
              </button>
              <button className="btn btn-ghost" onClick={() => setConfirming(false)}>
                Оставить бронь
              </button>
            </div>
          </div>
        ) : (
          <button className="btn btn-danger" onClick={() => setConfirming(true)}>
            Отменить бронь
          </button>
        ))}
    </div>
  );
}
