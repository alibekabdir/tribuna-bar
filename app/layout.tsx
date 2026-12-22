import type { Metadata, Viewport } from "next";
import "./fonts.css";

export const metadata: Metadata = {
  title: { default: "TRIBUNA BAR — спорт-бар в Астане", template: "%s · TRIBUNA BAR" },
  description: "Твоё место на трибуне. Афиша трансляций, бронь места, меню и адрес. Астана, Байтурсынова 1, блок А.",
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // учитываем вырез и нижнюю полосу iPhone
  themeColor: "#1c4f2f",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
