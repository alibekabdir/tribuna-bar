"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { StoredHold } from "./SeatPicker";

/** Плашка на страницах вне схемы: удержание мест продолжается, можно вернуться к брони. */
export function HoldBanner() {
  const [hold, setHold] = useState<StoredHold | null>(null);
  const [left, setLeft] = useState(0);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("tb_hold");
      if (raw) setHold(JSON.parse(raw));
    } catch {}
  }, []);
  useEffect(() => {
    if (!hold) return;
    const tick = () => {
      const l = Math.max(0, Math.round((hold.expiresAt - Date.now()) / 1000));
      setLeft(l);
      if (l <= 0) {
        try {
          sessionStorage.removeItem("tb_hold");
        } catch {}
        setHold(null);
      }
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [hold]);
  if (!hold || left <= 0) return null;
  return (
    <div className="hold-banner">
      <div className="container">
        <span className="small">
          Места на «{hold.title}» удержаны ещё{" "}
          <strong className="num">
            {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
          </strong>
        </span>
        <Link href={`/events/${hold.slug}`} className="btn btn-primary btn-sm">
          Вернуться к брони
        </Link>
      </div>
    </div>
  );
}
