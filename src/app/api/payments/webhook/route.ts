import { NextResponse, type NextRequest } from "next/server";
import { safeApiError } from "@/lib/api-auth";
import {
  markGatewayPaymentPaid,
  verifyRazorpayWebhookSignature,
  verifyStripeWebhookSignature,
} from "@/lib/payment-gateway";

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const rzpSig = req.headers.get("x-razorpay-signature") || "";
    const stripeSig = req.headers.get("stripe-signature") || "";

    const rzpSecret = (process.env.PAYMENT_WEBHOOK_SECRET || "").trim();
    const stripeSecret = (process.env.STRIPE_WEBHOOK_SECRET || "").trim();

    if (rzpSig) {
      if (!rzpSecret) {
        return NextResponse.json(
          { ok: false, error: "Razorpay webhook secret is not configured." },
          { status: 503 }
        );
      }
      if (!verifyRazorpayWebhookSignature(rawBody, rzpSig, rzpSecret)) {
        return NextResponse.json({ ok: false, error: "Invalid Razorpay signature." }, { status: 401 });
      }

      const evt = JSON.parse(rawBody) as {
        event?: string;
        payload?: {
          payment_link?: { entity?: { id?: string; reference_id?: string; notes?: { ginti_id?: string } } };
          payment?: { entity?: { id?: string; notes?: { ginti_id?: string } } };
        };
      };

      if (evt.event === "payment_link.paid" || evt.event === "payment.captured") {
        const pl = evt.payload?.payment_link?.entity;
        const pay = evt.payload?.payment?.entity;
        const ref = pl?.notes?.ginti_id || pl?.reference_id || pl?.id || pay?.notes?.ginti_id || "";
        const updated = ref ? markGatewayPaymentPaid(ref, pay?.id || pl?.id) : null;
        return NextResponse.json({ ok: true, provider: "razorpay", updated: Boolean(updated) });
      }

      return NextResponse.json({ ok: true, provider: "razorpay", ignored: true });
    }

    if (stripeSig) {
      if (!stripeSecret) {
        return NextResponse.json(
          { ok: false, error: "Stripe webhook secret is not configured." },
          { status: 503 }
        );
      }
      if (!verifyStripeWebhookSignature(rawBody, stripeSig, stripeSecret)) {
        return NextResponse.json({ ok: false, error: "Invalid Stripe signature." }, { status: 401 });
      }

      const evt = JSON.parse(rawBody) as {
        type?: string;
        data?: {
          object?: {
            id?: string;
            payment_intent?: string;
            metadata?: { ginti_id?: string };
          };
        };
      };

      if (evt.type === "checkout.session.completed") {
        const obj = evt.data?.object;
        const ref = obj?.metadata?.ginti_id || obj?.id || "";
        const updated = ref ? markGatewayPaymentPaid(ref, obj?.payment_intent || obj?.id) : null;
        return NextResponse.json({ ok: true, provider: "stripe", updated: Boolean(updated) });
      }

      return NextResponse.json({ ok: true, provider: "stripe", ignored: true });
    }

    return NextResponse.json(
      { ok: false, error: "Missing webhook signature header." },
      { status: 401 }
    );
  } catch (err) {
    return safeApiError(err);
  }
}
