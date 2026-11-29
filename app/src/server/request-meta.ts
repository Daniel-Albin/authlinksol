import type { NextRequest } from "next/server";

/** Where a tap came from, as the hosting platform reports it. The IP is hashed before it's stored. */
export function tapMeta(request: NextRequest) {
  const h = request.headers;
  const city = h.get("x-vercel-ip-city");
  return {
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    userAgent: h.get("user-agent"),
    country: h.get("x-vercel-ip-country"),
    city: city ? decodeURIComponent(city) : null,
  };
}
