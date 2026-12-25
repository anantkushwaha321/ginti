import fs from "node:fs";
import path from "node:path";
import { normalizeEmailAddress } from "@/lib/email-otp";
import { hashPassword, verifyPassword } from "@/lib/security";
import { normalizeWaPhone } from "@/lib/openwa";

export interface StoredUserRecord {
  phone: string; // normalized phone digits OR normalized email identifier
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

const DATA_DIR = path.join(process.cwd(), ".ginti-data");
const USERS_FILE = path.join(DATA_DIR, "users.json");

const g = globalThis as typeof globalThis & {
  __gintiUsersCache?: Map<string, StoredUserRecord>;
  __gintiUsersLoaded?: boolean;
};

function getMemoryStore(): Map<string, StoredUserRecord> {
  if (!g.__gintiUsersCache) {
    g.__gintiUsersCache = new Map();
  }
  if (!g.__gintiUsersLoaded) {
    g.__gintiUsersLoaded = true;
    try {
      if (fs.existsSync(USERS_FILE)) {
        const raw = fs.readFileSync(USERS_FILE, "utf8");
        const parsed = JSON.parse(raw) as Record<string, StoredUserRecord>;
        if (parsed && typeof parsed === "object") {
          for (const [k, rec] of Object.entries(parsed)) {
            if (rec && typeof rec.passwordHash === "string" && rec.phone) {
              g.__gintiUsersCache.set(k, rec);
            }
          }
        }
      }
    } catch {
      // Fall back to in-memory store in read-only environments
    }
  }
  return g.__gintiUsersCache;
}

function flushStore(store: Map<string, StoredUserRecord>): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const obj: Record<string, StoredUserRecord> = {};
    for (const [k, v] of store.entries()) {
      obj[k] = v;
    }
    fs.writeFileSync(USERS_FILE, JSON.stringify(obj, null, 2), "utf8");
  } catch {
    // Ignore read-only serverless FS error
  }
}

export function validatePasswordStrength(password: string): string | null {
  if (typeof password !== "string" || password.length < 8) {
    return "Password must be at least 8 characters.";
  }
  if (password.length > 128) {
    return "Password must be 128 characters or fewer.";
  }
  return null;
}

export function normalizeAccountIdentifier(raw: string): string {
  const email = normalizeEmailAddress(raw);
  if (email) return email;
  return normalizeWaPhone(raw);
}

export function getUserByPhone(rawIdentifier: string): StoredUserRecord | null {
  const key = normalizeAccountIdentifier(rawIdentifier);
  if (!key) return null;
  return getMemoryStore().get(key) ?? null;
}

export function upsertUserPassword(rawIdentifier: string, plainPassword: string): StoredUserRecord {
  const key = normalizeAccountIdentifier(rawIdentifier);
  if (!key) {
    throw new Error("Invalid mobile number or email address.");
  }
  const pwErr = validatePasswordStrength(plainPassword);
  if (pwErr) {
    throw new Error(pwErr);
  }
  const store = getMemoryStore();
  const existing = store.get(key);
  const now = new Date().toISOString();
  const next: StoredUserRecord = {
    phone: key,
    passwordHash: hashPassword(plainPassword),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  store.set(key, next);
  flushStore(store);
  return next;
}

export function verifyUserCredentials(rawIdentifier: string, plainPassword: string): boolean {
  const user = getUserByPhone(rawIdentifier);
  if (!user || !plainPassword) return false;
  return verifyPassword(plainPassword, user.passwordHash);
}
