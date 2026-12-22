"use client";
import { useRouter } from "next/navigation";
import { adminApi } from "./api";

export function MessageActions({ id, link }: { id: number; link: string }) {
  const router = useRouter();
  const mark = async (status: string) => {
    await adminApi("/api/admin/messages", "PATCH", { id, status });
    router.refresh();
  };
  return (
    <div className="actions">
      <a className="btn btn-primary btn-sm" href={link} target="_blank" rel="noopener">Открыть в WhatsApp</a>
      <button className="btn btn-ghost btn-sm" onClick={() => mark("sent")}>Отправлено</button>
      <button className="btn btn-ghost btn-sm" onClick={() => mark("skipped")}>Пропустить</button>
    </div>
  );
}
