"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function AdminNav({ items }: { items: { href: string; label: string }[] }) {
  const path = usePathname();
  return (
    <nav className="admin-nav" aria-label="Разделы панели">
      {items.map((i) => (
        <Link key={i.href} href={i.href} className={(i.href === "/admin" ? path === "/admin" : path.startsWith(i.href)) ? "active" : ""}>
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

export function LogoutButton() {
  return (
    <button
      className="btn btn-ghost btn-sm"
      onClick={async () => {
        await fetch("/api/admin/logout", { method: "POST" });
        window.location.href = "/admin/login";
      }}
    >
      Выйти
    </button>
  );
}
