import { adminRoute } from "@/lib/http";
import { getBoard } from "@/lib/admin";
import { notFound } from "@/lib/errors";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return adminRoute(["hall_admin", "staff", "marketer"], async () => {
    const { id } = await ctx.params;
    const board = await getBoard(Number(id));
    if (!board) throw notFound();
    return board;
  });
}
