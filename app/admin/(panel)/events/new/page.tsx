import { redirect } from "next/navigation";
import { q } from "@/lib/db";
import { currentStaff, hasRole } from "@/lib/auth";
import { EventForm } from "@/components/admin/EventForm";

export default async function NewEventPage() {
  const u = (await currentStaff())!;
  if (!hasRole(u, "marketer")) redirect("/admin");
  const tournaments = await q<{ id: number; name: string }>(`SELECT id, name FROM tournaments ORDER BY sort_order, name`);
  return (
    <>
      <h1>Новое событие</h1>
      <EventForm initial={null} tournaments={tournaments} />
    </>
  );
}
