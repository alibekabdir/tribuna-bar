"use client";

export function RailControls({ target }: { target: string }) {
  const scroll = (dir: number) => {
    const el = document.getElementById(target);
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: "smooth" });
  };
  return (
    <div className="rail-controls">
      <button className="btn btn-ghost btn-sm" onClick={() => scroll(-1)} aria-label="Предыдущие афиши">
        ←
      </button>
      <button className="btn btn-ghost btn-sm" onClick={() => scroll(1)} aria-label="Следующие афиши">
        →
      </button>
    </div>
  );
}
