import { NextResponse, type NextRequest } from "next/server";
import { cookieFlags, getClientIp, safeApiError, USER_COOKIE_NAME } from "@/lib/api-auth";
import { EMAIL_OTP_COOKIE_NAME, normalizeEmailAddress, verifyEmailOtp } from "@/lib/email-otp";
import { normalizeWaPhone, verifyWhatsappOtp } from "@/lib/openwa";
import {
  checkLoginRateLimit,
  clearLoginRateLimit,
  createSessionToken,
  recordFailedLoginAttempt,
} from "@/lib/security";
import { upsertUserPassword, validatePasswordStrength } from "@/lib/user-store";
import { stripControlChars } from "@/lib/validation";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      channel?: "whatsapp" | "email";
      phone?: string;
      email?: string;
      otp?: string;
      password?: string;
    };
    const isEmail = body.channel === "email" || (typeof body.email === "string" && !body.phone);
    const email = isEmail ? normalizeEmailAddress(body.email) : "";
    const phone = !isEmail ? normalizeWaPhone(body.phone) : "";
    const accountId = isEmail ? email : phone;
    const otp = stripControlChars(String(body.otp ?? "")).replace(/\D/g, "");
    const hasPassword = typeof body.password === "string" && body.password.length > 0;

    if (!accountId || !/^\d{6}$/.test(otp)) {
      return NextResponse.json(
        {
          ok: false,
          error: isEmail
            ? "Valid email address and 6-digit OTP code are required."
            : "Valid phone number and 6-digit OTP code are required.",
        },
        { status: 400 }
      );
    }

    if (body.password !== undefined) {
      const pwErr = validatePasswordStrength(String(body.password));
      if (pwErr) {
        return NextResponse.json({ ok: false, error: pwErr }, { status: 400 });
      }
    }

    const rateKey = `verify-otp:${getClientIp(req)}:${accountId}`;
    const limit = checkLoginRateLimit(rateKey, 5, 15 * 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: `Too many failed attempts. Retry in ${limit.retryAfterSeconds}s.`,
          retryAfter: limit.retryAfterSeconds,
        },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
      );
    }

    const eotpCookie = req.cookies.get(EMAIL_OTP_COOKIE_NAME)?.value;
    const check = isEmail
      ? verifyEmailOtp(email, otp, eotpCookie)
      : await verifyWhatsappOtp(phone, otp);
    if (!check.ok) {
      recordFailedLoginAttempt(rateKey, 15 * 60_000);
      return NextResponse.json(
        {
          ok: false,
          mode: check.mode,
          error: check.message,
          ...(check.attemptsLeft !== undefined ? { attemptsLeft: check.attemptsLeft } : {}),
        },
        { status: check.status }
      );
    }

    if (hasPassword) {
      upsertUserPassword(accountId, String(body.password));
    }

    clearLoginRateLimit(rateKey);
    const sub = isEmail ? email : `+${phone}`;
    const token = createSessionToken(sub, "user", 7 * 24 * 3600);
    const res = NextResponse.json({
      ok: true,
      channel: isEmail ? "email" : "whatsapp",
      mode: check.mode,
      sub,
      passwordSet: hasPassword,
    });
    res.cookies.set(USER_COOKIE_NAME, token, cookieFlags(7 * 24 * 3600));
    if (isEmail) {
      res.cookies.set(EMAIL_OTP_COOKIE_NAME, "", cookieFlags(0));
    }
    return res;
  } catch (err) {
    return safeApiError(err);
  }
}
