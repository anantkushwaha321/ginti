import { NextResponse, type NextRequest } from "next/server";
import { cookieFlags, getClientIp, safeApiError } from "@/lib/api-auth";
import { EMAIL_OTP_COOKIE_NAME, normalizeEmailAddress, requestEmailOtp } from "@/lib/email-otp";
import { normalizeWaPhone, requestWhatsappOtp } from "@/lib/openwa";
import { checkLoginRateLimit, recordFailedLoginAttempt } from "@/lib/security";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      channel?: "whatsapp" | "email";
      phone?: string;
      email?: string;
    };

    const isEmail = body.channel === "email" || (typeof body.email === "string" && !body.phone);
    if (isEmail) {
      const email = normalizeEmailAddress(body.email);
      if (!email) {
        return NextResponse.json(
          { ok: false, error: "Invalid email address." },
          { status: 400 }
        );
      }

      const rateKey = `send-otp-email:${getClientIp(req)}:${email}`;
      const limit = checkLoginRateLimit(rateKey, 5, 10 * 60_000);
      if (!limit.allowed) {
        return NextResponse.json(
          {
            ok: false,
            error: `Too many OTP requests. Retry in ${limit.retryAfterSeconds}s.`,
            retryAfter: limit.retryAfterSeconds,
          },
          { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
        );
      }

      recordFailedLoginAttempt(rateKey, 10 * 60_000);
      const result = await requestEmailOtp(email);
      if (!result.ok) {
        return NextResponse.json(
          { ok: false, channel: "email", mode: result.mode, error: result.message },
          { status: result.status }
        );
      }

      const res = NextResponse.json({
        ok: true,
        channel: "email",
        mode: result.mode,
        message: result.message,
        expiresIn: result.expiresIn,
        ...(result.mode === "demo" && result.demoOtp ? { demoOtp: result.demoOtp } : {}),
      });
      if (result.otpToken) {
        res.cookies.set(EMAIL_OTP_COOKIE_NAME, result.otpToken, cookieFlags(600));
      }
      return res;
    }

    const phone = normalizeWaPhone(body.phone);
    if (!phone) {
      return NextResponse.json(
        { ok: false, error: "Invalid mobile number. Include country code (7 to 15 digits)." },
        { status: 400 }
      );
    }

    const rateKey = `send-otp:${getClientIp(req)}:${phone}`;
    const limit = checkLoginRateLimit(rateKey, 5, 10 * 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: `Too many OTP requests. Retry in ${limit.retryAfterSeconds}s.`,
          retryAfter: limit.retryAfterSeconds,
        },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
      );
    }

    recordFailedLoginAttempt(rateKey, 10 * 60_000);
    const result = await requestWhatsappOtp(phone);
    if (!result.ok) {
      return NextResponse.json(
        {
          ok: false,
          mode: result.mode,
          error: result.message,
          ...(result.retryAfter !== undefined ? { retryAfter: result.retryAfter } : {}),
        },
        { status: result.status }
      );
    }

    return NextResponse.json({
      ok: true,
      mode: result.mode,
      message: result.message,
      expiresIn: result.expiresIn,
      ...(result.mode === "demo" && result.demoOtp ? { demoOtp: result.demoOtp } : {}),
    });
  } catch (err) {
    return safeApiError(err);
  }
}
