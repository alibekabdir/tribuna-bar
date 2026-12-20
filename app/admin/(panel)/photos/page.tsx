import { redirect } from "next/navigation";
import { q } from "@/lib/db";
import { currentStaff, hasRole } from "@/lib/auth";
import { PhotoMarkers } from "@/components/admin/PhotoMarkers";

export default async function PhotosPage() {
  if (!hasRole((await currentStaff())!, "marketer")) redirect("/admin");
  const photos = await q<{ id: number; url: string; width: number; height: number; is_mockup: boolean; published: boolean }>(
    `SELECT id, url, width, height, is_mockup, published FROM hall_photos ORDER BY published DESC, created_at DESC`,
  );
  const seats = await q<{ id: number; row: number; number: number }>(
    `SELECT s.id, r.number AS row, s.number FROM seats s JOIN hall_rows r ON r.id = s.row_id WHERE s.active ORDER BY r.number, s.number`,
  );
  const markers = await q<{ photo_id: number; seat_id: number; x: number; y: number }>(`SELECT photo_id, seat_id, x::float AS x, y::float AS y FROM seat_markers`);
  const byPhoto: Record<number, Record<number, { x: number; y: number }>> = {};
  for (const m of markers) (byPhoto[m.photo_id] ??= {})[m.seat_id] = { x: m.x, y: m.y };
  return (
    <>
      <h1>Фото трибуны и метки мест</h1>
      <p className="muted small">У места один ID на схеме и на фото. Выберите место справа и нажмите на кресло на снимке. При замене снимка метки копируются — проверьте их перед публикацией.</p>
      <PhotoMarkers photos={photos} seats={seats} markersByPhoto={byPhoto} />
    </>
  );
}
