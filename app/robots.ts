import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/booking/", "/admin", "/api/", "/s/", "/my", "/cart", "/ordered/"] }] };
}
