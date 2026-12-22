"use client";
export function Qty({ n, name, onAdd, disabled }: { n: number; name: string; onAdd: (d: number) => void; disabled?: boolean }) {
  return (
    <div className="qty">
      {n > 0 && (
        <>
          <button type="button" aria-label={`Убрать: ${name}`} onClick={() => onAdd(-1)}>−</button>
          <b>{n}</b>
        </>
      )}
      <button type="button" className="add" aria-label={`Добавить: ${name}`} onClick={() => onAdd(1)} disabled={disabled}>+</button>
    </div>
  );
}
