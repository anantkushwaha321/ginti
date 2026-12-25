import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireSession, safeApiError } from "@/lib/api-auth";
import {
  listGatewayPayments,
  saveGatewayPayment,
  type GatewayPaymentRecord,
} from "@/lib/payment-gateway";
import { stripControlChars } from "@/lib/validation";

export async function POST(req: NextRequest) {
  try {
    const auth = requireSession(req);
    if (!auth.ok) return auth.response;

    const body = (await req.json()) as {
      customerId?: unknown;
      customerName?: unknown;
      month?: unknown;
      amount?: unknown;
      utr?: unknown;
    };

    const customerId = stripControlChars(String(body.customerId ?? "")).trim();
    const customerName = stripControlChars(String(body.customerName ?? "")).trim();
    const month = stripControlChars(String(body.month ?? "")).trim();
    const amount = Number(body.amount);
    const rawUtr = stripControlChars(String(body.utr ?? "")).trim().toUpperCase();

    if (!customerId || !customerName || !month) {
      return NextResponse.json(
        { ok: false, error: "Customer ID, customer name, and month are required." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000) {
      return NextResponse.json(
        { ok: false, error: "Amount must be a positive number." },
        { status: 400 }
      );
    }

    if (rawUtr && !/^[A-Z0-9_-]{6,32}$/.test(rawUtr)) {
      return NextResponse.json(
        { ok: false, error: "UPI Ref / UTR must be 6 to 32 letters or digits." },
        { status: 400 }
      );
    }

    if (rawUtr) {
      const duplicate = listGatewayPayments(auth.session.sub).find(
        (p) => p.status === "paid" && p.gatewayPaymentId === rawUtr
      );
      if (duplicate) {
        return NextResponse.json(
          { ok: false, error: `UPI Ref ${rawUtr} is already recorded.` },
          { status: 409 }
        );
      }
    }

    const id = `upi_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`;
    const now = new Date().toISOString();
    const record: GatewayPaymentRecord = {
      id,
      ownerId: auth.session.sub,
      customerId,
      customerName,
      month,
      amount: Math.round(amount * 100) / 100,
      currency: "INR",
      provider: "upi-fallback",
      shortUrl: "upi://verified",
      status: "paid",
      gatewayPaymentId: rawUtr || id,
      createdAt: now,
      paidAt: now,
    };

    saveGatewayPayment(record);
    return NextResponse.json({ ok: true, payment: record }, { status: 201 });
  } catch (err) {
    return safeApiError(err);
  }
}
