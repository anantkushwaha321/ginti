export type Lang = "en" | "hi";

export type CurrencyCode = "INR" | "USD" | "EUR" | "GBP" | "AED" | "SGD" | "CAD" | "AUD";

export interface CountryPreset {
  code: string; // ISO alpha-2
  name: string;
  dialCode: string; // e.g. +91
  currency: CurrencyCode;
  defaultPaymentMode: "upi" | "link";
}

export type BusinessType =
  | "milk"
  | "tiffin"
  | "water"
  | "newspaper"
  | "coaching"
  | "laundry"
  | "service"
  | "other";

export type CustomerPlan = "daily" | "alternate" | "weekdays" | "custom";

export interface BusinessProfile {
  name: string;
  ownerName: string;
  type: BusinessType;
  countryCode: string;
  dialCode: string;
  phone: string;
  address: string;
  currency: CurrencyCode;
  taxRate: number; // optional % e.g. 0, 5, 18
  upiId: string;
  paymentUrl: string; // global payment link (Stripe / PayPal / Razorpay / Wise)
  logoDataUrl?: string;
  language: Lang;
  defaultUnit: string;
}

export interface AuthSession {
  phone: string; // E.164 or dialCode+digits
  verifiedAt: string;
  mode: "local-otp" | "supabase-otp";
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string;
  plan: CustomerPlan;
  rate: number;
  unit: string;
  openingBalance: number;
  active: boolean;
  notes?: string;
  createdAt: string;
}

export type EntryStatus = "delivered" | "leave" | "absent";

export interface DailyEntry {
  id: string;
  customerId: string;
  date: string; // YYYY-MM-DD
  status: EntryStatus;
  quantity: number;
  note?: string;
  updatedAt: string;
  synced: boolean;
}

export type PaymentMethod = "cash" | "upi" | "card" | "bank" | "link";

export interface PaymentRecord {
  id: string;
  customerId: string;
  month: string; // YYYY-MM
  amount: number;
  method: PaymentMethod;
  date: string; // YYYY-MM-DD
  reference?: string;
  note?: string;
  createdAt: string;
}

export interface BillAdjustment {
  customerId: string;
  month: string; // YYYY-MM
  discount: number;
  advanceApplied: number;
}

export interface ComputedBill {
  invoiceNumber: string;
  customer: Customer;
  month: string;
  currency: CurrencyCode;
  deliveredDays: number;
  leaveDays: number;
  totalQuantity: number;
  baseAmount: number;
  taxRate: number;
  taxAmount: number;
  openingBalance: number;
  discount: number;
  advanceApplied: number;
  grossTotal: number;
  paidAmount: number;
  netDue: number;
  status: "paid" | "partial" | "unpaid";
  payments: PaymentRecord[];
}

export interface GinTiState {
  version: number;
  session: AuthSession | null;
  profile: BusinessProfile;
  customers: Customer[];
  entries: DailyEntry[];
  payments: PaymentRecord[];
  adjustments: BillAdjustment[];
  appLockPin: string | null;
  lastSyncedAt: string | null;
}

export const COUNTRY_PRESETS: CountryPreset[] = [
  { code: "IN", name: "India", dialCode: "+91", currency: "INR", defaultPaymentMode: "upi" },
  { code: "US", name: "United States", dialCode: "+1", currency: "USD", defaultPaymentMode: "link" },
  { code: "GB", name: "United Kingdom", dialCode: "+44", currency: "GBP", defaultPaymentMode: "link" },
  { code: "AE", name: "UAE", dialCode: "+971", currency: "AED", defaultPaymentMode: "link" },
  { code: "SG", name: "Singapore", dialCode: "+65", currency: "SGD", defaultPaymentMode: "link" },
  { code: "CA", name: "Canada", dialCode: "+1", currency: "CAD", defaultPaymentMode: "link" },
  { code: "AU", name: "Australia", dialCode: "+61", currency: "AUD", defaultPaymentMode: "link" },
  { code: "DE", name: "European Union", dialCode: "+49", currency: "EUR", defaultPaymentMode: "link" },
];

export const CURRENCIES: Record<CurrencyCode, { symbol: string; locale: string; label: string }> = {
  INR: { symbol: "₹", locale: "en-IN", label: "INR (₹)" },
  USD: { symbol: "$", locale: "en-US", label: "USD ($)" },
  EUR: { symbol: "€", locale: "en-IE", label: "EUR (€)" },
  GBP: { symbol: "£", locale: "en-GB", label: "GBP (£)" },
  AED: { symbol: "AED", locale: "en-AE", label: "AED" },
  SGD: { symbol: "S$", locale: "en-SG", label: "SGD (S$)" },
  CAD: { symbol: "CA$", locale: "en-CA", label: "CAD (C$)" },
  AUD: { symbol: "A$", locale: "en-AU", label: "AUD (A$)" },
};

export const DEFAULT_PROFILE: BusinessProfile = {
  name: "",
  ownerName: "",
  type: "milk",
  countryCode: "IN",
  dialCode: "+91",
  phone: "",
  address: "",
  currency: "INR",
  taxRate: 0,
  upiId: "919305616335@wahdfcbank",
  paymentUrl: "",
  language: "en",
  defaultUnit: "Unit",
};

export const INITIAL_STATE: GinTiState = {
  version: 2,
  session: null,
  profile: DEFAULT_PROFILE,
  customers: [],
  entries: [],
  payments: [],
  adjustments: [],
  appLockPin: null,
  lastSyncedAt: null,
};
