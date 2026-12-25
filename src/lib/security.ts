import crypto from "node:crypto";

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 64;

export function isDebugAllowed(): boolean {
  return process.env.NODE_ENV !== "production" && process.env.GINTI_DEBUG === "1";
}

/** Salted scrypt password hashing: `scrypt$<hexSalt>$<hexDerivedKey>` */
export function hashPassword(password: string): string {
  if (!password || password.length < 8) {
    throw new Error("Password must be at least 8 characters.");
  }
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, KEY_LEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

/** Constant-time salted scrypt verification */
export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hexExpected] = parts;
  if (!salt || !hexExpected) return false;
  try {
    const expected = Buffer.from(hexExpected, "hex");
    const derived = crypto.scryptSync(password, salt, expected.length, {
      N: SCRYPT_N,
      r: SCRYPT_R,
      p: SCRYPT_P,
    });
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

/* ---------------- RFC 6238 TOTP (2FA) ---------------- */

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function decodeBase32(input: string): Buffer {
  const clean = input.toUpperCase().replace(/=+$/g, "").replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpCode(secretBase32: string, timestampMs = Date.now()): string {
  const key = decodeBase32(secretBase32);
  if (key.length === 0) throw new Error("Invalid Base32 TOTP secret");
  const counter = Math.floor(timestampMs / 30_000);
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter), 0);
  const hmac = crypto.createHmac("sha1", key).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const bin =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(bin % 1_000_000).padStart(6, "0");
}

export function verifyTotp(code: string, secretBase32: string, timestampMs = Date.now()): boolean {
  const cleanCode = code.trim();
  if (!/^\d{6}$/.test(cleanCode) || !secretBase32.trim()) return false;
  for (const stepOffset of [-1, 0, 1]) {
    try {
      const expected = generateTotpCode(secretBase32, timestampMs + stepOffset * 30_000);
      if (crypto.timingSafeEqual(Buffer.from(cleanCode), Buffer.from(expected))) {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

/* ---------------- HMAC-SHA256 Signed Sessions ---------------- */

export interface SessionPayload {
  sub: string;
  role: "user" | "admin";
  exp: number;
  nonce: string;
}

function getSessionSecret(): string | null {
  const s = process.env.SESSION_SECRET?.trim();
  if (s && s.length >= 16) return s;
  if (process.env.VERCEL === "1" && process.env.NODE_ENV === "production") {
    return null;
  }
  if (!globalThis.__gintiDevSecret) {
    globalThis.__gintiDevSecret = crypto.randomBytes(32).toString("hex");
  }
  return globalThis.__gintiDevSecret;
}

declare global {
  // eslint-disable-next-line no-var
  var __gintiDevSecret: string | undefined;
}

export function createSessionToken(sub: string, role: "user" | "admin", ttlSeconds = 3600): string {
  const secret = getSessionSecret();
  if (!secret) throw new Error("SESSION_SECRET is required in production.");
  const payload: SessionPayload = {
    sub,
    role,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
    nonce: crypto.randomBytes(8).toString("hex"),
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const secret = getSessionSecret();
  if (!secret) return null;
  const dot = token.indexOf(".");
  if (dot <= 0) return null;
  const encoded = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!encoded || !sig) return null;

  const expectedSig = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    if (!payload.sub || (payload.role !== "user" && payload.role !== "admin")) return null;
    if (typeof payload.exp !== "number" || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

/* ---------------- Login Attempt Rate Limiter ---------------- */

interface AttemptBucket {
  count: number;
  resetAt: number;
}

const attemptStore = new Map<string, AttemptBucket>();

export function checkLoginRateLimit(
  key: string,
  maxAttempts = 5,
  windowMs = 15 * 60_000,
  now = Date.now()
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const bucket = attemptStore.get(key);
  if (!bucket || bucket.resetAt <= now) {
    return { allowed: true, remaining: maxAttempts, retryAfterSeconds: 0 };
  }
  if (bucket.count >= maxAttempts) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }
  return {
    allowed: true,
    remaining: Math.max(0, maxAttempts - bucket.count),
    retryAfterSeconds: 0,
  };
}

export function recordFailedLoginAttempt(
  key: string,
  windowMs = 15 * 60_000,
  now = Date.now()
): AttemptBucket {
  const existing = attemptStore.get(key);
  if (!existing || existing.resetAt <= now) {
    const fresh = { count: 1, resetAt: now + windowMs };
    attemptStore.set(key, fresh);
    return fresh;
  }
  const updated = { count: existing.count + 1, resetAt: existing.resetAt };
  attemptStore.set(key, updated);
  return updated;
}

export function clearLoginRateLimit(key: string): void {
  attemptStore.delete(key);
}
