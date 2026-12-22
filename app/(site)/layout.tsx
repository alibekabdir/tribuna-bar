import "./site.css";
import { Chrome } from "@/components/Chrome";

export const dynamic = "force-dynamic";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return <Chrome>{children}</Chrome>;
}
