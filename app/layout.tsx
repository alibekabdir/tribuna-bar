import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Tribuna Bar — спорт-бар в Астане", template: "%s · Tribuna Bar" },
  description: "Трансляции матчей, бронь конкретного места на трибуне, меню и маршрут. Астана, Байтурсынова, 1, Highvill.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f1311",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
