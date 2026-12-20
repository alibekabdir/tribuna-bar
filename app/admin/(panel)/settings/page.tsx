import { redirect } from "next/navigation";
import { getSettings } from "@/lib/settings";
import { currentStaff, hasRole } from "@/lib/auth";
import { SettingsForm } from "@/components/admin/SettingsForm";

export default async function SettingsPage() {
  const u = (await currentStaff())!;
  if (!hasRole(u, "marketer")) redirect("/admin");
  return (
    <>
      <h1>Контакты, маршрут и правила</h1>
      <SettingsForm initial={await getSettings()} canBookingRules={u.roles.includes("manager")} />
    </>
  );
}
