import fs from "node:fs";
import path from "node:path";
import nodemailer from "nodemailer";

export const DEFAULT_SUPPORT_EMAIL = "anantkushwaha321@gmail.com";

export interface SupportTicket {
  id: string;
  ownerId: string;
  category: "bug" | "billing" | "feature" | "complaint";
  subject: string;
  message: string;
  contactEmail?: string;
  forwardedTo: string;
  emailStatus: "sent-resend" | "sent-smtp" | "inbox-stored";
  createdAt: string;
}

const DATA_DIR = path.join(process.cwd(), ".ginti-data");
const TICKETS_FILE = path.join(DATA_DIR, "support-tickets.json");

const g = globalThis as typeof globalThis & {
  __gintiTickets?: SupportTicket[];
  __gintiTicketsLoaded?: boolean;
};

function getTicketCache(): SupportTicket[] {
  if (!g.__gintiTickets) {
    g.__gintiTickets = [];
  }
  if (!g.__gintiTicketsLoaded) {
    g.__gintiTicketsLoaded = true;
    try {
      if (fs.existsSync(TICKETS_FILE)) {
        const raw = fs.readFileSync(TICKETS_FILE, "utf8");
        const parsed = JSON.parse(raw) as SupportTicket[];
        if (Array.isArray(parsed)) {
          g.__gintiTickets = parsed;
        }
      }
    } catch {
      // Fallback cleanly to memory in read-only runtimes
    }
  }
  return g.__gintiTickets;
}

function flushTickets(list: SupportTicket[]): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(TICKETS_FILE, JSON.stringify(list.slice(0, 500), null, 2), "utf8");
  } catch {
    // Ignore read-only FS errors
  }
}

export function listSupportTickets(): SupportTicket[] {
  return getTicketCache();
}

export function saveSupportTicket(ticket: SupportTicket): void {
  const list = getTicketCache();
  list.unshift(ticket);
  flushTickets(list);
}

export function getForwardEmailAddress(): string {
  return (process.env.SUPPORT_FORWARD_EMAIL || DEFAULT_SUPPORT_EMAIL).trim();
}

export interface SendAppEmailInput {
  to: string;
  subject: string;
  text: string;
  html: string;
  fromName?: string;
  fromEmail?: string;
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpPass?: string;
  fetchImpl?: typeof fetch;
}

