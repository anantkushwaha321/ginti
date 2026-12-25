/** Strict trusted-origin CORS policy (no wildcard `*`) */

export function getTrustedOrigins(hostHeader?: string | null): string[] {
  const fromEnv = (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const defaults = new Set<string>(fromEnv);
  if (hostHeader) {
    const cleanHost = hostHeader.trim();
    if (/^[a-zA-Z0-9.-]+(:\d+)?$/.test(cleanHost)) {
      const proto = cleanHost.startsWith("localhost") || cleanHost.startsWith("127.0.0.1") ? "http" : "https";
      defaults.add(`${proto}://${cleanHost}`);
    }
  }
  if (process.env.NODE_ENV !== "production") {
    defaults.add("http://localhost:3002");
    defaults.add("http://127.0.0.1:3002");
  }
  return Array.from(defaults);
}

export function isOriginTrusted(origin: string | null, hostHeader?: string | null): boolean {
  if (!origin) return true; // Same-origin non-CORS browser navigations / server fetches
  const trusted = getTrustedOrigins(hostHeader);
  return trusted.includes(origin);
}

export function buildCorsHeaders(origin: string | null, hostHeader?: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    Vary: "Origin",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Credentials": "true",
  };
  if (origin && isOriginTrusted(origin, hostHeader)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}
