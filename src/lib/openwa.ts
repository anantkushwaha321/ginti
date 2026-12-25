import crypto from "node:crypto";
import { stripControlChars } from "@/lib/validation";

export interface OpenWaConfig {
  baseUrl: string;
  apiKey: string;
  appSlug: string;
}

interface DemoOtpRecord {
  hmac: string;
  expiresAt: number;
  attemptsLeft: number;
}

const DEMO_OTP_TTL_MS = 5 * 60_000;
const DEMO_MAX_ATTEMPTS = 5;

const globalStore = globalThis as typeof globalThis & {
  __gintiDemoOtpStore?: Map<string, DemoOtpRecord>;
  __gintiDemoOtpSecret?: string;
};

function getDemoStore(): Map<string, DemoOtpRecord> {
  if (!globalStore.__gintiDemoOtpStore) {
    globalStore.__gintiDemoOtpStore = new Map();
  }
  return globalStore.__gintiDemoOtpStore;
}

function getDemoSecret(): string {
  if (!globalStore.__gintiDemoOtpSecret) {
    globalStore.__gintiDemoOtpSecret =
      process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString("hex");
  }
  return globalStore.__gintiDemoOtpSecret;
}

function signDemoOtp(phone: string, otp: string): string {
  return crypto
    .createHmac("sha256", getDemoSecret())
    .update(`${phone}:${otp}`)
    .digest("hex");
}

/** Normalize phone input to digits only (country code + subscriber number, 7-15 digits). */
export function normalizeWaPhone(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const cleaned = stripControlChars(raw).replace(/\D/g, "");
  if (cleaned.length < 7 || cleaned.length > 15) return "";
  return cleaned;
}

export function getOpenWaConfig(): OpenWaConfig | null {
  const rawUrl = (process.env.OPENWA_OTP_URL || "").trim().replace(/\/+$/, "");
  const apiKey = (process.env.OPENWA_API_KEY || "").trim();
  const appSlug = (process.env.OPENWA_APP_SLUG || "").trim().toLowerCase();

  if (!rawUrl || !apiKey) return null;
  try {
    const parsed = new URL(rawUrl);
    const isHttps = parsed.protocol === "https:";
    const isLocalHttp =
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
    if (!isHttps && !isLocalHttp) return null;
  } catch {
    return null;
  }

  if (appSlug && !/^[a-z0-9-]+$/.test(appSlug)) {
    return null;
  }

  return { baseUrl: rawUrl, apiKey, appSlug };
}

export interface SendOtpResult {
  ok: boolean;
  mode: "whatsapp" | "demo";
  status: number;
  message: string;
  expiresIn?: number;
  retryAfter?: number;
  demoOtp?: string;
}

export interface VerifyOtpResult {
  ok: boolean;
  mode: "whatsapp" | "demo";
  status: number;
  message: string;
  attemptsLeft?: number;
}

export async function requestWhatsappOtp(
  rawPhone: string,
  fetchImpl: typeof fetch = globalThis.fetch
): Promise<SendOtpResult> {
  const phone = normalizeWaPhone(rawPhone);
  if (!phone) {
    return {
      ok: false,
      mode: "demo",
      status: 400,
      message: "Enter a valid mobile number with country code (7 to 15 digits).",
    };
  }

  const cfg = getOpenWaConfig();
  if (!cfg) {
    const demoOtp = String(crypto.randomInt(100_000, 1_000_000));
    getDemoStore().set(phone, {
      hmac: signDemoOtp(phone, demoOtp),
      expiresAt: Date.now() + DEMO_OTP_TTL_MS,
      attemptsLeft: DEMO_MAX_ATTEMPTS,
    });
    return {
      ok: true,
      mode: "demo",
      status: 200,
      message: "Local preview OTP ready.",
      expiresIn: 300,
      demoOtp,
    };
  }

  const endpoint = cfg.appSlug
    ? `${cfg.baseUrl}/api/v1/apps/${cfg.appSlug}/send-otp`
    : `${cfg.baseUrl}/api/v1/send-otp`;

  try {
    const res = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": cfg.apiKey,
      },
      body: JSON.stringify({ phone }),
      signal: AbortSignal.timeout(8000),
    });

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      message?: string;
      error?: string;
      expiresIn?: number;
      retryAfter?: number;
    };

    if (!res.ok || !data.ok) {
      return {
        ok: false,
        mode: "whatsapp",
        status: res.status || 502,
        message: data.error || "Could not send WhatsApp OTP. Check OpenWA gateway status.",
        retryAfter: data.retryAfter,
      };
    }

    return {
      ok: true,
      mode: "whatsapp",
      status: 200,
      message: data.message || `OTP sent on WhatsApp to +${phone}.`,
      expiresIn: data.expiresIn ?? 300,
    };
  } catch {
    return {
      ok: false,
      mode: "whatsapp",
      status: 502,
      message: "WhatsApp OTP gateway unreachable right now.",
    };
  }
}

export async function verifyWhatsappOtp(
  rawPhone: string,
  rawOtp: string,
  fetchImpl: typeof fetch = globalThis.fetch
): Promise<VerifyOtpResult> {
  const phone = normalizeWaPhone(rawPhone);
  const otp = stripControlChars(String(rawOtp || "")).replace(/\D/g, "");

  if (!phone || !/^\d{6}$/.test(otp)) {
    return {
      ok: false,
      mode: "demo",
      status: 400,
      message: "Valid phone number and 6-digit OTP code are required.",
    };
  }

  const cfg = getOpenWaConfig();
  if (!cfg) {
    const store = getDemoStore();
    const record = store.get(phone);
    if (!record || record.expiresAt <= Date.now()) {
      store.delete(phone);
      return {
        ok: false,
        mode: "demo",
        status: 401,
        message: "OTP expired or not requested. Please request a new code.",
      };
    }

    const expectedBuf = Buffer.from(record.hmac, "hex");
    const actualBuf = Buffer.from(signDemoOtp(phone, otp), "hex");
    if (
      expectedBuf.length !== actualBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, actualBuf)
    ) {
      record.attemptsLeft -= 1;
      if (record.attemptsLeft <= 0) {
        store.delete(phone);
      } else {
        store.set(phone, record);
      }
      return {
        ok: false,
        mode: "demo",
        status: 401,
        message: "Verification code did not match.",
        attemptsLeft: Math.max(0, record.attemptsLeft),
      };
    }

    store.delete(phone);
    return {
      ok: true,
      mode: "demo",
      status: 200,
      message: "OTP verified.",
    };
  }

  const endpoint = cfg.appSlug
    ? `${cfg.baseUrl}/api/v1/apps/${cfg.appSlug}/verify-otp`
    : `${cfg.baseUrl}/api/v1/verify-otp`;

  try {
    const res = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": cfg.apiKey,
      },
      body: JSON.stringify({ phone, otp }),
      signal: AbortSignal.timeout(8000),
    });

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      verified?: boolean;
      message?: string;
      error?: string;
      attemptsLeft?: number;
    };

    if (!res.ok || !data.ok || !data.verified) {
      return {
        ok: false,
        mode: "whatsapp",
        status: res.status || 401,
        message: data.error || "Verification code did not match or expired.",
        attemptsLeft: data.attemptsLeft,
      };
    }

    return {
      ok: true,
      mode: "whatsapp",
      status: 200,
      message: data.message || "WhatsApp OTP verified.",
    };
  } catch {
    return {
      ok: false,
      mode: "whatsapp",
      status: 502,
      message: "WhatsApp OTP gateway unreachable right now.",
    };
  }
}
