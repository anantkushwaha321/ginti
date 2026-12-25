/** Context-appropriate XSS & injection encoding + strict server-side form validation */

export function escapeHtml(input: string): string {
  return String(input)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/\//g, "&#x2F;");
}

/** Prevents spreadsheet CSV formula injection (=, +, -, @, tab, CR) */
export function sanitizeCsvCell(value: string | number): string {
  const str = String(value).replace(/[\r\n]+/g, " ");
  const safe = /^[=+\-@\t]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function isSafeHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const u = new URL(trimmed);
    return u.protocol === "https:" || (process.env.NODE_ENV !== "production" && u.protocol === "http:");
  } catch {
    return false;
  }
}

export function stripControlChars(input: string): string {
  return input.replace(/[\u0000-\u001f\u007f]/g, "").trim();
}

export interface OrderInput {
  customerName: string;
  phone: string;
  quantity: number;
  unitPrice: number;
  notes?: string;
}

export function validateOrderInput(
  raw: unknown
): { ok: true; data: OrderInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Invalid request payload." };
  }
  const obj = raw as Record<string, unknown>;
  const customerName = stripControlChars(String(obj.customerName ?? "")).slice(0, 80);
  const phone = stripControlChars(String(obj.phone ?? "")).replace(/[^\d+\s-]/g, "").slice(0, 20);
  const quantity = Number(obj.quantity);
  const unitPrice = Number(obj.unitPrice);
  const notes = obj.notes ? stripControlChars(String(obj.notes)).slice(0, 240) : undefined;

  if (customerName.length < 2) {
    return { ok: false, error: "Customer name must be at least 2 characters." };
  }
  if (!/^\+?\d[\d\s-]{6,18}$/.test(phone)) {
    return { ok: false, error: "Valid phone number is required." };
  }
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 10_000) {
    return { ok: false, error: "Quantity must be between 0 and 10,000." };
  }
  if (!Number.isFinite(unitPrice) || unitPrice < 0 || unitPrice > 1_000_000) {
    return { ok: false, error: "Unit price must be between 0 and 1,000,000." };
  }

  return {
    ok: true,
    data: {
      customerName,
      phone,
      quantity: Math.round(quantity * 100) / 100,
      unitPrice: Math.round(unitPrice * 100) / 100,
      notes,
    },
  };
}
