import crypto from "node:crypto";
import { sendAppEmail } from "@/lib/support-mailer";
import { stripControlChars } from "@/lib/validation";

interface EmailOtpRecord {
  hmac: string;
  expiresAt: number;
  attemptsLeft: number;
}

export const EMAIL_OTP_COOKIE_NAME = "ginti_eotp";
const EMAIL_OTP_TTL_MS = 10 * 60_000;
const EMAIL_OTP_MAX_ATTEMPTS = 5;

const g = globalThis as typeof globalThis & {
  __gintiEmailOtpStore?: Map<string, EmailOtpRecord>;
  __gintiEmailOtpSecret?: string;
};

function getEmailOtpStore(): Map<string, EmailOtpRecord> {
  if (!g.__gintiEmailOtpStore) {
    g.__gintiEmailOtpStore = new Map();
  }
  return g.__gintiEmailOtpStore;
}

function getEmailOtpSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) return envSecret;
  if (!g.__gintiEmailOtpSecret) {
    g.__gintiEmailOtpSecret = crypto.randomBytes(32).toString("hex");
  }
  return g.__gintiEmailOtpSecret;
}

function signEmailOtp(email: string, otp: string, expiresAt = 0): string {
  return crypto
    .createHmac("sha256", getEmailOtpSecret())
    .update(`${email}:${expiresAt}:${otp}`)
    .digest("hex");
}

export function createStatelessEmailOtpToken(email: string, otp: string, expiresAt: number): string {
  const sig = signEmailOtp(email, otp, expiresAt);
  const emailB64 = Buffer.from(email, "utf8").toString("base64url");
  return `${emailB64}.${expiresAt}.${sig}`;
}

export function normalizeEmailAddress(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const cleaned = stripControlChars(raw).trim().toLowerCase();
  if (!cleaned || cleaned.length > 254) return "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned)) return "";
  return cleaned;
}

