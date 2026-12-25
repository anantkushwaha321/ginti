# GinTi — MVP Specification & Ownership Checklist

## Phase 1 (Built & Working Today in `C:\New Global Work\ginti`)
1. **Mobile + OTP Signup & Business Profile** (`/onboarding` gate)
   - 10-digit Indian mobile validation + 6-digit OTP verification (local preview mode — zero SMS bill; swap to Supabase Phone Auth / MSG91 in Phase 2).
   - Business Name, Owner Name, Business Type (Milk, Tiffin, Water, Newspaper, Coaching, Laundry, Service, Other), Address, UPI ID, **Hindi / English (`हिं / EN`)** live switch.
2. **Customers (`/` → `/customers`)**
   - Add, Edit, Search (name/phone/area), Filter (`Active` / `Closed`), Close/Reopen account.
   - Fields: Name, Phone, Address, Plan (`Daily` / `Alternate` / `Mon–Sat` / `Custom`), Rate (`₹`), Unit (`L`, `Tiffin`, `Jar`, `Day`, etc.), Opening Balance (`Purana Baaki`).
3. **Aaj ki Entry (`/entry`)**
   - Date switcher (`←`, `Today`, `→`) to fix past date mistakes.
   - 1-tap **`Sabko Mark Karo` (Mark All Present)**.
   - Quantity stepper (`0.5` increments), Delivered / Leave (`छुट्टी`) / Skip toggles.
   - **Offline-first:** saves instantly to local storage with live online/offline sync indicator.
4. **Automatic Monthly Bills & Payments (`/bills`)**
   - Auto-calculates: `Qty × Rate + Opening Balance - Discount - Advance - Paid = Net Due`.
   - Editable Discount & Advance per customer per month.
   - Live scannable **UPI QR Code + Payment Link** (`upi://pay?...`).
   - Manual Cash / UPI / Bank **partial & full payments** with payment history.
   - 1-click **WhatsApp Bill Share (`wa.me`)** in Hindi or English.
   - Clean **Print / PDF Bill** + **Excel / CSV Export**.
5. **Dashboard (`/`)**
   - Today's Entries, Month Billing, Total Pending Due, Defaulters count + 1-click WhatsApp reminders.
6. **Settings, Backup & Privacy (`/settings`)**
   - Edit business profile & UPI ID, **JSON Backup Export & Restore**, **4-digit PIN App Lock**, Sign Out, Delete Local Data.

---

## Phase 2 Roadmap (When Ready to Scale to Paid Multi-User SaaS)
1. **Real SMS OTP & Multi-Tenant DB:** Supabase Auth (Phone OTP via MSG91/Twilio) + Postgres with Row Level Security (`user_id = auth.uid()`) so every merchant's data is strictly isolated.
2. **KYC & Payment Gateway Webhook:** Razorpay Route / Cashfree Easy Split KYC + Payment Links API + webhook endpoint updating status to `Paid` automatically.
3. **Subscriptions & Trial:** 14-day free trial + Razorpay Subscriptions (`₹99–₹299/mo`).
4. **Web Admin Panel:** Users list, KYC approval status, active subscriptions, complaints queue, block fake accounts.
5. **Help/Complaints & Android App:** In-app support form + Android 7.0+ wrapper (same proven setup as DealGuard).

---

## Written Developer Ownership Agreement (Must Sign Before Paying Any External Dev)
- [ ] **100% Source Code & IP Ownership:** GitHub repo, Vercel, Supabase, domain, Play Store, and payment gateway accounts created **only in Owner's (Anant's) name**.
- [ ] **Fixed Timeline & Milestones:** Phase 1 MVP / Phase 2 payment split by milestone (test on live staging before releasing next milestone).
- [ ] **Fixed Cost:** Written total quote + clear list of recurring third-party bills (SMS OTP, Supabase, Razorpay fees).
- [ ] **Post-Launch Bug-Fix Support:** Minimum 30–60 days free bug-fix warranty after launch.
