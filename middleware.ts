import { NextResponse, type NextRequest } from "next/server";

const SOURCE_PARAMS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "src"];

function randomId() {
  const b = new Uint8Array(24);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * Гостевые cookie:
 *  tb_owner — секрет владельца удержания мест (httpOnly);
 *  tb_vid — случайный id посетителя для обезличенной аналитики;
 *  tb_src — источник перехода и UTM-метки, сохраняются до брони.
 */
export function middleware(req: NextRequest) {
  const res = NextResponse.next();
  const secure = req.nextUrl.protocol === "https:";
  const year = 365 * 86400;
  if (!req.cookies.get("tb_owner")) {
    res.cookies.set("tb_owner", randomId(), { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: year });
  }
  if (!req.cookies.get("tb_vid")) {
    res.cookies.set("tb_vid", randomId(), { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: year });
  }
  const src: Record<string, string> = {};
  for (const k of SOURCE_PARAMS) {
    const v = req.nextUrl.searchParams.get(k);
    if (v) src[k] = v.slice(0, 100);
  }
  if (Object.keys(src).length) {
    res.cookies.set("tb_src", JSON.stringify(src), { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 30 * 86400 });
  }
  return res;
}

export const config = {
  matcher: ["/((?!_next/|api/|admin|favicon|brand/|uploads/|icon|apple-icon).*)"],
};
