"use client";
import { useEffect, useRef } from "react";

/** Нижняя шторка: закрывается по фону, кнопке и Esc, фокус переходит внутрь и возвращается обратно. */
export function Sheet({ title, onClose, children }: { title: React.ReactNode; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    document.addEventListener("keydown", key);
    document.documentElement.classList.add("locked"); // страница под шторкой не прокручивается
    return () => {
      document.removeEventListener("keydown", key);
      document.documentElement.classList.remove("locked");
      before?.focus?.({ preventScroll: true });
    };
  }, []);
  return (
    <>
      <div className="shade" onClick={onClose} aria-hidden />
      <div className="sheet" role="dialog" aria-modal="true" tabIndex={-1} ref={ref} style={{ outline: 0 }}>
        <div className="row between" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}>
          <h2 style={{ paddingTop: 10 }}>{title}</h2>
          <button type="button" className="link" onClick={onClose}>Закрыть</button>
        </div>
        {children}
      </div>
    </>
  );
}