export async function requestEmailOtp(
  emailInput: string,
  fetchImpl: typeof fetch = globalThis.fetch
): Promise<{
  ok: boolean;
  mode: "email" | "demo";
  status: number;
  message: string;
  expiresIn?: number;
  demoOtp?: string;
  otpToken?: string;
}> {
  const email = normalizeEmailAddress(emailInput);
  if (!email) {
    return {
      ok: false,
      mode: "demo",
      status: 400,
      message: "Enter a valid email address.",
    };
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const expiresAt = Date.now() + EMAIL_OTP_TTL_MS;
  const store = getEmailOtpStore();
  store.set(email, {
    hmac: signEmailOtp(email, otp, expiresAt),
    expiresAt,
    attemptsLeft: EMAIL_OTP_MAX_ATTEMPTS,
  });
  const otpToken = createStatelessEmailOtpToken(email, otp, expiresAt);

  const otpSmtpUser = (process.env.OTP_SMTP_USER || process.env.SMTP_USER || "").trim();
  const otpSmtpPass = (process.env.OTP_SMTP_PASS || process.env.SMTP_PASS || "").trim();
  const otpFromEmail = (process.env.OTP_FROM_EMAIL || otpSmtpUser || "noreply@ginti.app").trim();

  const res = await sendAppEmail({
    to: email,
    subject: `Your GinTi verification code: ${otp}`,
    text: [
      `Your GinTi verification code is: ${otp}`,
      `This OTP expires in 10 minutes. Never share it with anyone.`,
      `Sent from GinTi (${otpFromEmail})`,
    ].join("\n\n"),
    html: `
      <div style="font-family:Poppins,Arial,sans-serif;max-width:480px;padding:24px;background:#FFF8F1;color:#1F1B1A;border-radius:16px;border:1px solid #E2D6CC;">
        <h2 style="margin:0 0 8px;color:#E8552D;">GinTi Verification Code</h2>
        <p style="margin:0 0 16px;font-size:14px;color:#574E4A;">Use the 6-digit OTP below to verify your GinTi account:</p>
        <div style="font-family:monospace;font-size:28px;font-weight:700;letter-spacing:6px;padding:14px 18px;background:#FFFFFF;border:1px solid #E2D6CC;border-radius:12px;text-align:center;color:#1F1B1A;">
          ${otp}
        </div>
        <p style="margin:16px 0 0;font-size:12px;color:#786E69;">Valid for 10 minutes. Sent from ${otpFromEmail}. Do not share this code with anyone.</p>
      </div>
    `.trim(),
    fromName: "GinTi Verification",
    fromEmail: otpFromEmail,
    smtpHost: process.env.OTP_SMTP_HOST?.trim(),
    smtpPort: process.env.OTP_SMTP_PORT ? Number(process.env.OTP_SMTP_PORT) : undefined,
    smtpUser: otpSmtpUser,
    smtpPass: otpSmtpPass,
    fetchImpl,
  });

  if (res.delivered) {
    return {
      ok: true,
      mode: "email",
      status: 200,
      message: `6-digit OTP sent to ${email} from ${otpFromEmail}.`,
      expiresIn: 600,
      otpToken,
    };
  }

  if (process.env.NODE_ENV === "production" && !process.env.VITEST) {
    store.delete(email);
    return {
      ok: false,
      mode: "email",
      status: res.errorDetail ? 502 : 503,
      message:
        res.errorDetail ||
        "Email delivery is not configured on this live server. Add RESEND_API_KEY (recommended for Cloudflare) or OTP_SMTP_USER/PASS in your hosting Environment Variables and redeploy.",
    };
  }

  // Local dev/test fallback when SMTP/Resend keys are not configured yet
  return {
    ok: true,
    mode: "demo",
    status: 200,
    message: "Email SMTP password not configured yet — instant preview OTP generated.",
    expiresIn: 600,
    demoOtp: otp,
    otpToken,
  };
}

export function verifyEmailOtp(
  emailInput: string,
  otpInput: string,
  statelessToken?: string
): {
  ok: boolean;
  mode: "email" | "demo";
  status: number;
  message: string;
  attemptsLeft?: number;
} {
  const email = normalizeEmailAddress(emailInput);
  const otp = stripControlChars(String(otpInput ?? "")).replace(/\D/g, "");
  if (!email || !/^\d{6}$/.test(otp)) {
    return {
      ok: false,
      mode: "email",
      status: 400,
      message: "Valid email address and 6-digit OTP code are required.",
    };
  }

  const store = getEmailOtpStore();
  const record = store.get(email);
  if (record) {
    if (Date.now() > record.expiresAt) {
      store.delete(email);
      return {
        ok: false,
        mode: "email",
        status: 400,
        message: "Email OTP expired. Please request a new code.",
      };
    }

    const expected = Buffer.from(record.hmac, "hex");
    const actual = Buffer.from(signEmailOtp(email, otp, record.expiresAt), "hex");
    const matched = expected.length === actual.length && crypto.timingSafeEqual(expected, actual);

    if (!matched) {
      record.attemptsLeft -= 1;
      if (record.attemptsLeft <= 0) {
        store.delete(email);
      }
      return {
        ok: false,
        mode: "email",
        status: 401,
        message: "Incorrect Email OTP code.",
        attemptsLeft: Math.max(0, record.attemptsLeft),
      };
    }

    store.delete(email);
    return {
      ok: true,
      mode: "email",
      status: 200,
      message: "Email OTP verified.",
    };
  }

  // Stateless serverless fallback via HttpOnly signed cookie (for multi-lambda Vercel)
  if (statelessToken) {
    const parts = statelessToken.split(".");
    if (parts.length === 3) {
      const [emailB64, expStr, sigHex] = parts;
      const tokenEmail = Buffer.from(emailB64, "base64url").toString("utf8");
      const expiresAt = Number(expStr);
      if (tokenEmail === email && Number.isFinite(expiresAt) && Date.now() <= expiresAt) {
        const expected = Buffer.from(signEmailOtp(email, otp, expiresAt), "hex");
        const actual = Buffer.from(sigHex, "hex");
        if (expected.length === actual.length && crypto.timingSafeEqual(expected, actual)) {
          return {
            ok: true,
            mode: "email",
            status: 200,
            message: "Email OTP verified.",
          };
        }
        return {
          ok: false,
          mode: "email",
          status: 401,
          message: "Incorrect Email OTP code.",
        };
      }
    }
  }

  return {
    ok: false,
    mode: "email",
    status: 400,
    message: "No active Email OTP found. Please request a new code.",
  };
}
