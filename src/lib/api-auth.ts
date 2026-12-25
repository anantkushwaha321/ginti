import { NextResponse, type NextRequest } from "next/server";
import { isDebugAllowed, verifySessionToken, type SessionPayload } from "./security";

export const USER_COOKIE_NAME = "ginti_user_session";
export const ADMIN_COOKIE_NAME = "ginti_admin_session";

export function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip")?.trim() || "local";
}

export function requireSession(
  req: NextRequest,
  requiredRole?: "user" | "admin"
): { ok: true; session: SessionPayload } | { ok: false; response: NextResponse } {
  const cookieName = requiredRole === "admin" ? ADMIN_COOKIE_NAME : USER_COOKIE_NAME;
  const rawToken =
    req.cookies.get(cookieName)?.value ||
    (requiredRole !== "admin" ? req.cookies.get(ADMIN_COOKIE_NAME)?.value : undefined);

  const session = verifySessionToken(rawToken);
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Authentication required." }, { status: 401 }),
    };
  }
  if (requiredRole && session.role !== requiredRole && session.role !== "admin") {
    return {
      ok: false,
      response: NextResponse.json({ error: "Forbidden." }, { status: 403 }),
    };
  }
  return { ok: true, session };
}

/** Verifies resource ownership on the server before returning/mutating any order */
export function assertResourceOwner(
  ownerId: string,
  session: SessionPayload
): { ok: true } | { ok: false; response: NextResponse } {
  if (session.role === "admin" || ownerId === session.sub) {
    return { ok: true };
  }
  return {
    ok: false,
    response: NextResponse.json({ error: "Forbidden: you do not own this resource." }, { status: 403 }),
  };
}

export function safeApiError(err: unknown): NextResponse {
  if (isDebugAllowed() && err instanceof Error) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
  return NextResponse.json({ error: "Internal server error." }, { status: 500 });
}

export function cookieFlags(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}
