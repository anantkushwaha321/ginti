import { NextResponse, type NextRequest } from "next/server";
import { cookieFlags, getClientIp, safeApiError, USER_COOKIE_NAME } from "@/lib/api-auth";
import {
  checkLoginRateLimit,
  clearLoginRateLimit,
  createSessionToken,
  recordFailedLoginAttempt,
} from "@/lib/security";
import { normalizeAccountIdentifier, verifyUserCredentials } from "@/lib/user-store";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      phone?: string;
      email?: string;
      identifier?: string;
      password?: string;
    };
    const rawId = String(body.email || body.phone || body.identifier || "");
    const accountId = normalizeAccountIdentifier(rawId);
    const password = typeof body.password === "string" ? body.password : "";

    if (!accountId || password.length < 1) {
      return NextResponse.json(
        { ok: false, error: "Valid mobile number or email and password are required." },
        { status: 400 }
      );
    }

    const rateKey = `pw-login:${getClientIp(req)}:${accountId}`;
    const limit = checkLoginRateLimit(rateKey, 5, 15 * 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: `Too many failed login attempts. Retry in ${limit.retryAfterSeconds}s.`,
          retryAfter: limit.retryAfterSeconds,
        },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
      );
    }

    if (!verifyUserCredentials(accountId, password)) {
      const bucket = recordFailedLoginAttempt(rateKey, 15 * 60_000);
      return NextResponse.json(
        {
          ok: false,
          error: "Incorrect credentials. First-time users sign up via OTP or reset via OTP.",
          attemptsLeft: Math.max(0, 5 - bucket.count),
        },
        { status: 401 }
      );
    }

    clearLoginRateLimit(rateKey);
    const sub = accountId.includes("@") ? accountId : `+${accountId}`;
    const token = createSessionToken(sub, "user", 7 * 24 * 3600);
    const res = NextResponse.json({ ok: true, sub });
    res.cookies.set(USER_COOKIE_NAME, token, cookieFlags(7 * 24 * 3600));
    return res;
  } catch (err) {
    return safeApiError(err);
  }
}
