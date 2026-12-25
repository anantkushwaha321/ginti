"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LifeBuoy, Mail, ShieldCheck } from "lucide-react";
import { ProgressButton } from "@/components/MotionControls";
import { useGinTi } from "@/components/GinTiProvider";

const OWNER_SUPPORT_EMAIL = "anantkushwaha321@gmail.com";

interface TicketItem {
  id: string;
  category: string;
  subject: string;
  message: string;
  forwardedTo?: string;
  emailStatus?: string;
  createdAt: string;
}

export default function SupportPage() {
  const { state } = useGinTi();
  const lang = state.profile.language;

  const [category, setCategory] = useState("bug");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [err, setErr] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [btnState, setBtnState] = useState<"idle" | "loading" | "done">("idle");

  useEffect(() => {
    fetch("/api/support")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.tickets) setTickets(d.tickets);
      })
      .catch(() => {});
  }, []);

  async function submitTicket(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setStatusMsg("");
    setBtnState("loading");
    try {
      const res = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, subject, message, contactEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBtnState("idle");
        setErr(
          res.status === 401
            ? `Please sign in to log a tracked ticket, or email directly to ${OWNER_SUPPORT_EMAIL}.`
            : data.error || "Could not submit ticket."
        );
        return;
      }
      setTickets((prev) => [data.ticket, ...prev]);
      setStatusMsg(
        data.emailDelivered
          ? `Ticket ${data.ticket.id} emailed directly to ${data.forwardedTo}.`
          : `Ticket ${data.ticket.id} saved for ${data.forwardedTo} (configure SMTP/Resend in .env for instant mail dispatch).`
      );
      setSubject("");
      setMessage("");
      setContactEmail("");
      setBtnState("done");
      setTimeout(() => setBtnState("idle"), 1600);
    } catch {
      setBtnState("idle");
      setErr("Network error submitting support ticket.");
    }
  }

  const mailtoDirect = `mailto:${OWNER_SUPPORT_EMAIL}?subject=${encodeURIComponent(
    subject ? `[GinTi ${category}] ${subject}` : "[GinTi Support] Complaint / Query"
  )}&body=${encodeURIComponent(message || "")}`;

  return (
    <div className="max-w-2xl space-y-5 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          {lang === "hi" ? "सहायता, शिकायत और प्राइवेसी" : "Help, Complaints & Privacy"}
        </h1>
        <p className="mt-1 text-xs text-[var(--ink-muted)]">
          {lang === "hi"
            ? `सारी शिकायतें और सवाल ${OWNER_SUPPORT_EMAIL} पर भेजे जाते हैं।`
            : `All complaints and queries are routed to ${OWNER_SUPPORT_EMAIL}.`}
        </p>
      </div>

      <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-2.5 text-xs">
          <Mail className="h-4 w-4 text-[var(--brand)]" />
          <span>
            Direct Support Email:{" "}
            <strong className="font-mono">{OWNER_SUPPORT_EMAIL}</strong>
          </span>
        </div>
        <div className="flex items-center gap-2">
          {!state.session && (
            <Link href="/login" className="btn-secondary !min-h-[36px] text-xs">
              Login
            </Link>
          )}
          <a href={mailtoDirect} className="btn-secondary !min-h-[36px] text-xs">
            Open Email App
          </a>
        </div>
      </div>

      <form onSubmit={submitTicket} className="card space-y-3.5 p-5">
        <div className="flex items-center gap-2 text-sm font-bold">
          <LifeBuoy className="h-4 w-4 text-[var(--brand)]" />
          <span>{lang === "hi" ? "सपोर्ट या शिकायत भेजें" : "Submit Support Ticket"}</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="input"
            >
              <option value="bug">Bug / Technical Issue</option>
              <option value="billing">Billing / Payment Help</option>
              <option value="complaint">Complaint</option>
              <option value="feature">Feature Request</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
              Your Reply Email (optional)
            </label>
            <input
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="you@example.com"
              className="input"
            />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
            Subject
          </label>
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Short summary"
            required
            className="input"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
            Details
          </label>
          <textarea
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Describe what happened..."
            required
            className="input !h-auto py-2.5"
          />
        </div>
        {err && <p className="text-xs font-medium text-[var(--danger)]">{err}</p>}
        {statusMsg && (
          <p className="rounded-xl bg-[var(--gold-soft)] px-3 py-2 text-xs font-semibold text-[var(--ink)]">
            {statusMsg}
          </p>
        )}
        <ProgressButton
          type="submit"
          idleLabel={lang === "hi" ? "टिकट भेजें" : "Submit Ticket"}
          loadingLabel="Sending…"
          doneLabel="Submitted"
          state={btnState}
          className="text-sm"
        />
      </form>

      {tickets.length > 0 && (
        <div className="card space-y-2 p-5">
          <h2 className="text-sm font-bold">Your Recent Tickets</h2>
          <div className="divide-y divide-[var(--border)]">
            {tickets.map((tkt) => (
              <div key={tkt.id} className="py-2.5 text-xs">
                <div className="flex items-center justify-between font-semibold">
                  <span>{tkt.subject}</span>
                  <span className="font-mono text-[var(--ink-muted)]">{tkt.id}</span>
                </div>
                <p className="mt-1 text-[var(--ink-secondary)]">{tkt.message}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card space-y-2.5 p-5">
        <div className="flex items-center gap-2 text-sm font-bold">
          <ShieldCheck className="h-4 w-4 text-[var(--brand)]" />
          <span>Privacy Policy &amp; Data Ownership</span>
        </div>
        <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
          1. All customer lists, daily entries, business logos, and invoices stay on your device
          unless you enable encrypted cloud sync with your own database keys.
        </p>
        <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
          2. Zero tracking ads, zero third-party data resale, and 1-click JSON export or full
          account deletion inside Settings.
        </p>
      </div>
    </div>
  );
}
