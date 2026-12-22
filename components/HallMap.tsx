"use client";
import type { HallSeat } from "@/lib/queries";

export type Zone = HallSeat["zone"];
export const ZONES: [Zone, string][] = [["trib", "Трибуна"], ["f1", "1 этаж"], ["f2", "2 этаж"]];

export function ZoneTabs({ zone, onZone }: { zone: Zone; onZone: (z: Zone) => void }) {
  return (
    <div className="chips" role="group" aria-label="Зона зала">
      {ZONES.map(([z, l]) => (
        <button key={z} type="button" className="chip" aria-pressed={z === zone} onClick={() => onZone(z)}>{l}</button>
      ))}
    </div>
  );
}

/**
 * Схема зала из ТЗ: на каждой вкладке виден весь зал — экран, вход слева от него и трибуна;
 * невыбранные зоны неактивны и подписаны (по нажатию открываются).
 */
export function HallMap({ seats, zone, onZone, stateOf, onSeat }: {
  seats: HallSeat[];
  zone: Zone;
  onZone: (z: Zone) => void;
  stateOf: (id: number) => "free" | "taken" | "sel";
  onSeat: (s: HallSeat) => void;
}) {
  const inRow = (r: number) => seats.filter((s) => s.row === r);
  const rows = (z: Zone, from: number, to: number) => [...new Set(seats.filter((s) => s.zone === z && s.row >= from && s.row <= to).map((s) => s.row))];
  const B = (s: HallSeat) => {
    const st = stateOf(s.id);
    return (
      <button key={s.id} type="button" className={`seat ${st}`} onClick={() => onSeat(s)} aria-pressed={st === "sel"} aria-label={`${s.label}, место ${s.number}${st === "taken" ? ", занято" : st === "sel" ? ", выбрано" : ""}`}>
        {st === "taken" ? "✕" : s.number}
      </button>
    );
  };
  const Ghost = ({ z, label }: { z: Zone; label: string }) => (
    <button type="button" className="zone" onClick={() => onZone(z)} aria-label={`Показать: ${label}`}>{label}</button>
  );
  const bar = inRow(21);
  const balcony = inRow(31);
  return (
    <div className="hall">
      <div className="hall-top">
        <span className="door">Вход</span>
        <div>
          <div className="screen" />
          <div className="screen-l">ЭКРАН</div>
        </div>
      </div>
      {zone === "trib" && (
        <div className="hall-b trib">
          <Ghost z="f1" label="1 этаж" />
          <div className="trib-r">
            {rows("trib", 1, 9).map((r) => (
              <div key={r} className="trow"><b aria-hidden>{r}</b>{inRow(r).map(B)}</div>
            ))}
          </div>
        </div>
      )}
      {zone === "f1" && (
        <>
          <div className="tables">{rows("f1", 11, 19).map((r) => <div key={r} className="tbl">{inRow(r).map(B)}</div>)}</div>
          <div className="hall-b f1">
            <div className="barw">
              <div className="col">{bar.map(B)}</div>
              <div className="wall" aria-hidden>{bar.map((s) => <i key={s.id} />)}</div>
            </div>
            <Ghost z="trib" label="Трибуна" />
          </div>
          <p className="muted small">Сверху столы перед экраном, слева барная стойка. Напротив каждого места у стойки свой экран.</p>
        </>
      )}
      {zone === "f2" && (
        <>
          <div className="hall-b f2">
            <div className="balc">
              <div className="railr">{balcony.filter((s) => s.number > 5).map(B)}</div>
              <div className="balc-b">
                <div className="barbox">Бар</div>
                <div className="col">{balcony.filter((s) => s.number <= 5).map(B)}</div>
              </div>
            </div>
            <Ghost z="trib" label="Трибуна" />
          </div>
          <p className="muted small">Балкон слева от трибуны. Все места у перил.</p>
        </>
      )}
    </div>
  );
}

/** Как с места видно экран. Пока схема; на её месте может быть фото или 3D. */
export function SeatView({ seat }: { seat: HallSeat }) {
  const own = seat.row === 21;
  const d = seat.distance ?? 6;
  const w = own ? 44 : Math.max(28, 82 - d * 6);
  // Размер в пикселях, а не в процентах: на широком экране зрители впереди не закрывают картинку
  const shift = own ? 0 : seat.zone === "trib" ? (3 - seat.number) * 5 : seat.zone === "f2" ? 8 : 0;
  const heads = seat.zone === "trib" ? Math.min(seat.row - 1, 3) : 0;
  return (
    <div className="view" role="img" aria-label="Примерный вид на экран с этого места">
      <div className="scr" style={{ width: w * 3.2, left: `calc(50% - ${w * 1.6}px + ${shift}%)` }} />
      <div className="heads">
        {Array.from({ length: heads }, (_, i) => <div key={i} style={{ opacity: 0.5 + i * 0.2 }}>{[1, 2, 3, 4, 5].map((k) => <i key={k} />)}</div>)}
      </div>
    </div>
  );
}
