import { adminRoute } from "@/lib/http";
import { searchBookings } from "@/lib/admin";

export async function GET(req: Request) {
  return adminRoute(["hall_admin", "staff"], async () => {
    const term = new URL(req.url).searchParams.get("q") ?? "";
    return { results: await searchBookings(term) };
  });
}
