"use client";

import { useEffect, useState } from "react";
import { KeyRound, Lock, LogOut, RefreshCw, ShieldCheck } from "lucide-react";
import { ProgressButton } from "@/components/MotionControls";

interface AdminTicket {
  id: string;
  ownerId: string;
  category: string;
  subject: string;
  message: string;
  forwardedTo?: string;
  emailStatus?: string;
  createdAt: string;
}

export default function AdminPage() {
  const [checking, setChecking] = useState(true);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [tickets, setTickets] = useState<AdminTicket[]>([]);
  const [email, setEmail] = useState("anantkushwaha321@gmail.com");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [error, setError] = useState("");
  const [btnState, setBtnState] = useState<"idle" | "loading" | "done">("idle");
  const [relVersion, setRelVersion] = useState("1.0.1");
  const [relTitle, setRelTitle] = useState("GinTi Live Update");
  const [relNotes, setRelNotes] = useState("");
  const [relForce, setRelForce] = useState(false);
  const [relStatus, setRelStatus] = useState("");
  const [relBusy, setRelBusy] = useState(false);
  const [currentVersion, setCurrentVersion] = useState("1.0.0");

  useEffect(() => {
    fetch("/api/version", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.version) {
          setCurrentVersion(d.version);
          if (d.title) setRelTitle(d.title);
          if (d.notes) setRelNotes(d.notes);
        }
      })
      .catch(() => {});

    fetch("/api/admin/session")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.authenticated) {
          setAdminEmail(data.sub);
          fetch("/api/support")
            .then((sr) => (sr.ok ? sr.json() : null))
            .then((sd) => {
              if (sd?.tickets) setTickets(sd.tickets);
            })
            .catch(() => {});
        }
      })
      .catch(() => {})
      .finally(() => setChecking(false));
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBtnState("loading");
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, totpCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBtnState("idle");
        setError(data.error || "Sign-in failed.");
        return;
      }
      setBtnState("done");
      setAdminEmail(data.email);
      setPassword("");
      setTotpCode("");
    } catch {
      setBtnState("idle");
      setError("Network error while verifying admin session.");
    }
  }

  async function handleLogout() {
    await fetch("/api/admin/session", { method: "DELETE" });
    setAdminEmail(null);
    setBtnState("idle");
  }

  async function handlePublishUpdate(e: React.FormEvent) {
    e.preventDefault();
    setRelBusy(true);
    setRelStatus("");
    try {
      const res = await fetch("/api/version", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          version: relVersion.trim(),
          title: relTitle.trim(),
          notes: relNotes.trim(),
          forceRefresh: relForce,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; release?: { version: string } };
      if (!res.ok || !data.ok || !data.release) {
        setRelStatus(data.error || "Could not publish update.");
        return;
      }
      setCurrentVersion(data.release.version);
      setRelStatus(`Published live update v${data.release.version}. Active users will see the Update prompt automatically.`);
    } catch {
      setRelStatus("Network error while publishing update.");
    } finally {
      setRelBusy(false);
    }
  }

  if (checking) {
    return (
      <div className="max-w-lg space-y-4">
        <div className="skeleton-shimmer h-10 w-52 rounded-xl" />
        <div className="skeleton-shimmer h-56 rounded-2xl" />
      </div>
    );
  }

  if (adminEmail) {
    return (
      <div className="max-w-2xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Admin Security Console</h1>
            <p className="mt-1 text-xs text-[var(--ink-muted)]">
              Authenticated with password + TOTP second factor as {adminEmail}
            </p>
          </div>
          <button type="button" onClick={handleLogout} className="btn-secondary text-xs">
            <LogOut className="h-4 w-4" />
            End Admin Session
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[
            { k: "Headers", v: "CSP + HSTS + X-Frame-Options: DENY + nosniff active" },
            { k: "API Auth", v: "Signed HttpOnly cookies + server ownership verification" },
            { k: "Rate Limiter", v: "5 failed attempts lock for 15 minutes (429 Retry-After)" },
            { k: "Password & 2FA", v: "Salted scrypt hash + RFC 6238 6-digit TOTP enforced" },
            { k: "Uploads & XSS", v: "Magic-byte image signature + CSV formula + URL validation" },
            { k: "Database RLS", v: "Public/anon revoked; FORCE ROW LEVEL SECURITY in schema.sql" },
          ].map((item) => (
            <div key={item.k} className="card p-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--brand)]">
                <ShieldCheck className="h-4 w-4" />
                {item.k}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">{item.v}</p>
            </div>
          ))}
        </div>

        <div className="card space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold">Publish Live Site Update</h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Push an instant update prompt &amp; release note to all live GinTi users without downtime.
              </p>
            </div>
            <span className="rounded-lg bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-semibold">
              Live: v<span className="font-mono tabular-nums">{currentVersion}</span>
            </span>
          </div>
          <form onSubmit={handlePublishUpdate} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                  New Version
                </label>
                <input
                  value={relVersion}
                  onChange={(e) => setRelVersion(e.target.value)}
                  placeholder="1.0.1"
                  required
                  className="input font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                  Release Title
                </label>
                <input
                  value={relTitle}
                  onChange={(e) => setRelTitle(e.target.value)}
                  placeholder="New features & fixes"
                  required
                  className="input text-xs"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Release Notes / Live Notice
              </label>
              <input
                value={relNotes}
                onChange={(e) => setRelNotes(e.target.value)}
                placeholder="Instant UPI due-clearing and faster bill export"
                className="input text-xs"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
              <input
                type="checkbox"
                checked={relForce}
                onChange={(e) => setRelForce(e.target.checked)}
              />
              Require refresh (hide dismiss button)
            </label>
            {relStatus && (
              <p className="text-xs font-semibold text-[var(--brand)]">{relStatus}</p>
            )}
            <button type="submit" disabled={relBusy} className="btn-primary text-xs">
              <RefreshCw className="h-3.5 w-3.5" />
              {relBusy ? "Publishing..." : "Publish Live Update"}
            </button>
          </form>
        </div>

        <div className="card space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-bold">Complaints &amp; Queries Inbox</h2>
              <p className="text-xs text-[var(--ink-muted)]" style={{ overflowWrap: "break-word" }}>
                Routed to anantkushwaha321@gmail.com
              </p>
            </div>
            <span className="text-xs text-[var(--ink-muted)]">
              <span className="font-mono tabular-nums">{tickets.length}</span> tickets
            </span>
          </div>
          {tickets.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)]">No support complaints recorded yet.</p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {tickets.map((tkt) => (
                <div key={tkt.id} className="py-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                    <span>[{tkt.category}] {tkt.subject}</span>
                    <span className="font-mono text-[var(--ink-muted)]">{tkt.ownerId}</span>
                  </div>
                  <p className="mt-1 text-[var(--ink-secondary)]">{tkt.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-md space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Admin 2FA Sign-In</h1>
        <p className="mt-1 text-xs text-[var(--ink-secondary)]">
          Requires server-configured credentials in <code>.env</code> (salted scrypt hash + 6-digit TOTP authenticator code).
        </p>
      </div>

      <form onSubmit={handleLogin} className="card space-y-4 p-5">
        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
            Admin Email
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="input"
          />
        </div>
        <div>
          <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
            <Lock className="h-3.5 w-3.5" />
            Password
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="input"
          />
        </div>
        <div>
          <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
            <KeyRound className="h-3.5 w-3.5" />
            2FA Code (6-digit TOTP)
          </label>
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={totpCode}
            onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="000000"
            required
            className="input text-center font-mono text-lg tracking-[0.3em]"
          />
        </div>
        {error && <p className="text-xs font-medium text-[var(--danger)]">{error}</p>}
        <ProgressButton
          type="submit"
          idleLabel="Verify Password & 2FA"
          loadingLabel="Verifying…"
          doneLabel="Verified"
          state={btnState}
          className="w-full"
        />
      </form>
    </div>
  );
}
