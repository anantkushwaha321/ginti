import fs from "node:fs";
import path from "node:path";
import { stripControlChars } from "@/lib/validation";

export interface AppReleaseInfo {
  version: string;
  title: string;
  notes: string;
  forceRefresh: boolean;
  apkVersionCode?: number;
  apkUrl?: string;
  updatedAt: string;
  updatedBy?: string;
}

const DEFAULT_RELEASE: AppReleaseInfo = {
  version: "1.0.0",
  title: "GinTi Live",
  notes: "Daily ledger, WhatsApp & Email OTP, and instant UPI billing.",
  forceRefresh: false,
  apkVersionCode: 1,
  apkUrl: "/GinTi.apk",
  updatedAt: "2026-12-26T00:00:00.000Z",
};

const DATA_DIR = path.join(process.cwd(), ".ginti-data");
const RELEASE_FILE = path.join(DATA_DIR, "release.json");

const g = globalThis as typeof globalThis & {
  __gintiReleaseInfo?: AppReleaseInfo;
  __gintiReleaseLoaded?: boolean;
};

export function getReleaseInfo(): AppReleaseInfo {
  if (!g.__gintiReleaseInfo) {
    g.__gintiReleaseInfo = { ...DEFAULT_RELEASE };
  }
  if (!g.__gintiReleaseLoaded) {
    g.__gintiReleaseLoaded = true;
    try {
      if (fs.existsSync(RELEASE_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(RELEASE_FILE, "utf8")) as Partial<AppReleaseInfo>;
        if (parsed && typeof parsed.version === "string" && parsed.version.trim()) {
          g.__gintiReleaseInfo = {
            version: parsed.version.trim(),
            title: typeof parsed.title === "string" ? parsed.title : DEFAULT_RELEASE.title,
            notes: typeof parsed.notes === "string" ? parsed.notes : "",
            forceRefresh: Boolean(parsed.forceRefresh),
            updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : DEFAULT_RELEASE.updatedAt,
            updatedBy: typeof parsed.updatedBy === "string" ? parsed.updatedBy : undefined,
          };
        }
      }
    } catch {
      // Fall back to in-memory default
    }
  }
  return g.__gintiReleaseInfo;
}

export function publishReleaseUpdate(input: {
  version: string;
  title: string;
  notes: string;
  forceRefresh?: boolean;
  updatedBy?: string;
}): AppReleaseInfo {
  const version = stripControlChars(input.version).trim().slice(0, 32);
  const title = stripControlChars(input.title).trim().slice(0, 120);
  const notes = stripControlChars(input.notes).trim().slice(0, 500);

  if (!version) {
    throw new Error("Version is required.");
  }
  if (!title) {
    throw new Error("Release title is required.");
  }

  const next: AppReleaseInfo = {
    version,
    title,
    notes,
    forceRefresh: Boolean(input.forceRefresh),
    updatedAt: new Date().toISOString(),
    updatedBy: input.updatedBy,
  };

  g.__gintiReleaseInfo = next;
  g.__gintiReleaseLoaded = true;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(RELEASE_FILE, JSON.stringify(next, null, 2), "utf8");
  } catch {
    // Ignore read-only FS errors
  }
  return next;
}
