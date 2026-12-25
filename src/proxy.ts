import { NextResponse, type NextRequest } from "next/server";
import { buildCorsHeaders, isOriginTrusted } from "@/lib/cors";

function buildCspHeader(isLocalHttp: boolean): string {
  const directives = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "style-src-elem 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ];
  if (process.env.NODE_ENV === "production" && !isLocalHttp) {
    directives.push("upgrade-insecure-requests");
  }
  return directives.join("; ");
}

export function applySecurityHeaders(res: NextResponse, isLocalHttp = false): NextResponse {
  res.headers.set("Content-Security-Policy", buildCspHeader(isLocalHttp));
  res.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.headers.set("X-DNS-Prefetch-Control", "off");
  res.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  return res;
}

export function proxy(req: NextRequest) {
  const isApi = req.nextUrl.pathname.startsWith("/api/");
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  const isLocalHttp =
    req.nextUrl.protocol === "http:" &&
    Boolean(host && (host.startsWith("localhost") || host.startsWith("127.0.0.1")));

  if (isApi) {
    if (origin && !isOriginTrusted(origin, host)) {
      return applySecurityHeaders(
        NextResponse.json({ error: "Untrusted origin rejected by CORS policy." }, { status: 403 }),
        isLocalHttp
      );
    }
    if (req.method === "OPTIONS") {
      const preflight = new NextResponse(null, { status: 204, headers: buildCorsHeaders(origin, host) });
      return applySecurityHeaders(preflight, isLocalHttp);
    }
    const res = NextResponse.next();
    Object.entries(buildCorsHeaders(origin, host)).forEach(([k, v]) => res.headers.set(k, v));
    return applySecurityHeaders(res, isLocalHttp);
  }

  return applySecurityHeaders(NextResponse.next(), isLocalHttp);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
