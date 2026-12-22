import { redirect } from "next/navigation";
import { currentStaff, hasRole, ROLES } from "@/lib/auth";
import { AdminNav, LogoutButton } from "@/components/admin/AdminNav";

export const dynamic = "force-dynamic";
export const metadata = { title: { default: "Панель", template: "%s · Панель Tribuna Bar" }, robots: { index: false } };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const u = await currentStaff();
  if (!u) redirect("/admin/login");
  const items = [
    { href: "/admin", label: "Матчи", show: true },
    { href: "/admin/orders", label: "Заказы", show: hasRole(u, "hall_admin", "staff") },
    { href: "/admin/messages", label: "WhatsApp", show: hasRole(u, "hall_admin") },
    { href: "/admin/events/new", label: "+ Событие", show: hasRole(u, "marketer") },
    { href: "/admin/menu", label: "Меню", show: hasRole(u, "menu_editor") },
    { href: "/admin/tournaments", label: "Турниры", show: hasRole(u, "marketer") },
    { href: "/admin/settings", label: "Контакты и правила", show: hasRole(u, "marketer") },
    { href: "/admin/analytics", label: "Аналитика", show: hasRole(u, "marketer") },
    { href: "/admin/qr", label: "QR мест", show: hasRole(u, "hall_admin", "marketer") },
    { href: "/admin/staff", label: "Сотрудники", show: hasRole(u, "manager") },
    { href: "/admin/log", label: "Журнал", show: hasRole(u, "manager") },
  ].filter((i) => i.show);
  return (
    <div className="admin">
      <header className="admin-top">
        <div className="container">
          <a href="/" className="logo" target="_blank" title="Открыть сайт">
            <img src="/brand/logo-cream.svg" alt="TRIBUNA BAR" height={30} />
          </a>
          <AdminNav items={items} />
          <span className="muted small" title={u.roles.map((r) => ROLES[r]).join(", ")} style={{ whiteSpace: "nowrap" }}>
            {u.name}
          </span>
          <LogoutButton />
        </div>
      </header>
      <main>{children}</main>
    </div>
  );
}
