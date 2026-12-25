import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE_NAME, cookieFlags, getClientIp, safeApiError } from "@/lib/api-auth";
import {
  checkLoginRateLimit,
  clearLoginRateLimit,
  createSessionToken,
  recordFailedLoginAttempt,
  verifyPassword,
  verifyTotp,
} from "@/lib/security";
import { stripControlChars } from "@/lib/validation";

export async function POST(req: NextRequest) {
  try {
    const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const adminPasswordHash = process.env.ADMIN_PASSWORD_HASH?.trim();
    const adminTotpSecret = process.env.ADMIN_TOTP_SECRET?.trim();

    if (!adminEmail || !adminPasswordHash || !adminTotpSecret) {
      return NextResponse.json(
        { error: "Admin authentication is not configured in server environment variables." },
        { status: 503 }
      );
    }

    const rateKey = `admin:${getClientIp(req)}`;
    const limit = checkLoginRateLimit(rateKey, 5, 15 * 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: `Too many login attempts. Retry in ${limit.retryAfterSeconds}s.` },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        }
      );
    }

    const body = (await req.json()) as { email?: string; password?: string; totpCode?: string };
    const email = stripControlChars(String(body.email ?? "")).toLowerCase();
    const password = String(body.password ?? "");
    const totpCode = stripControlChars(String(body.totpCode ?? ""));

    const validEmail = email === adminEmail;
    const validPass = verifyPassword(password, adminPasswordHash);
    const validTotp = verifyTotp(totpCode, adminTotpSecret);

    if (!validEmail || !validPass || !validTotp) {
      recordFailedLoginAttempt(rateKey, 15 * 60_000);
      return NextResponse.json(
        { error: "Invalid credentials or 2FA verification code." },
        { status: 401 }
      );
    }

    clearLoginRateLimit(rateKey);
    const token = createSessionToken(adminEmail, "admin", 3600);
    const res = NextResponse.json({ ok: true, email: adminEmail, role: "admin" });
    res.cookies.set(ADMIN_COOKIE_NAME, token, cookieFlags(3600));
    return res;
  } catch (err) {
    return safeApiError(err);
  }
}
