import { NextResponse, type NextRequest } from "next/server";
import { getClientIp, requireSession, safeApiError } from "@/lib/api-auth";
import { checkLoginRateLimit, recordFailedLoginAttempt } from "@/lib/security";
import {
  forwardSupportEmail,
  getForwardEmailAddress,
  listSupportTickets,
  saveSupportTicket,
  type SupportTicket,
} from "@/lib/support-mailer";
import { escapeHtml, stripControlChars } from "@/lib/validation";

const ALLOWED_CATEGORIES = new Set(["bug", "billing", "feature", "complaint"]);

export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const mine = listSupportTickets().filter(
    (item) => auth.session.role === "admin" || item.ownerId === auth.session.sub
  );
  return NextResponse.json({
    tickets: mine,
    forwardTo: getForwardEmailAddress(),
  });
}

export async function POST(req: NextRequest) {
  try {
    const auth = requireSession(req);
    if (!auth.ok) return auth.response;

    const rateKey = `support:${getClientIp(req)}:${auth.session.sub}`;
    const limit = checkLoginRateLimit(rateKey, 10, 15 * 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: `Too many requests. Retry in ${limit.retryAfterSeconds}s.` },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
      );
    }

    const body = (await req.json()) as {
      category?: string;
      subject?: string;
      message?: string;
      contactEmail?: string;
    };
    const category = stripControlChars(String(body.category ?? "bug")).toLowerCase();
    const subject = escapeHtml(stripControlChars(String(body.subject ?? "")).slice(0, 120));
    const message = escapeHtml(stripControlChars(String(body.message ?? "")).slice(0, 1500));
    const rawEmail = stripControlChars(String(body.contactEmail ?? "")).slice(0, 120);
    const contactEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)
      ? escapeHtml(rawEmail)
      : undefined;

    if (!ALLOWED_CATEGORIES.has(category)) {
      recordFailedLoginAttempt(rateKey);
      return NextResponse.json({ error: "Invalid support category." }, { status: 400 });
    }
    if (subject.length < 3 || message.length < 8) {
      recordFailedLoginAttempt(rateKey);
      return NextResponse.json(
        { error: "Subject (min 3 chars) and details (min 8 chars) are required." },
        { status: 400 }
      );
    }

    const baseTicket = {
      id: `tkt_${Date.now().toString(36)}`,
      ownerId: auth.session.sub,
      category: category as SupportTicket["category"],
      subject,
      message,
      ...(contactEmail ? { contactEmail } : {}),
      forwardedTo: getForwardEmailAddress(),
      createdAt: new Date().toISOString(),
    };

    const mailResult = await forwardSupportEmail(baseTicket);
    const ticket: SupportTicket = {
      ...baseTicket,
      emailStatus: mailResult.channel,
    };
    saveSupportTicket(ticket);

    return NextResponse.json(
      {
        ticket,
        forwardedTo: mailResult.to,
        emailDelivered: mailResult.delivered,
      },
      { status: 201 }
    );
  } catch (err) {
    return safeApiError(err);
  }
}
