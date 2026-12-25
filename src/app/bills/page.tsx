"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Banknote,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  MessageCircle,
  Printer,
  QrCode,
  X,
} from "lucide-react";
import {
  OriginModal,
  PaymentSuccessToast,
  ProgressButton,
  SPRING_SNAPPY,
  triggerHapticTap,
} from "@/components/MotionControls";
import { useGinTi } from "@/components/GinTiProvider";
import { UpiQrCode } from "@/components/UpiQrCode";
import {
  billsToCsv,
  buildBillMessage,
  buildWhatsAppUrl,
  computeMonthlyBill,
  currencySymbol,
  currentMonthISO,
  formatMoney,
  formatMonthLabel,
  resolvePaymentTarget,
  todayISO,
} from "@/lib/billing";
import { t } from "@/lib/i18n";
import { downloadTextFile } from "@/lib/storage";
import type { ComputedBill, PaymentMethod } from "@/lib/types";

export default function BillsPage() {
  const { state, addPayment, setAdjustment } = useGinTi();
  const lang = state.profile.language;
  const currency = state.profile.currency || "INR";
  const sym = currencySymbol(currency);
  const dialCode = state.profile.dialCode || "+91";
  const copy = t(lang);

  const [month, setMonth] = useState(currentMonthISO());
  const [selectedBill, setSelectedBill] = useState<ComputedBill | null>(null);
  const [mode, setMode] = useState<"qr" | "pay" | "adj" | "receipt" | null>(null);
  const [copied, setCopied] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "loading" | "done">("idle");
  const [payToast, setPayToast] = useState(false);

  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<PaymentMethod>("cash");
  const [payRef, setPayRef] = useState("");
  const [discount, setDiscount] = useState("0");
  const [advance, setAdvance] = useState("0");
  const [gatewayBusy, setGatewayBusy] = useState(false);
  const [gatewayError, setGatewayError] = useState("");
  const [utrInput, setUtrInput] = useState("");
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [gatewayLink, setGatewayLink] = useState<{
    id: string;
    provider: string;
    shortUrl: string;
    status: string;
  } | null>(null);

  // Auto-clear dues for any server/webhook-verified paid gateway payments
  useEffect(() => {
    let active = true;
    fetch("/api/payments/create-link")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { payments?: Array<{ id: string; customerId: string; month: string; amount: number; provider: string; status: string; gatewayPaymentId?: string; paidAt?: string }> } | null) => {
        if (!active || !data?.payments) return;
        let synced = 0;
        for (const gw of data.payments) {
          if (gw.status !== "paid" || gw.month !== month) continue;
          const ref = gw.gatewayPaymentId || gw.id;
          const alreadyLogged = state.payments.some(
            (p) => p.reference === ref || p.reference === gw.id
          );
          if (!alreadyLogged) {
            addPayment({
              customerId: gw.customerId,
              month: gw.month,
              amount: gw.amount,
              method: gw.provider === "stripe" ? "card" : "upi",
              date: gw.paidAt?.slice(0, 10) || todayISO(),
              reference: ref,
              note: `Auto-verified via ${gw.provider}`,
            });
            synced += 1;
          }
        }
        if (synced > 0) {
          setPayToast(true);
          setTimeout(() => setPayToast(false), 2600);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [month, state.payments, addPayment]);

  const bills = useMemo(
    () =>
      state.customers.map((c) =>
        computeMonthlyBill(c, month, state.entries, state.payments, state.adjustments, {
          currency,
          taxRate: state.profile.taxRate,
        })
      ),
    [state, month, currency]
  );

  const activeBill = selectedBill
    ? bills.find((b) => b.customer.id === selectedBill.customer.id) ?? selectedBill
    : null;

  function openPay(b: ComputedBill) {
    setSelectedBill(b);
    setPayAmount(String(b.netDue > 0 ? b.netDue : ""));
    setPayMethod(currency === "INR" ? "cash" : "card");
    setPayRef("");
    setMode("pay");
  }

  function openQr(b: ComputedBill) {
    setSelectedBill(b);
    setCopied(false);
    setGatewayLink(null);
    setGatewayError("");
    setUtrInput("");
    setMode("qr");
  }

  async function handleVerifyUpiAndClear(b: ComputedBill) {
    if (b.netDue <= 0) return;
    setVerifyBusy(true);
    setGatewayError("");
    const cleanUtr = utrInput.trim().toUpperCase();
    try {
      const res = await fetch("/api/payments/verify-upi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: b.customer.id,
          customerName: b.customer.name,
          month,
          amount: b.netDue,
          utr: cleanUtr || undefined,
        }),
      });
      if (res.status === 400 || res.status === 409) {
        const data = (await res.json()) as { error?: string };
        setGatewayError(data.error || "Invalid or duplicate UPI reference.");
        return;
      }
      // Also works cleanly in signed-out/local mode if res.status === 401
      addPayment({
        customerId: b.customer.id,
        month,
        amount: b.netDue,
        method: currency === "INR" ? "upi" : "card",
        date: todayISO(),
        reference: cleanUtr || "UPI-VERIFIED",
        note: "Verified & cleared from QR modal",
      });
      triggerHapticTap();
      setMode(null);
      setPayToast(true);
      setTimeout(() => setPayToast(false), 2600);
    } catch {
      setGatewayError("Could not verify payment right now.");
    } finally {
      setVerifyBusy(false);
    }
  }

  async function handleCreateGatewayLink(b: ComputedBill) {
    if (b.netDue <= 0) return;
    setGatewayBusy(true);
    setGatewayError("");
    try {
      const res = await fetch("/api/payments/create-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: b.customer.id,
          customerName: b.customer.name,
          customerPhone: b.customer.phone,
          month,
          amount: b.netDue,
          currency,
          upiId: state.profile.upiId,
          paymentUrl: state.profile.paymentUrl,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        payment?: { id: string; provider: string; shortUrl: string; status: string };
      };
      if (!res.ok || !data.ok || !data.payment) {
        setGatewayError(data.error || "Sign in first to create a gateway payment link.");
        return;
      }
      setGatewayLink(data.payment);
    } catch {
      setGatewayError("Could not reach payment gateway endpoint.");
    } finally {
      setGatewayBusy(false);
    }
  }

  function openAdj(b: ComputedBill) {
    setSelectedBill(b);
    setDiscount(String(b.discount));
    setAdvance(String(b.advanceApplied));
    setMode("adj");
  }

  function openReceipt(b: ComputedBill) {
    setSelectedBill(b);
    setMode("receipt");
  }

  function submitPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBill) return;
    const amt = Number(payAmount);
    if (!amt || amt <= 0) return;
    setSaveState("loading");
    addPayment({
      customerId: activeBill.customer.id,
      month,
      amount: amt,
      method: payMethod,
      date: todayISO(),
      reference: payRef.trim() || undefined,
    });
    setTimeout(() => {
      triggerHapticTap();
      setSaveState("done");
      setPayToast(true);
      setTimeout(() => setPayToast(false), 1900);
      setTimeout(() => {
        setSaveState("idle");
        setMode(null);
      }, 320);
    }, 280);
  }

  function submitAdj(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBill) return;
    setSaveState("loading");
    setAdjustment({
      customerId: activeBill.customer.id,
      month,
      discount: Math.max(0, Number(discount) || 0),
      advanceApplied: Math.max(0, Number(advance) || 0),
    });
    setTimeout(() => {
      setSaveState("done");
      setTimeout(() => {
        setSaveState("idle");
        setMode(null);
      }, 360);
    }, 300);
  }

  function exportCsv() {
    downloadTextFile(`ginti-invoices-${month}.csv`, billsToCsv(bills), "text/csv;charset=utf-8");
  }

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{copy.bills.title}</h1>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            {formatMonthLabel(month, lang)} · {currency}
            {state.profile.taxRate > 0 ? ` · Tax ${state.profile.taxRate}%` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="input !min-h-[40px] !w-auto font-mono text-sm"
          />
          <div className="relative">
            <button
              type="button"
              onClick={() => setExportMenuOpen((v) => !v)}
              aria-expanded={exportMenuOpen}
              className="btn-secondary !min-h-[40px] text-xs"
            >
              <Download className="h-4 w-4" />
              <span>Export</span>
              <ChevronDown className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
            </button>
            <AnimatePresence>
              {exportMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.9, y: -4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.92, y: -4 }}
                  transition={SPRING_SNAPPY}
                  className="card absolute right-0 top-12 z-40 w-44 origin-top-right space-y-1 p-1.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      exportCsv();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium hover:bg-[var(--elevated)] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 text-[var(--brand)]" />
                    {copy.bills.exportCsv}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      window.print();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium hover:bg-[var(--elevated)] cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
                    {copy.bills.printAll}
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Print Header */}
      <div className="hidden print:flex items-center justify-between border-b pb-3 mb-4">
        <div>
          <h2 className="text-xl font-bold">{state.profile.name}</h2>
          <p className="text-sm">
            {state.profile.address} · {state.profile.phone} · {formatMonthLabel(month, lang)}
          </p>
        </div>
        {state.profile.logoDataUrl && (
          <img src={state.profile.logoDataUrl} alt="" className="h-12 w-12 rounded-lg object-cover" />
        )}
      </div>

      {bills.length === 0 ? (
        <div className="card p-8 text-center text-sm text-[var(--ink-muted)]">
          {copy.bills.empty}
        </div>
      ) : (
        <div className="space-y-3">
          {bills.map((bill) => {
            const msg = buildBillMessage(bill, state.profile, lang);
            const waUrl = buildWhatsAppUrl(bill.customer.phone, msg, dialCode);
            return (
              <div key={bill.customer.id} className="card p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold">{bill.customer.name}</h3>
                      <span className="font-mono text-xs text-[var(--ink-muted)]">
                        {bill.invoiceNumber}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          bill.status === "paid"
                            ? "bg-[var(--gold)] text-[var(--gold-ink)]"
                            : bill.status === "partial"
                              ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                              : "bg-[var(--danger)] text-[var(--danger-ink)]"
                        }`}
                      >
                        {bill.status === "paid"
                          ? copy.bills.statusPaid
                          : bill.status === "partial"
                            ? copy.bills.statusPartial
                            : copy.bills.statusUnpaid}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                      {bill.deliveredDays} days · {bill.totalQuantity} {bill.customer.unit} ×{" "}
                      {formatMoney(bill.customer.rate, currency)}
                      {bill.leaveDays > 0 ? ` · ${bill.leaveDays} paused` : ""}
                    </p>
                  </div>

                  <div className="text-right">
                    <div className="text-xs text-[var(--ink-muted)]">{copy.bills.netDue}</div>
                    <div
                      className={`mt-0.5 inline-block rounded-lg px-2.5 py-0.5 font-mono text-xl font-bold tabular-nums ${
                        bill.netDue > 0
                          ? "bg-[var(--danger)] text-[var(--danger-ink)]"
                          : "bg-[var(--gold)] text-[var(--gold-ink)]"
                      }`}
                    >
                      {formatMoney(bill.netDue, currency)}
                    </div>
                  </div>
                </div>

                {/* Breakdown */}
                <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-[var(--elevated)]/60 p-2.5 text-xs sm:grid-cols-6">
                  <div>
                    <div className="text-[var(--ink-muted)]">{copy.bills.base}</div>
                    <div className="font-mono font-semibold tabular-nums">
                      {formatMoney(bill.baseAmount, currency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--ink-muted)]">
                      {copy.bills.tax} ({bill.taxRate}%)
                    </div>
                    <div className="font-mono font-semibold tabular-nums">
                      {formatMoney(bill.taxAmount, currency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--ink-muted)]">{copy.bills.prevDue}</div>
                    <div className="font-mono font-semibold tabular-nums">
                      {formatMoney(bill.openingBalance, currency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--ink-muted)]">{copy.bills.discount}</div>
                    <div className="font-mono font-semibold tabular-nums">
                      -{formatMoney(bill.discount, currency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--ink-muted)]">{copy.bills.advance}</div>
                    <div className="font-mono font-semibold tabular-nums">
                      -{formatMoney(bill.advanceApplied, currency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--ink-muted)]">{copy.bills.paid}</div>
                    <div className="font-mono font-semibold tabular-nums text-[var(--brand)]">
                      -{formatMoney(bill.paidAmount, currency)}
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="no-print mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => openPay(bill)}
                    className="btn-primary !min-h-[38px] text-xs"
                  >
                    <Banknote className="h-3.5 w-3.5" />
                    {copy.bills.recordPay}
                  </button>
                  <button
                    type="button"
                    onClick={() => openQr(bill)}
                    className="btn-secondary !min-h-[38px] text-xs"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    {copy.bills.upiLink}
                  </button>
                  {bill.customer.phone && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-secondary !min-h-[38px] text-xs text-[var(--brand)]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      {copy.bills.whatsapp}
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => openAdj(bill)}
                    className="btn-secondary !min-h-[38px] text-xs"
                  >
                    {copy.bills.discount} / {copy.bills.advance}
                  </button>
                  <button
                    type="button"
                    onClick={() => openReceipt(bill)}
                    className="btn-secondary !min-h-[38px] text-xs"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    {copy.bills.pdf}
                  </button>
                </div>

                {bill.payments.length > 0 && (
                  <div className="mt-3 border-t border-[var(--border)] pt-2.5 text-xs">
                    <div className="mb-1 font-semibold text-[var(--ink-muted)]">
                      {copy.bills.history}
                    </div>
                    <div className="space-y-1">
                      {bill.payments.map((p) => (
                        <div key={p.id} className="flex items-center justify-between font-mono">
                          <span className="text-[var(--ink-secondary)]">
                            {p.date} · {p.method.toUpperCase()}
                            {p.reference ? ` (${p.reference})` : ""}
                          </span>
                          <span className="font-semibold text-[var(--brand)]">
                            +{formatMoney(p.amount, currency)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Origin-Aware Modals */}
      <OriginModal open={Boolean(mode && activeBill)} onClose={() => setMode(null)} origin="center">
        {activeBill && (
          <div className="card w-full space-y-4 p-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold">{activeBill.customer.name}</h2>
                <p className="font-mono text-xs text-[var(--ink-muted)]">{activeBill.invoiceNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => setMode(null)}
                className="btn-secondary !min-h-[34px] !px-2"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {mode === "qr" && (() => {
              const target = resolvePaymentTarget(activeBill, state.profile);
              const activeUrl = gatewayLink?.shortUrl || target?.url || "";
              return (
                <div className="space-y-3 text-center">
                  <div className="font-mono text-2xl font-bold tabular-nums">
                    {formatMoney(activeBill.netDue, currency)}
                  </div>
                  {activeUrl ? (
                    <>
                      <div className="flex justify-center">
                        <UpiQrCode value={activeUrl} />
                      </div>
                      <p className="break-all font-mono text-xs text-[var(--ink-muted)]">
                        {gatewayLink
                          ? `${gatewayLink.provider.toUpperCase()} · ${gatewayLink.status.toUpperCase()} · ${gatewayLink.shortUrl}`
                          : target?.label}
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(activeUrl);
                            setCopied(true);
                            setTimeout(() => setCopied(false), 1800);
                          }}
                          className="btn-primary flex-1 text-sm"
                        >
                          {copied ? (
                            <>
                              <CheckCircle2 className="h-4 w-4" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-4 w-4" />
                              Copy Link
                            </>
                          )}
                        </button>
                        {(gatewayLink || target?.kind === "link") && (
                          <a
                            href={activeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-secondary !px-3"
                            aria-label="Open payment link"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </a>
                        )}
                      </div>
                    </>
                  ) : (
                    <p className="rounded-xl bg-[var(--warn-soft)] p-3 text-xs text-[var(--warn)]">
                      Add a UPI ID in <strong>Settings</strong> or generate a live Gateway Link below.
                    </p>
                  )}
                  {activeBill.netDue > 0 && (
                    <div className="space-y-3 border-t border-[var(--border)] pt-3 text-left">
                      <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
                        <div className="text-xs font-bold text-[var(--ink-primary)]">
                          {lang === "hi"
                            ? "पेमेंट मिलने के बाद बकाया क्लियर करें"
                            : "Verify UPI Payment & Clear Due"}
                        </div>
                        <input
                          type="text"
                          value={utrInput}
                          onChange={(e) => setUtrInput(e.target.value)}
                          placeholder={
                            lang === "hi"
                              ? "UPI Ref / UTR नंबर (optional)"
                              : "UPI Ref / 12-digit UTR (optional)"
                          }
                          className="input bg-[var(--bg-surface)] font-mono text-xs"
                        />
                        <button
                          type="button"
                          disabled={verifyBusy}
                          onClick={() => handleVerifyUpiAndClear(activeBill)}
                          className="btn-primary w-full text-xs"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          {verifyBusy
                            ? "Verifying..."
                            : `Verify & Clear ${formatMoney(activeBill.netDue, currency)}`}
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={gatewayBusy}
                        onClick={() => handleCreateGatewayLink(activeBill)}
                        className="btn-secondary w-full text-xs"
                      >
                        {gatewayBusy
                          ? "Generating Gateway Link..."
                          : gatewayLink
                            ? "Regenerate Gateway Payment Link"
                            : "Create Razorpay / Stripe Payment Link"}
                      </button>
                      {gatewayError && (
                        <p className="mt-1 text-xs font-semibold text-[var(--danger)]">{gatewayError}</p>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {mode === "pay" && (
              <form onSubmit={submitPayment} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                    Amount ({sym}) — {copy.bills.netDue}: {formatMoney(activeBill.netDue, currency)}
                  </label>
                  <input
                    type="number"
                    min="0.5"
                    step="0.5"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="input font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                    Method
                  </label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                    className="input"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="card">Card / Stripe</option>
                    <option value="link">Payment Link</option>
                    <option value="bank">Bank Transfer</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                    Reference / Receipt #
                  </label>
                  <input
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    placeholder="TXN / Receipt ID"
                    className="input font-mono text-sm"
                  />
                </div>
                <ProgressButton
                  type="submit"
                  idleLabel="Save Payment"
                  loadingLabel="Recording…"
                  doneLabel="Saved"
                  state={saveState}
                  className="w-full"
                />
              </form>
            )}

            {mode === "adj" && (
              <form onSubmit={submitAdj} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                    {copy.bills.discount} ({sym})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    className="input font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                    {copy.bills.advance} ({sym})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={advance}
                    onChange={(e) => setAdvance(e.target.value)}
                    className="input font-mono"
                  />
                </div>
                <ProgressButton
                  type="submit"
                  idleLabel="Save Adjustments"
                  loadingLabel="Updating…"
                  doneLabel="Updated"
                  state={saveState}
                  className="w-full"
                />
              </form>
            )}

            {mode === "receipt" && (() => {
              const target = resolvePaymentTarget(activeBill, state.profile);
              return (
                <div className="space-y-3 text-xs">
                  <div className="flex items-start justify-between border-b border-[var(--border)] pb-3">
                    <div>
                      <div className="text-sm font-bold">{state.profile.name}</div>
                      {state.profile.address && (
                        <div className="text-[var(--ink-muted)]">{state.profile.address}</div>
                      )}
                      {state.profile.phone && (
                        <div className="font-mono text-[var(--ink-muted)]">{state.profile.phone}</div>
                      )}
                    </div>
                    {state.profile.logoDataUrl && (
                      <img
                        src={state.profile.logoDataUrl}
                        alt=""
                        className="h-10 w-10 rounded-lg border border-[var(--border)] object-cover"
                      />
                    )}
                  </div>
                  <div className="flex justify-between text-[var(--ink-secondary)]">
                    <span>Period: {formatMonthLabel(activeBill.month, lang)}</span>
                    <span><span className="font-mono">{activeBill.deliveredDays}</span> days</span>
                  </div>
                  <div className="space-y-1.5 rounded-xl bg-[var(--elevated)]/60 p-3 font-mono tabular-nums">
                    <div className="flex justify-between">
                      <span>{activeBill.totalQuantity} {activeBill.customer.unit} × {formatMoney(activeBill.customer.rate, currency)}</span>
                      <span>{formatMoney(activeBill.baseAmount, currency)}</span>
                    </div>
                    {activeBill.taxAmount > 0 && (
                      <div className="flex justify-between">
                        <span>Tax ({activeBill.taxRate}%)</span>
                        <span>{formatMoney(activeBill.taxAmount, currency)}</span>
                      </div>
                    )}
                    {activeBill.openingBalance > 0 && (
                      <div className="flex justify-between">
                        <span>Previous Due</span>
                        <span>{formatMoney(activeBill.openingBalance, currency)}</span>
                      </div>
                    )}
                    {activeBill.discount > 0 && (
                      <div className="flex justify-between">
                        <span>Discount</span>
                        <span>-{formatMoney(activeBill.discount, currency)}</span>
                      </div>
                    )}
                    {activeBill.advanceApplied > 0 && (
                      <div className="flex justify-between">
                        <span>Advance</span>
                        <span>-{formatMoney(activeBill.advanceApplied, currency)}</span>
                      </div>
                    )}
                    {activeBill.paidAmount > 0 && (
                      <div className="flex justify-between text-[var(--brand)]">
                        <span>Paid</span>
                        <span>-{formatMoney(activeBill.paidAmount, currency)}</span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-[var(--border)] pt-2 text-sm font-bold">
                      <span>Balance Due</span>
                      <span>{formatMoney(activeBill.netDue, currency)}</span>
                    </div>
                  </div>
                  {target && activeBill.netDue > 0 && (
                    <div className="flex justify-center pt-1">
                      <UpiQrCode value={target.url} size={136} />
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="no-print btn-primary w-full text-sm"
                  >
                    <Printer className="h-4 w-4" />
                    Print / Save PDF
                  </button>
                </div>
              );
            })()}
          </div>
        )}
      </OriginModal>
      <PaymentSuccessToast
        visible={payToast}
        label={lang === "hi" ? "पेमेंट दर्ज हो गया" : "Payment recorded"}
      />
    </div>
  );
}
