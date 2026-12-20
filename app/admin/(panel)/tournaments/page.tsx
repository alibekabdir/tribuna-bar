import { redirect } from "next/navigation";
import { q } from "@/lib/db";
import { currentStaff, hasRole } from "@/lib/auth";
import { TournamentsEditor } from "@/components/admin/TournamentsEditor";

export default async function TournamentsPage() {
  if (!hasRole((await currentStaff())!, "marketer")) redirect("/admin");
  const items = await q<{ id: number; slug: string; name: string; sport: string; poster_url: string | null; sort_order: number }>(
    `SELECT id, slug, name, sport, poster_url, sort_order FROM tournaments ORDER BY sort_order, name`,
  );
  return (
    <>
      <h1>Турниры</h1>
      <TournamentsEditor items={items} />
    </>
  );
}
