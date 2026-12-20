"use client";
import { useRouter, useSearchParams } from "next/navigation";

export function DateChip({ value, min }: { value: string | null; min: string }) {
  const router = useRouter();
  const params = useSearchParams();
  return (
    <label className={`chip ${value ? "active" : ""}`}>
      <span className="visually-hidden">Выбрать дату</span>
      {!value && <span aria-hidden style={{ marginRight: 6 }}>Выбрать дату</span>}
      <input
        type="date"
        min={min}
        value={value ?? ""}
        onChange={(ev) => {
          const p = new URLSearchParams(params.toString());
          if (ev.target.value) p.set("day", ev.target.value);
          else p.delete("day");
          router.push(`/?${p.toString()}#schedule`, { scroll: false });
        }}
        style={value ? undefined : { width: 28, opacity: 0.8 }}
        aria-label="Выбрать дату"
      />
    </label>
  );
}