export async function sendAppEmail(
  input: SendAppEmailInput
): Promise<{
  delivered: boolean;
  channel: "sent-resend" | "sent-smtp" | "not-configured";
  to: string;
  errorDetail?: string;
}> {
  const to = input.to.trim();
  const fetchImpl = input.fetchImpl ?? globalThis.fetch;
  const fromName = input.fromName?.trim() || "GinTi";
  let lastError = "";

  // Provider 1: Resend HTTPS API
  const resendKey = (process.env.RESEND_API_KEY || "").trim();
  if (resendKey) {
    try {
      const rawFrom = input.fromEmail?.trim();
      const fromHeader = rawFrom
        ? rawFrom.includes("<")
          ? rawFrom
          : `${fromName} <${rawFrom}>`
        : process.env.RESEND_FROM_EMAIL?.trim() || `${fromName} <onboarding@resend.dev>`;
      const res = await fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${resendKey}`,
        },
        body: JSON.stringify({
          from: fromHeader,
          to: [to],
          subject: input.subject,
          text: input.text,
          html: input.html,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        return { delivered: true, channel: "sent-resend", to };
      }
      try {
        const errJson = (await res.json()) as { message?: string; name?: string };
        lastError = `Resend (${res.status}): ${errJson.message || errJson.name || "Request rejected"}`;
      } catch {
        lastError = `Resend (${res.status}) rejected email request.`;
      }
    } catch (e) {
      lastError = e instanceof Error ? e.message : "Resend network error";
    }
  }

  // Provider 2: Gmail / Custom SMTP via nodemailer (supports per-purpose overrides)
  const smtpUser = (input.smtpUser ?? process.env.SMTP_USER ?? "").trim();
  const smtpPass = (input.smtpPass ?? process.env.SMTP_PASS ?? "").trim();
  if (smtpUser && smtpPass) {
    try {
      const port = Number(input.smtpPort ?? process.env.SMTP_PORT ?? 465);
      const host = (input.smtpHost ?? process.env.SMTP_HOST ?? "smtp.gmail.com").trim();
      const rawSmtpFrom = input.fromEmail?.trim() || smtpUser;
      const smtpFrom = rawSmtpFrom.includes("<") ? rawSmtpFrom : `"${fromName}" <${rawSmtpFrom}>`;
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user: smtpUser, pass: smtpPass },
      });
      await transporter.sendMail({
        from: smtpFrom,
        to,
        subject: input.subject,
        text: input.text,
        html: input.html,
      });
      return { delivered: true, channel: "sent-smtp", to };
    } catch (e) {
      lastError = e instanceof Error ? e.message : "SMTP delivery failed";
    }
  }

  return { delivered: false, channel: "not-configured", to, ...(lastError ? { errorDetail: lastError } : {}) };
}

export async function forwardSupportEmail(
  ticket: Omit<SupportTicket, "emailStatus">,
  fetchImpl: typeof fetch = globalThis.fetch
): Promise<{ delivered: boolean; channel: SupportTicket["emailStatus"]; to: string }> {
  const to = getForwardEmailAddress();
  const subjectLine = `[GinTi ${ticket.category.toUpperCase()}] ${ticket.subject} (${ticket.id})`;
  const textBody = [
    `Ticket ID: ${ticket.id}`,
    `Category: ${ticket.category}`,
    `From User/Phone: ${ticket.ownerId}`,
    ticket.contactEmail ? `Contact Email: ${ticket.contactEmail}` : null,
    `Submitted At: ${ticket.createdAt}`,
    "",
    `Subject: ${ticket.subject}`,
    "",
    `Details:`,
    ticket.message,
  ]
    .filter(Boolean)
    .join("\n");

  const htmlBody = `
    <div style="font-family:Poppins,Arial,sans-serif;max-width:560px;padding:24px;background:#FFF8F1;color:#1F1B1A;border-radius:16px;border:1px solid #E2D6CC;">
      <h2 style="margin:0 0 12px;color:#E8552D;">GinTi Support / Complaint</h2>
      <p style="margin:4px 0;"><strong>Ticket ID:</strong> ${ticket.id}</p>
      <p style="margin:4px 0;"><strong>Category:</strong> ${ticket.category}</p>
      <p style="margin:4px 0;"><strong>User / Phone:</strong> ${ticket.ownerId}</p>
      ${ticket.contactEmail ? `<p style="margin:4px 0;"><strong>Reply Email:</strong> ${ticket.contactEmail}</p>` : ""}
      <p style="margin:4px 0;"><strong>Time:</strong> ${ticket.createdAt}</p>
      <hr style="margin:16px 0;border:0;border-top:1px solid #E2D6CC;" />
      <p style="margin:0 0 8px;"><strong>${ticket.subject}</strong></p>
      <p style="margin:0;white-space:pre-wrap;line-height:1.5;">${ticket.message}</p>
    </div>
  `.trim();

  const res = await sendAppEmail({
    to,
    subject: subjectLine,
    text: textBody,
    html: htmlBody,
    fromName: "GinTi Support",
    fromEmail: process.env.SUPPORT_FROM_EMAIL?.trim(),
    smtpHost: process.env.SUPPORT_SMTP_HOST?.trim(),
    smtpPort: process.env.SUPPORT_SMTP_PORT ? Number(process.env.SUPPORT_SMTP_PORT) : undefined,
    smtpUser: process.env.SUPPORT_SMTP_USER?.trim(),
    smtpPass: process.env.SUPPORT_SMTP_PASS?.trim(),
    fetchImpl,
  });

  return {
    delivered: res.delivered,
    channel: res.channel === "not-configured" ? "inbox-stored" : res.channel,
    to: res.to,
  };
}
