"use client";
import { useState } from "react";

export function CopyLink({ path, label = "Ссылка" }: { path: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className="btn btn-ghost btn-sm"
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(window.location.origin + path).catch(() => {});
        setDone(true);
        setTimeout(() => setDone(false), 2000);
      }}
    >
      {done ? "Скопировано" : label}
    </button>
  );
}
