import { NextResponse, type NextRequest } from "next/server";
import { requireSession, safeApiError } from "@/lib/api-auth";
import { getReleaseInfo, publishReleaseUpdate } from "@/lib/release-store";

export async function GET() {
  const release = getReleaseInfo();
  const commitSha = (process.env.VERCEL_GIT_COMMIT_SHA || "").trim().slice(0, 7);
  const buildId = commitSha ? `${release.version}-${commitSha}` : release.version;
  return NextResponse.json(
    {
      version: release.version,
      buildId,
      title: release.title,
      notes: release.notes,
      forceRefresh: release.forceRefresh,
      apkVersionCode: release.apkVersionCode ?? 1,
      apkUrl: release.apkUrl ?? "/GinTi.apk",
      updatedAt: release.updatedAt,
    },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}

export async function POST(req: NextRequest) {
  try {
    const auth = requireSession(req, "admin");
    if (!auth.ok) return auth.response;

    const body = (await req.json()) as {
      version?: unknown;
      title?: unknown;
      notes?: unknown;
      forceRefresh?: unknown;
    };

    const version = String(body.version ?? "").trim();
    const title = String(body.title ?? "").trim();
    const notes = String(body.notes ?? "").trim();

    if (!version || version.length > 32 || !/^[a-zA-Z0-9._-]+$/.test(version)) {
      return NextResponse.json(
        { ok: false, error: "Version must be 1-32 characters (letters, digits, ., _, -)." },
        { status: 400 }
      );
    }

    if (!title || title.length > 120) {
      return NextResponse.json(
        { ok: false, error: "Release title is required (up to 120 characters)." },
        { status: 400 }
      );
    }

    const release = publishReleaseUpdate({
      version,
      title,
      notes,
      forceRefresh: Boolean(body.forceRefresh),
      updatedBy: auth.session.sub,
    });

    return NextResponse.json({ ok: true, release }, { status: 200 });
  } catch (err) {
    return safeApiError(err);
  }
}
