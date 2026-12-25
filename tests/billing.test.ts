import { describe, expect, it } from "vitest";
import {
  billsToCsv,
  buildBillMessage,
  buildInvoiceNumber,
  buildUpiLink,
  computeMonthlyBill,
  formatMoney,
  normalizePhoneForWhatsApp,
  resolvePaymentTarget,
} from "../src/lib/billing";
import type { BusinessProfile, Customer, DailyEntry, PaymentRecord } from "../src/lib/types";

const customer: Customer = {
  id: "cust_1234",
  name: "Ramesh Verma",
  phone: "9876543210",
  address: "A-102",
  plan: "daily",
  rate: 60,
  unit: "L",
  openingBalance: 200,
  active: true,
  createdAt: "2026-12-01T00:00:00Z",
};

const indiaProfile: BusinessProfile = {
  name: "Sharma Dairy",
  ownerName: "Anant",
  type: "milk",
  countryCode: "IN",
  dialCode: "+91",
  phone: "+919999999999",
  address: "Sector 12",
  currency: "INR",
  taxRate: 5,
  upiId: "anant@okaxis",
  paymentUrl: "",
  language: "en",
  defaultUnit: "L",
};

const globalProfile: BusinessProfile = {
  ...indiaProfile,
  name: "Apex Tutoring",
  countryCode: "US",
  dialCode: "+1",
  currency: "USD",
  taxRate: 10,
  upiId: "",
  paymentUrl: "https://buy.stripe.com/test_demo",
};

describe("GinTi global billing engine", () => {
  it("computes monthly invoice with tax, opening balance, discount, advance, and partial payment", () => {
    const entries: DailyEntry[] = [
      { id: "e1", customerId: "cust_1234", date: "2026-12-01", status: "delivered", quantity: 1.5, updatedAt: "", synced: true },
      { id: "e2", customerId: "cust_1234", date: "2026-12-02", status: "delivered", quantity: 1, updatedAt: "", synced: true },
      { id: "e3", customerId: "cust_1234", date: "2026-12-03", status: "leave", quantity: 0, updatedAt: "", synced: true },
      { id: "e4", customerId: "cust_1234", date: "2026-11-30", status: "delivered", quantity: 5, updatedAt: "", synced: true },
    ];
    const payments: PaymentRecord[] = [
      { id: "p1", customerId: "cust_1234", month: "2026-12", amount: 100, method: "cash", date: "2026-12-05", createdAt: "" },
    ];
    // subtotal = 2.5 * 60 = 150; discount = 20 -> taxable 130 * 10% = 13 tax
    // gross = 150 + 13 + 200 - 20 - 30 = 313; paid 100 -> due 213
    const bill = computeMonthlyBill(
      customer,
      "2026-12",
      entries,
      payments,
      [{ customerId: "cust_1234", month: "2026-12", discount: 20, advanceApplied: 30 }],
      { currency: "USD", taxRate: 10 }
    );

    expect(bill.invoiceNumber).toBe(buildInvoiceNumber("cust_1234", "2026-12"));
    expect(bill.deliveredDays).toBe(2);
    expect(bill.leaveDays).toBe(1);
    expect(bill.baseAmount).toBe(150);
    expect(bill.taxAmount).toBe(13);
    expect(bill.grossTotal).toBe(313);
    expect(bill.netDue).toBe(213);
    expect(bill.status).toBe("partial");
  });

  it("formats global currencies and normalizes international phone numbers", () => {
    expect(formatMoney(1250, "INR")).toContain("1,250");
    expect(formatMoney(49.5, "USD")).toContain("$49.5");
    expect(formatMoney(80, "GBP")).toContain("£80");
    expect(normalizePhoneForWhatsApp("9876543210", "+91")).toBe("919876543210");
    expect(normalizePhoneForWhatsApp("+1 (415) 555-0199", "+1")).toBe("14155550199");
  });

  it("resolves UPI for India and Stripe/PayPal payment URL globally", () => {
    const inBill = computeMonthlyBill(customer, "2026-12", [], [], [], { currency: "INR", taxRate: 0 });
    const usBill = computeMonthlyBill(customer, "2026-12", [], [], [], { currency: "USD", taxRate: 0 });

    const inTarget = resolvePaymentTarget(inBill, indiaProfile);
    const usTarget = resolvePaymentTarget(usBill, globalProfile);

    expect(inTarget?.kind).toBe("upi");
    expect(inTarget?.url).toContain("upi://pay?");
    expect(usTarget?.kind).toBe("link");
    expect(usTarget?.url).toBe("https://buy.stripe.com/test_demo");
  });

  it("generates Hindi/English WhatsApp invoices and CSV export", () => {
    const link = buildUpiLink({
      upiId: "anant@okaxis",
      businessName: "Sharma Dairy",
      amount: 250,
      note: "INV-202612",
    });
    expect(link).toContain("cu=INR");

    const usBill = computeMonthlyBill(customer, "2026-12", [], [], [], { currency: "USD", taxRate: 0 });
    const enMsg = buildBillMessage(usBill, globalProfile, "en");
    const hiMsg = buildBillMessage(usBill, indiaProfile, "hi");
    const csv = billsToCsv([usBill]);

    expect(enMsg).toContain("Apex Tutoring");
    expect(enMsg).toContain("https://buy.stripe.com/test_demo");
    expect(hiMsg).toContain("मासिक बिल");
    expect(csv).toContain("INV-202612-1234");
    expect(csv).toContain("USD");
  });
});
