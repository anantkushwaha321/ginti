import { isSafeHttpUrl, sanitizeCsvCell } from "./validation";
import {
  CURRENCIES,
  type BillAdjustment,
  type BusinessProfile,
  type ComputedBill,
  type CurrencyCode,
  type Customer,
  type DailyEntry,
  type Lang,
  type PaymentRecord,
} from "./types";

export function todayISO(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function currentMonthISO(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function shiftDateISO(dateIso: string, deltaDays: number): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return todayISO(dt);
}

export function formatMoney(amount: number, currency: CurrencyCode = "INR"): string {
  const cfg = CURRENCIES[currency] ?? CURRENCIES.INR;
  const rounded = Math.round(amount * 100) / 100;
  return new Intl.NumberFormat(cfg.locale, {
    style: "currency",
    currency,
    maximumFractionDigits: rounded % 1 === 0 ? 0 : 2,
  }).format(rounded);
}

export function currencySymbol(currency: CurrencyCode = "INR"): string {
  return CURRENCIES[currency]?.symbol ?? "₹";
}

export function formatMonthLabel(monthIso: string, lang: Lang): string {
  const [y, m] = monthIso.split("-").map(Number);
  const dt = new Date(y || 2026, (m || 1) - 1, 1);
  return new Intl.DateTimeFormat(lang === "hi" ? "hi-IN" : "en-US", {
    month: "long",
    year: "numeric",
  }).format(dt);
}

export function buildInvoiceNumber(customerId: string, month: string): string {
  const ym = month.replace("-", "");
  const suffix = customerId.replace(/[^a-zA-Z0-9]/g, "").slice(-4).toUpperCase().padStart(4, "0");
  return `INV-${ym}-${suffix}`;
}

export function computeMonthlyBill(
  customer: Customer,
  month: string,
  entries: DailyEntry[],
  payments: PaymentRecord[],
  adjustments: BillAdjustment[],
  options?: { currency?: CurrencyCode; taxRate?: number }
): ComputedBill {
  const currency = options?.currency ?? "INR";
  const taxRate = Math.max(0, options?.taxRate ?? 0);

  const monthEntries = entries.filter(
    (e) => e.customerId === customer.id && e.date.startsWith(month)
  );
  const deliveredEntries = monthEntries.filter((e) => e.status === "delivered");
  const leaveDays = monthEntries.filter((e) => e.status === "leave").length;
  const totalQuantity =
    Math.round(deliveredEntries.reduce((sum, e) => sum + e.quantity, 0) * 100) / 100;
  const baseAmount = Math.round(totalQuantity * customer.rate * 100) / 100;

  const adj = adjustments.find((a) => a.customerId === customer.id && a.month === month);
  const discount = Math.max(0, adj?.discount ?? 0);
  const advanceApplied = Math.max(0, adj?.advanceApplied ?? 0);
  const openingBalance = Math.max(0, customer.openingBalance || 0);

  const taxableBase = Math.max(0, baseAmount - discount);
  const taxAmount = taxRate > 0 ? Math.round((taxableBase * taxRate) / 100 * 100) / 100 : 0;

  const monthPayments = payments
    .filter((p) => p.customerId === customer.id && p.month === month)
    .sort((a, b) => b.date.localeCompare(a.date));
  const paidAmount =
    Math.round(monthPayments.reduce((sum, p) => sum + p.amount, 0) * 100) / 100;

  const grossTotal = Math.max(
    0,
    Math.round((baseAmount + taxAmount + openingBalance - discount - advanceApplied) * 100) / 100
  );
  const netDue = Math.max(0, Math.round((grossTotal - paidAmount) * 100) / 100);

  let status: ComputedBill["status"] = "unpaid";
  if (grossTotal === 0 || netDue === 0) status = "paid";
  else if (paidAmount > 0 || advanceApplied > 0) status = "partial";

  return {
    invoiceNumber: buildInvoiceNumber(customer.id, month),
    customer,
    month,
    currency,
    deliveredDays: deliveredEntries.length,
    leaveDays,
    totalQuantity,
    baseAmount,
    taxRate,
    taxAmount,
    openingBalance,
    discount,
    advanceApplied,
    grossTotal,
    paidAmount,
    netDue,
    status,
    payments: monthPayments,
  };
}

export function buildUpiLink(params: {
  upiId: string;
  businessName: string;
  amount: number;
  note: string;
}): string {
  const pa = params.upiId.trim();
  const pn = params.businessName.trim() || "GinTi Merchant";
  const am = Math.max(0, Math.round(params.amount * 100) / 100).toFixed(2);
  const tn = params.note.slice(0, 60);
  const q = new URLSearchParams({
    pa,
    pn,
    am,
    cu: "INR",
    tn,
  });
  return `upi://pay?${q.toString()}`;
}

export function resolvePaymentTarget(
  bill: ComputedBill,
  profile: BusinessProfile
): { kind: "upi" | "link"; url: string; label: string } | null {
  if (profile.currency === "INR" && profile.upiId.trim()) {
    return {
      kind: "upi",
      url: buildUpiLink({
        upiId: profile.upiId,
        businessName: profile.name,
        amount: bill.netDue,
        note: `${bill.invoiceNumber} ${bill.customer.name}`,
      }),
      label: profile.upiId.trim(),
    };
  }
  if (profile.paymentUrl.trim() && isSafeHttpUrl(profile.paymentUrl.trim())) {
    return {
      kind: "link",
      url: profile.paymentUrl.trim(),
      label: profile.paymentUrl.trim(),
    };
  }
  if (profile.upiId.trim()) {
    return {
      kind: "upi",
      url: buildUpiLink({
        upiId: profile.upiId,
        businessName: profile.name,
        amount: bill.netDue,
        note: `${bill.invoiceNumber} ${bill.customer.name}`,
      }),
      label: profile.upiId.trim(),
    };
  }
  return null;
}

export function normalizePhoneForWhatsApp(phone: string, defaultDialCode = "+91"): string {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return "";
  if (trimmed.startsWith("+")) return digits;
  const dialDigits = defaultDialCode.replace(/\D/g, "") || "91";
  if (digits.length === 10) return `${dialDigits}${digits}`;
  return digits;
}

export function buildBillMessage(bill: ComputedBill, profile: BusinessProfile, lang: Lang): string {
  const monthLabel = formatMonthLabel(bill.month, lang);
  const fmt = (n: number) => formatMoney(n, bill.currency);
  const payTarget = resolvePaymentTarget(bill, profile);

  if (lang === "hi") {
    const lines = [
      `*${profile.name || "GinTi"} — मासिक बिल (${monthLabel})*`,
      `बिल नं.: ${bill.invoiceNumber}`,
      `नमस्ते ${bill.customer.name} जी,`,
      `कुल मात्रा: ${bill.totalQuantity} ${bill.customer.unit} (${bill.deliveredDays} दिन)`,
      `वर्तमान बिल: ${fmt(bill.baseAmount)}`,
    ];
    if (bill.taxAmount > 0) lines.push(`टैक्स (${bill.taxRate}%): ${fmt(bill.taxAmount)}`);
    if (bill.openingBalance > 0) lines.push(`पुराना बाकी: ${fmt(bill.openingBalance)}`);
    if (bill.discount > 0) lines.push(`छूट: -${fmt(bill.discount)}`);
    if (bill.advanceApplied > 0) lines.push(`एडवांस: -${fmt(bill.advanceApplied)}`);
    if (bill.paidAmount > 0) lines.push(`जमा राशि: -${fmt(bill.paidAmount)}`);
    lines.push(`*कुल बाकी: ${fmt(bill.netDue)}*`);
    if (payTarget && bill.netDue > 0) {
      lines.push(
        payTarget.kind === "upi" ? `UPI ID: ${payTarget.label}` : `पेमेंट लिंक: ${payTarget.url}`
      );
      if (payTarget.kind === "upi") lines.push(`UPI लिंक: ${payTarget.url}`);
    }
    lines.push(`धन्यवाद — ${profile.ownerName || profile.name || "GinTi"}`);
    return lines.join("\n");
  }

  const lines = [
    `*${profile.name || "GinTi"} — Monthly Invoice (${monthLabel})*`,
    `Invoice: ${bill.invoiceNumber}`,
    `Hello ${bill.customer.name},`,
    `Quantity: ${bill.totalQuantity} ${bill.customer.unit} (${bill.deliveredDays} days)`,
    `Subtotal: ${fmt(bill.baseAmount)}`,
  ];
  if (bill.taxAmount > 0) lines.push(`Tax (${bill.taxRate}%): ${fmt(bill.taxAmount)}`);
  if (bill.openingBalance > 0) lines.push(`Previous Due: ${fmt(bill.openingBalance)}`);
  if (bill.discount > 0) lines.push(`Discount: -${fmt(bill.discount)}`);
  if (bill.advanceApplied > 0) lines.push(`Advance: -${fmt(bill.advanceApplied)}`);
  if (bill.paidAmount > 0) lines.push(`Paid: -${fmt(bill.paidAmount)}`);
  lines.push(`*Net Due: ${fmt(bill.netDue)}*`);
  if (payTarget && bill.netDue > 0) {
    lines.push(payTarget.kind === "upi" ? `UPI ID: ${payTarget.label}` : `Pay online: ${payTarget.url}`);
    if (payTarget.kind === "upi") lines.push(`Pay link: ${payTarget.url}`);
  }
  lines.push(`Thank you — ${profile.ownerName || profile.name || "GinTi"}`);
  return lines.join("\n");
}

export function buildWhatsAppUrl(phone: string, message: string, defaultDialCode = "+91"): string {
  const num = normalizePhoneForWhatsApp(phone, defaultDialCode);
  return `https://wa.me/${num}?text=${encodeURIComponent(message)}`;
}

export function billsToCsv(bills: ComputedBill[]): string {
  const esc = (v: string | number) => sanitizeCsvCell(v);
  const cur = bills[0]?.currency ?? "INR";
  const header = [
    "Invoice #",
    "Customer",
    "Phone",
    "Month",
    "Currency",
    "Delivered Days",
    "Leave Days",
    "Total Qty",
    "Unit",
    `Rate (${cur})`,
    `Subtotal (${cur})`,
    `Tax (${cur})`,
    `Prev Due (${cur})`,
    `Discount (${cur})`,
    `Advance (${cur})`,
    `Paid (${cur})`,
    `Net Due (${cur})`,
    "Status",
  ].map(esc).join(",");

  const rows = bills.map((b) =>
    [
      b.invoiceNumber,
      b.customer.name,
      b.customer.phone,
      b.month,
      b.currency,
      b.deliveredDays,
      b.leaveDays,
      b.totalQuantity,
      b.customer.unit,
      b.customer.rate,
      b.baseAmount,
      b.taxAmount,
      b.openingBalance,
      b.discount,
      b.advanceApplied,
      b.paidAmount,
      b.netDue,
      b.status.toUpperCase(),
    ].map(esc).join(",")
  );
  return [header, ...rows].join("\r\n");
}

export function makeId(prefix = "id"): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
