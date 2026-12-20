import { redirect } from "next/navigation";
import { q } from "@/lib/db";
import { currentStaff, hasRole } from "@/lib/auth";
import { StaffEditor } from "@/components/admin/StaffEditor";

export default async function StaffPage() {
  if (!hasRole((await currentStaff())!, "manager")) redirect("/admin");
  const list = await q<{ id: number; login: string; name: string; roles: string[]; active: boolean }>(`SELECT id, login, name, roles, active FROM staff ORDER BY active DESC, name`);
  return (
    <>
      <h1>Сотрудники и роли</h1>
      <StaffEditor list={list} />
    </>
  );
}
