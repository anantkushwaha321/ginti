import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE_NAME, cookieFlags, requireSession } from "@/lib/api-auth";

export async function GET(req: NextRequest) {
  const auth = requireSession(req, "admin");
  if (!auth.ok) return auth.response;
  return NextResponse.json({ authenticated: true, role: auth.session.role, sub: auth.session.sub });
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE_NAME, "", cookieFlags(0));
  return res;
}
