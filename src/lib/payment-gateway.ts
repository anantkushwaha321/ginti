import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { isSafeHttpUrl, stripControlChars } from "@/lib/validation";

export type GatewayProvider = "razorpay" | "stripe" | "upi-fallback";

export interface GatewayPaymentRecord {
  id: string;
  ownerId: string;
  customerId: string;
  customerName: string;
  month: string;
  amount: number;
  currency: string;
  provider: GatewayProvider;
  providerRefId?: string;
  shortUrl: string;
  status: "pending" | "paid" | "failed";
  gatewayPaymentId?: string;
  createdAt: string;
  paidAt?: string;
}

const DATA_DIR = path.join(process.cwd(), ".ginti-data");
const PAYMENTS_FILE = path.join(DATA_DIR, "gateway-payments.json");

const g = globalThis as typeof globalThis & {
  __gintiGatewayPayments?: GatewayPaymentRecord[];
  __gintiGatewayPaymentsLoaded?: boolean;
};

function getPaymentCache(): GatewayPaymentRecord[] {
  if (!g.__gintiGatewayPayments) {
    g.__gintiGatewayPayments = [];
  }
  if (!g.__gintiGatewayPaymentsLoaded) {
    g.__gintiGatewayPaymentsLoaded = true;
    try {
      if (fs.existsSync(PAYMENTS_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(PAYMENTS_FILE, "utf8")) as GatewayPaymentRecord[];
        if (Array.isArray(parsed)) {
          g.__gintiGatewayPayments = parsed;
        }
      }
    } catch {
      // Fall back to in-memory cache
    }
  }
  return g.__gintiGatewayPayments;
}

function flushPayments(list: GatewayPaymentRecord[]): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(PAYMENTS_FILE, JSON.stringify(list.slice(0, 1000), null, 2), "utf8");
  } catch {
    // Ignore read-only FS errors
  }
}

export function listGatewayPayments(ownerId?: string): GatewayPaymentRecord[] {
  const all = getPaymentCache();
  if (!ownerId) return all;
  return all.filter((p) => p.ownerId === ownerId);
}

export function saveGatewayPayment(record: GatewayPaymentRecord): void {
  const list = getPaymentCache();
  list.unshift(record);
  flushPayments(list);
}

export function markGatewayPaymentPaid(
  idOrProviderRef: string,
  gatewayPaymentId?: string
): GatewayPaymentRecord | null {
  const list = getPaymentCache();
  const target = list.find(
    (p) => p.id === idOrProviderRef || (p.providerRefId && p.providerRefId === idOrProviderRef)
  );
  if (!target) return null;
  target.status = "paid";
  target.paidAt = new Date().toISOString();
  if (gatewayPaymentId) {
    target.gatewayPaymentId = stripControlChars(gatewayPaymentId).slice(0, 120);
  }
  flushPayments(list);
  return target;
}

export interface CreateGatewayLinkInput {
  ownerId: string;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  month: string;
  amount: number;
  currency: string;
  upiId?: string;
  paymentUrl?: string;
  originUrl?: string;
}

