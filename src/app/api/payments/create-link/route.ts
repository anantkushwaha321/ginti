import { NextResponse, type NextRequest } from "next/server";
import { requireSession, safeApiError } from "@/lib/api-auth";
import { createGatewayPaymentLink, listGatewayPayments } from "@/lib/payment-gateway";
import { stripControlChars } from "@/lib/validation";

export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;

  const payments =
    auth.session.role === "admin"
      ? listGatewayPayments()
      : listGatewayPayments(auth.session.sub);

  return NextResponse.json({ payments });
}

export async function POST(req: NextRequest) {
  try {
    const auth = requireSession(req);
    if (!auth.ok) return auth.response;

    const body = (await req.json()) as {
      customerId?: unknown;
      customerName?: unknown;
      customerPhone?: unknown;
      month?: unknown;
      amount?: unknown;
      currency?: unknown;
      upiId?: unknown;
      paymentUrl?: unknown;
    };

    const customerId = stripControlChars(String(body.customerId ?? "")).trim();
    const customerName = stripControlChars(String(body.customerName ?? "")).trim();
    const month = stripControlChars(String(body.month ?? "")).trim();
    const amount = Number(body.amount);

    if (!customerId || !customerName || !month) {
      return NextResponse.json(
        { ok: false, error: "Customer ID, customer name, and month are required." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000) {
      return NextResponse.json(
        { ok: false, error: "Amount must be a positive number up to 10,000,000." },
        { status: 400 }
      );
    }

    const payment = await createGatewayPaymentLink({
      ownerId: auth.session.sub,
      customerId,
      customerName,
      customerPhone: typeof body.customerPhone === "string" ? body.customerPhone : undefined,
      month,
      amount,
      currency: typeof body.currency === "string" ? body.currency : "INR",
      upiId: typeof body.upiId === "string" ? body.upiId : undefined,
      paymentUrl: typeof body.paymentUrl === "string" ? body.paymentUrl : undefined,
      originUrl: req.nextUrl.origin,
    });

    return NextResponse.json({ ok: true, payment }, { status: 201 });
  } catch (err) {
    return safeApiError(err);
  }
}
