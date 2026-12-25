import { NextResponse, type NextRequest } from "next/server";
import { assertResourceOwner, requireSession, safeApiError } from "@/lib/api-auth";
import { validateOrderInput } from "@/lib/validation";

export interface ServerOrderRecord {
  id: string;
  ownerId: string;
  customerName: string;
  phone: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  notes?: string;
  createdAt: string;
}

const orderStore = new Map<string, ServerOrderRecord>();

export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;

  const id = req.nextUrl.searchParams.get("id");
  if (id) {
    const existing = orderStore.get(id);
    if (!existing) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }
    const own = assertResourceOwner(existing.ownerId, auth.session);
    if (!own.ok) return own.response;
    return NextResponse.json({ order: existing });
  }

  const owned = Array.from(orderStore.values()).filter(
    (o) => auth.session.role === "admin" || o.ownerId === auth.session.sub
  );
  return NextResponse.json({ orders: owned });
}

export async function POST(req: NextRequest) {
  try {
    const auth = requireSession(req);
    if (!auth.ok) return auth.response;

    const raw = await req.json();
    const parsed = validateOrderInput(raw);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const id = `ord_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const record: ServerOrderRecord = {
      id,
      ownerId: auth.session.sub, // Derived strictly from signed session, never request body
      customerName: parsed.data.customerName,
      phone: parsed.data.phone,
      quantity: parsed.data.quantity,
      unitPrice: parsed.data.unitPrice,
      totalAmount: Math.round(parsed.data.quantity * parsed.data.unitPrice * 100) / 100,
      notes: parsed.data.notes,
      createdAt: new Date().toISOString(),
    };
    orderStore.set(id, record);
    return NextResponse.json({ order: record }, { status: 201 });
  } catch (err) {
    return safeApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = requireSession(req);
    if (!auth.ok) return auth.response;

    const body = (await req.json()) as { id?: string; quantity?: unknown; unitPrice?: unknown; customerName?: unknown; phone?: unknown; notes?: unknown };
    const id = String(body.id ?? "").trim();
    const existing = orderStore.get(id);
    if (!existing) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    const own = assertResourceOwner(existing.ownerId, auth.session);
    if (!own.ok) return own.response;

    const parsed = validateOrderInput(body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const updated: ServerOrderRecord = {
      ...existing,
      customerName: parsed.data.customerName,
      phone: parsed.data.phone,
      quantity: parsed.data.quantity,
      unitPrice: parsed.data.unitPrice,
      totalAmount: Math.round(parsed.data.quantity * parsed.data.unitPrice * 100) / 100,
      notes: parsed.data.notes,
    };
    orderStore.set(id, updated);
    return NextResponse.json({ order: updated });
  } catch (err) {
    return safeApiError(err);
  }
}