export async function createGatewayPaymentLink(
  input: CreateGatewayLinkInput,
  fetchImpl: typeof fetch = globalThis.fetch
): Promise<GatewayPaymentRecord> {
  const id = `gpay_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`;
  const currency = stripControlChars(input.currency || "INR").toUpperCase().slice(0, 6);
  const customerName = stripControlChars(input.customerName).slice(0, 80);
  const customerId = stripControlChars(input.customerId).slice(0, 80);
  const month = stripControlChars(input.month).slice(0, 20);
  const amount = Math.round(input.amount * 100) / 100;
  const minorUnits = Math.max(100, Math.round(amount * 100));

  // Provider 1: Razorpay Payment Links (India UPI + Cards + NetBanking + Global)
  const rzpKey = (process.env.PAYMENT_GATEWAY_KEY_ID || "").trim();
  const rzpSecret = (process.env.PAYMENT_GATEWAY_KEY_SECRET || "").trim();
  if (rzpKey && rzpSecret) {
    try {
      const authHeader = "Basic " + Buffer.from(`${rzpKey}:${rzpSecret}`).toString("base64");
      const res = await fetchImpl("https://api.razorpay.com/v1/payment_links", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: authHeader,
        },
        body: JSON.stringify({
          amount: minorUnits,
          currency,
          description: `GinTi Bill (${month}) - ${customerName}`,
          reference_id: id,
          customer: {
            name: customerName,
            ...(input.customerPhone ? { contact: stripControlChars(input.customerPhone).slice(0, 20) } : {}),
          },
          notify: { sms: false, email: false },
          notes: { ginti_id: id, owner_id: input.ownerId, customer_id: customerId, month },
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const data = (await res.json()) as { id?: string; short_url?: string };
        if (data.short_url && isSafeHttpUrl(data.short_url)) {
          const rec: GatewayPaymentRecord = {
            id,
            ownerId: input.ownerId,
            customerId,
            customerName,
            month,
            amount,
            currency,
            provider: "razorpay",
            providerRefId: data.id,
            shortUrl: data.short_url,
            status: "pending",
            createdAt: new Date().toISOString(),
          };
          saveGatewayPayment(rec);
          return rec;
        }
      }
    } catch {
      // Fall through cleanly to Stripe / UPI fallback
    }
  }

  // Provider 2: Stripe Checkout Sessions (Global Cards / Apple Pay / Google Pay)
  const stripeKey = (process.env.STRIPE_SECRET_KEY || "").trim();
  if (stripeKey) {
    try {
      const baseOrigin =
        input.originUrl && isSafeHttpUrl(input.originUrl)
          ? input.originUrl.replace(/\/+$/, "")
          : "https://ginti.vercel.app";
      const form = new URLSearchParams({
        mode: "payment",
        success_url: `${baseOrigin}/bills?paid=${encodeURIComponent(id)}`,
        cancel_url: `${baseOrigin}/bills?cancelled=${encodeURIComponent(id)}`,
        "line_items[0][price_data][currency]": currency.toLowerCase(),
        "line_items[0][price_data][product_data][name]": `GinTi Bill (${month}) - ${customerName}`,
        "line_items[0][price_data][unit_amount]": String(minorUnits),
        "line_items[0][quantity]": "1",
        "metadata[ginti_id]": id,
        "metadata[owner_id]": input.ownerId,
        "metadata[customer_id]": customerId,
        "metadata[month]": month,
      });
      const res = await fetchImpl("https://api.stripe.com/v1/checkout/sessions", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Authorization: `Bearer ${stripeKey}`,
        },
        body: form.toString(),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const data = (await res.json()) as { id?: string; url?: string };
        if (data.url && isSafeHttpUrl(data.url)) {
          const rec: GatewayPaymentRecord = {
            id,
            ownerId: input.ownerId,
            customerId,
            customerName,
            month,
            amount,
            currency,
            provider: "stripe",
            providerRefId: data.id,
            shortUrl: data.url,
            status: "pending",
            createdAt: new Date().toISOString(),
          };
          saveGatewayPayment(rec);
          return rec;
        }
      }
    } catch {
      // Fall through cleanly to UPI / configured link fallback
    }
  }

  // Fallback: UPI Intent (INR) or configured safe Payment URL
  let fallbackUrl = "";
  const cleanUpi = stripControlChars(input.upiId || "").trim() || (currency === "INR" ? "919305616335@wahdfcbank" : "");
  const cleanCustomUrl = stripControlChars(input.paymentUrl || "").trim();
  if (cleanCustomUrl && isSafeHttpUrl(cleanCustomUrl)) {
    fallbackUrl = cleanCustomUrl;
  } else if (cleanUpi) {
    const q = new URLSearchParams({
      pa: cleanUpi,
      pn: customerName || "GinTi",
      am: amount.toFixed(2),
      cu: "INR",
      tn: `GinTi ${month} (${id})`,
    });
    fallbackUrl = `upi://pay?${q.toString()}`;
  } else {
    const baseOrigin =
      input.originUrl && isSafeHttpUrl(input.originUrl)
        ? input.originUrl.replace(/\/+$/, "")
        : "http://127.0.0.1:3002";
    fallbackUrl = `${baseOrigin}/bills?ref=${encodeURIComponent(id)}`;
  }

  const rec: GatewayPaymentRecord = {
    id,
    ownerId: input.ownerId,
    customerId,
    customerName,
    month,
    amount,
    currency,
    provider: "upi-fallback",
    shortUrl: fallbackUrl,
    status: "pending",
    createdAt: new Date().toISOString(),
  };
  saveGatewayPayment(rec);
  return rec;
}

export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signatureHeader: string,
  secret: string
): boolean {
  if (!rawBody || !signatureHeader || !secret) return false;
  try {
    const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
    const a = Buffer.from(signatureHeader.trim(), "hex");
    const b = Buffer.from(expected, "hex");
    return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function verifyStripeWebhookSignature(
  rawBody: string,
  signatureHeader: string,
  secret: string
): boolean {
  if (!rawBody || !signatureHeader || !secret) return false;
  try {
    const parts = signatureHeader.split(",").map((p) => p.trim());
    const tPart = parts.find((p) => p.startsWith("t="))?.slice(2);
    const v1Part = parts.find((p) => p.startsWith("v1="))?.slice(3);
    if (!tPart || !v1Part) return false;
    const expected = crypto
      .createHmac("sha256", secret)
      .update(`${tPart}.${rawBody}`)
      .digest("hex");
    const a = Buffer.from(v1Part, "hex");
    const b = Buffer.from(expected, "hex");
    return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
