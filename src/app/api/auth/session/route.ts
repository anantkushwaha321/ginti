import { NextResponse, type NextRequest } from "next/server";
import { cookieFlags, getClientIp, requireSession, safeApiError, USER_COOKIE_NAME } from "@/lib/api-auth";
import {
  checkLoginRateLimit,
  clearLoginRateLimit,
  createSessionToken,
  recordFailedLoginAttempt,
} from "@/lib/security";
import { stripControlChars } from "@/lib/validation";

export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  return NextResponse.json({ authenticated: true, sub: auth.session.sub, role: auth.session.role });
}

export async function POST(req: NextRequest) {
  try {
    const rateKey = `user:${getClientIp(req)}`;
    const limit = checkLoginRateLimit(rateKey, 5, 15 * 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: `Too many sign-in attempts. Retry in ${limit.retryAfterSeconds}s.` },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
      );
    }

    const body = (await req.json()) as { phone?: string };
    const phone = stripControlChars(String(body.phone ?? "")).replace(/[^\d+]/g, "");
    if (!/^\+?\d{7,15}$/.test(phone)) {
      recordFailedLoginAttempt(rateKey);
      return NextResponse.json({ error: "Invalid phone format." }, { status: 400 });
    }

    clearLoginRateLimit(rateKey);
    const token = createSessionToken(phone, "user", 7 * 24 * 3600);
    const res = NextResponse.json({ ok: true, sub: phone });
    res.cookies.set(USER_COOKIE_NAME, token, cookieFlags(7 * 24 * 3600));
    return res;
  } catch (err) {
    return safeApiError(err);
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(USER_COOKIE_NAME, "", cookieFlags(0));
  return res;
}
