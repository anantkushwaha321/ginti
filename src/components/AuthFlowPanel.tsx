"use client";

import { useState } from "react";
import { Eye, EyeOff, KeyRound, ShieldCheck } from "lucide-react";
import { useGinTi } from "@/components/GinTiProvider";
import { GlideTabs } from "@/components/MotionControls";
import { BUSINESS_TYPES, t } from "@/lib/i18n";
import { COUNTRY_PRESETS, CURRENCIES, type BusinessType, type CurrencyCode } from "@/lib/types";

export type AuthMode = "login" | "signup" | "reset";
export type AuthChannel = "whatsapp" | "email";

export function AuthFlowPanel({
  initialMode = "signup",
  onAuthenticated,
}: {
  initialMode?: AuthMode;
  onAuthenticated?: () => void;
}) {
  const { state, signInWithPhone, updateProfile } = useGinTi();
  const lang = state.profile.language;
  const copy = t(lang);

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [channel, setChannel] = useState<AuthChannel>("whatsapp");
  const [countryCode, setCountryCode] = useState(state.profile.countryCode || "IN");
  const selectedCountry =
    COUNTRY_PRESETS.find((c) => c.code === countryCode) ?? COUNTRY_PRESETS[0];

  const [phone, setPhone] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPw, setShowPw] = useState(false);

  const [otpStep, setOtpStep] = useState<"phone" | "verify">("phone");
  const [otpMode, setOtpMode] = useState<"whatsapp" | "email" | "demo">("demo");
  const [generatedOtp, setGeneratedOtp] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Business Setup state after login/signup
  const [bizName, setBizName] = useState(state.profile.name);
  const [ownerName, setOwnerName] = useState(state.profile.ownerName);
  const [bizType, setBizType] = useState<BusinessType>(state.profile.type);
  const [address, setAddress] = useState(state.profile.address);
  const [currency, setCurrency] = useState<CurrencyCode>(
    state.profile.currency || selectedCountry.currency
  );
  const [taxRate, setTaxRate] = useState(String(state.profile.taxRate || 0));
  const [upiId, setUpiId] = useState(state.profile.upiId);
  const [paymentUrl, setPaymentUrl] = useState(state.profile.paymentUrl);

  function switchMode(next: AuthMode) {
    setMode(next);
    setOtpStep("phone");
    setGeneratedOtp(null);
    setOtpInput("");
    setPassword("");
    setConfirmPassword("");
    setError("");
    setNotice("");
  }

  function switchChannel(next: AuthChannel) {
    setChannel(next);
    setOtpStep("phone");
    setGeneratedOtp(null);
    setOtpInput("");
    setError("");
    setNotice("");
  }

  function completeSessionSignIn(identifier: string) {
    setCurrency(selectedCountry.currency);
    signInWithPhone(identifier, {
      countryCode: selectedCountry.code,
      dialCode: selectedCountry.dialCode,
      currency: selectedCountry.currency,
    });
    if (state.profile.name && onAuthenticated) {
      onAuthenticated();
    }
  }

  function isValidEmail(val: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val.trim());
  }

  async function handlePasswordLogin(e: React.FormEvent) {
    e.preventDefault();
    const cleanEmail = emailInput.trim().toLowerCase();
    const digits = phone.replace(/\D/g, "");

    if (channel === "email") {
      if (!isValidEmail(cleanEmail)) {
        setError(lang === "hi" ? "सही ईमेल एड्रेस डालें।" : "Please enter a valid email address.");
        return;
      }
    } else if (!/^\d{7,14}$/.test(digits)) {
      setError(copy.otp.invalidPhone);
      return;
    }

    if (!password) {
      setError(lang === "hi" ? "पासवर्ड डालें।" : "Please enter your password.");
      return;
    }

    setError("");
    setNotice("");
    setBusy(true);
    const identifier = channel === "email" ? cleanEmail : `${selectedCountry.dialCode}${digits}`;

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          channel === "email"
            ? { email: cleanEmail, password }
            : { phone: identifier, password }
        ),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "Incorrect credentials.");
        return;
      }
      completeSessionSignIn(identifier);
    } catch {
      setError(lang === "hi" ? "लॉगिन सर्वर से संपर्क नहीं हो पाया।" : "Could not reach login server.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    const cleanEmail = emailInput.trim().toLowerCase();
    const digits = phone.replace(/\D/g, "");

    if (channel === "email") {
      if (!isValidEmail(cleanEmail)) {
        setError(lang === "hi" ? "सही ईमेल एड्रेस डालें।" : "Please enter a valid email address.");
        return;
      }
    } else if (!/^\d{7,14}$/.test(digits)) {
      setError(copy.otp.invalidPhone);
      return;
    }

    setError("");
    setNotice("");
    setBusy(true);
    const fullPhone = `${selectedCountry.dialCode}${digits}`;

    try {
      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          channel === "email"
            ? { channel: "email", email: cleanEmail }
            : { channel: "whatsapp", phone: fullPhone }
        ),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        channel?: "whatsapp" | "email";
        mode?: "whatsapp" | "email" | "demo";
        demoOtp?: string;
        error?: string;
      };

      if (!res.ok || !data.ok) {
        setError(data.error || copy.otp.invalidPhone);
        return;
      }

      if (data.mode === "whatsapp" || data.mode === "email") {
        setOtpMode(data.mode);
        setGeneratedOtp(null);
        setOtpInput("");
      } else {
        setOtpMode("demo");
        const code = data.demoOtp || "";
        setGeneratedOtp(code);
        setOtpInput(code);
      }
      setOtpStep("verify");
    } catch {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        const code = String(Math.floor(100000 + Math.random() * 900000));
        setOtpMode("demo");
        setGeneratedOtp(code);
        setOtpInput(code);
        setOtpStep("verify");
      } else {
        setError(lang === "hi" ? "OTP सर्वर से संपर्क नहीं हो पाया।" : "Could not reach OTP service.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifySignupOrReset(e: React.FormEvent) {
    e.preventDefault();
    const cleanOtp = otpInput.replace(/\D/g, "");
    if (!/^\d{6}$/.test(cleanOtp)) {
      setError(copy.otp.invalidOtp);
      return;
    }
    if (password.length < 8) {
      setError(lang === "hi" ? "कम से कम 8 अक्षरों का पासवर्ड बनाएं।" : "Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError(lang === "hi" ? "दोनों पासवर्ड मेल नहीं खा रहे।" : "Passwords do not match.");
      return;
    }

    setError("");
    setNotice("");
    setBusy(true);
    const cleanEmail = emailInput.trim().toLowerCase();
    const fullPhone = `${selectedCountry.dialCode}${phone.replace(/\D/g, "")}`;
    const identifier = channel === "email" ? cleanEmail : fullPhone;

    try {
      const endpoint = mode === "reset" ? "/api/auth/reset-password" : "/api/auth/verify-otp";
      const baseTarget =
        channel === "email"
          ? { channel: "email" as const, email: cleanEmail }
          : { channel: "whatsapp" as const, phone: fullPhone };
      const payload =
        mode === "reset"
          ? { ...baseTarget, otp: cleanOtp, newPassword: password }
          : { ...baseTarget, otp: cleanOtp, password };

      if (typeof navigator !== "undefined" && !navigator.onLine && generatedOtp) {
        if (cleanOtp !== generatedOtp) {
          setError(copy.otp.invalidOtp);
          return;
        }
      } else {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok || !data.ok) {
          setError(data.error || copy.otp.invalidOtp);
          return;
        }
      }

      setOtpStep("phone");
      setGeneratedOtp(null);
      completeSessionSignIn(identifier);
    } catch {
      setError(copy.otp.invalidOtp);
    } finally {
      setBusy(false);
    }
  }

  function handleProfileSave(e: React.FormEvent) {
    e.preventDefault();
    if (!bizName.trim()) {
      setError(lang === "hi" ? "बिज़नेस का नाम लिखें।" : "Please enter your business name.");
      return;
    }
    updateProfile({
      name: bizName.trim(),
      ownerName: ownerName.trim(),
      type: bizType,
      address: address.trim(),
      currency,
      taxRate: Math.max(0, Math.min(50, Number(taxRate) || 0)),
      upiId: upiId.trim(),
      paymentUrl: paymentUrl.trim(),
      defaultUnit: BUSINESS_TYPES[bizType].defaultUnit,
    });
    if (onAuthenticated) {
      onAuthenticated();
    }
  }

  if (state.session && !state.profile.name) {
    return (
      <form onSubmit={handleProfileSave} className="space-y-4">
        <p className="text-sm text-[var(--wl-charcoal-muted)]">{copy.setup.sub}</p>
        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--wl-charcoal-muted)]">
            {copy.setup.bizName} *
          </label>
          <input
            value={bizName}
            onChange={(e) => setBizName(e.target.value)}
            placeholder="e.g., GreenLeaf Tiffins"
            className="input bg-[var(--wl-input-bg)] text-[var(--wl-charcoal-ink)]"
            required
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--wl-charcoal-muted)]">
              {copy.setup.ownerName}
            </label>
            <input
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              className="input bg-[var(--wl-input-bg)] text-[var(--wl-charcoal-ink)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--wl-charcoal-muted)]">
              {copy.setup.bizType}
            </label>
            <select
              value={bizType}
              onChange={(e) => setBizType(e.target.value as BusinessType)}
              className="input bg-[var(--wl-input-bg)] text-[var(--wl-charcoal-ink)]"
            >
              {(Object.keys(BUSINESS_TYPES) as BusinessType[]).map((k) => (
                <option key={k} value={k}>
                  {BUSINESS_TYPES[k][lang]}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--wl-charcoal-muted)]">
              {copy.setup.currency}
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="input bg-[var(--wl-input-bg)] text-[var(--wl-charcoal-ink)]"
            >
              {(Object.keys(CURRENCIES) as CurrencyCode[]).map((c) => (
                <option key={c} value={c}>
                  {CURRENCIES[c].label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--wl-charcoal-muted)]">
              {copy.setup.taxRate}
            </label>
            <input
              type="number"
              min="0"
              max="50"
              step="0.5"
              value={taxRate}
              onChange={(e) => setTaxRate(e.target.value)}
              className="input bg-[var(--wl-input-bg)] font-mono text-[var(--wl-charcoal-ink)]"
            />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--wl-charcoal-muted)]">
            {copy.setup.address}
          </label>
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="input bg-[var(--wl-input-bg)] text-[var(--wl-charcoal-ink)]"
          />
        </div>
        {currency === "INR" ? (
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--wl-charcoal-muted)]">
              {copy.setup.upi}
            </label>
            <input
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="name@okaxis"
              className="input bg-[var(--wl-input-bg)] font-mono text-sm text-[var(--wl-charcoal-ink)]"
            />
          </div>
        ) : (
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--wl-charcoal-muted)]">
              {copy.setup.paymentUrl}
            </label>
            <input
              type="url"
              value={paymentUrl}
              onChange={(e) => setPaymentUrl(e.target.value)}
              placeholder="https://buy.stripe.com/..."
              className="input bg-[var(--wl-input-bg)] font-mono text-sm text-[var(--wl-charcoal-ink)]"
            />
          </div>
        )}
        {error && <p className="text-xs font-semibold text-[var(--danger)]">{error}</p>}
        <button type="submit" className="btn-primary w-full">
          {copy.setup.saveBtn}
        </button>
      </form>
    );
  }

  return (
    <div>
      {mode !== "reset" && (
        <div className="mb-4 space-y-2.5">
          <GlideTabs
            layoutId="auth-mode-tabs"
            value={mode}
            onChange={(m) => switchMode(m)}
            options={[
              { id: "login", label: lang === "hi" ? "लॉगिन" : "Existing Login" },
              { id: "signup", label: lang === "hi" ? "नया अकाउंट (OTP)" : "First-Time OTP" },
            ]}
          />
          <GlideTabs
            layoutId="auth-channel-tabs"
            value={channel}
            onChange={(c) => switchChannel(c)}
            options={[
              { id: "whatsapp", label: lang === "hi" ? "WhatsApp से" : "Via WhatsApp" },
              { id: "email", label: lang === "hi" ? "Email OTP से" : "Via Email OTP" },
            ]}
          />
        </div>
      )}

      {mode === "reset" && (
        <div className="mb-4 space-y-2.5">
          <div className="flex items-center justify-between rounded-xl bg-[var(--wl-cream-elevated)] px-3 py-2 text-xs font-semibold text-[var(--wl-charcoal-ink)]">
            <span className="inline-flex items-center gap-2">
              <KeyRound className="h-3.5 w-3.5 text-[var(--brand)]" />
              <span>
                {lang === "hi"
                  ? "OTP से पासवर्ड रीसेट करें"
                  : channel === "email"
                    ? "Reset password via Email OTP"
                    : "Reset password via WhatsApp OTP"}
              </span>
            </span>
            <button
              type="button"
              onClick={() => switchMode("login")}
              className="cursor-pointer underline hover:text-[var(--brand)]"
            >
              {lang === "hi" ? "वापस लॉगिन" : "Back to Login"}
            </button>
          </div>
          <GlideTabs
            layoutId="auth-channel-reset-tabs"
            value={channel}
            onChange={(c) => switchChannel(c)}
            options={[
              { id: "whatsapp", label: lang === "hi" ? "WhatsApp OTP" : "WhatsApp OTP" },
              { id: "email", label: lang === "hi" ? "Email OTP" : "Email OTP" },
            ]}
          />
        </div>
      )}

      {notice && (
        <div className="mb-4 rounded-xl bg-[var(--gold-soft)] px-4 py-3 text-xs font-semibold text-[var(--wl-charcoal-ink)]">
          {notice}
        </div>
      )}

      {/* EXISTING USER: NUMBER OR EMAIL + PASSWORD LOGIN */}
      {mode === "login" && (
        <form onSubmit={handlePasswordLogin} className="space-y-4">
          <p className="text-sm text-[var(--wl-charcoal-muted)]">
            {channel === "email"
              ? lang === "hi"
                ? "अपने रजिस्टर्ड ईमेल और पासवर्ड से लॉगिन करें।"
                : "Sign in with your registered email address and password."
              : lang === "hi"
                ? "अपने रजिस्टर्ड नंबर और पासवर्ड से लॉगिन करें। पहली बार के लिए OTP टैब चुनें।"
                : "Sign in with your registered mobile number and password."}
          </p>
          {channel === "email" ? (
            <div>
              <label className="mb-2 block text-xs font-semibold text-[var(--wl-charcoal-muted)]">
                {lang === "hi" ? "ईमेल एड्रेस" : "Email Address"}
              </label>
              <input
                type="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="you@example.com"
                className="input bg-[var(--wl-input-bg)] text-[var(--wl-charcoal-ink)]"
                required
              />
            </div>
          ) : (
            <>
              <div>
                <label className="mb-2 block text-xs font-semibold text-[var(--wl-charcoal-muted)]">
                  {copy.otp.countryLabel}
                </label>
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className="input bg-[var(--wl-input-bg)] text-[var(--wl-charcoal-ink)]"
                >
                  {COUNTRY_PRESETS.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name} ({c.dialCode} {c.currency})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-2 block text-xs font-semibold text-[var(--wl-charcoal-muted)]">
                  {copy.otp.phoneLabel}
                </label>
                <div className="flex gap-2">
                  <span className="flex min-h-[44px] items-center rounded-xl border border-[var(--wl-charcoal-border)] bg-[var(--wl-cream-elevated)] px-3 font-mono text-sm font-medium text-[var(--wl-charcoal-ink)]">
                    {selectedCountry.dialCode}
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={14}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 14))}
                    placeholder="9876543210"
                    className="input bg-[var(--wl-input-bg)] font-mono text-[var(--wl-charcoal-ink)]"
                    required
                  />
                </div>
              </div>
            </>
          )}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="text-xs font-semibold text-[var(--wl-charcoal-muted)]">
                {lang === "hi" ? "पासवर्ड" : "Password"}
              </label>
              <button
                type="button"
                onClick={() => switchMode("reset")}
                className="cursor-pointer text-xs font-semibold text-[var(--brand)] hover:underline"
              >
                {lang === "hi" ? "पासवर्ड भूल गए?" : "Forgot password?"}
              </button>
            </div>
            <div className="relative">
              <input
                type={showPw ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="input bg-[var(--wl-input-bg)] pr-10 text-[var(--wl-charcoal-ink)]"
                required
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? "Hide password" : "Show password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-[var(--wl-charcoal-muted)]"
              >
                {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          {error && <p className="text-xs font-semibold text-[var(--danger)]">{error}</p>}
          <button type="submit" disabled={busy} className="btn-primary w-full">
            {busy ? (lang === "hi" ? "लॉगिन हो रहा है..." : "Signing in...") : (lang === "hi" ? "पासवर्ड से लॉगिन करें" : "Login with Password")}
          </button>
        </form>
      )}

      {/* FIRST-TIME SIGNUP OR PASSWORD RESET VIA WHATSAPP / EMAIL OTP */}
      {(mode === "signup" || mode === "reset") && (
        <div>
          <p className="text-sm text-[var(--wl-charcoal-muted)]">
            {mode === "reset"
              ? channel === "email"
                ? lang === "hi"
                  ? "अपना ईमेल डालें — नया पासवर्ड सेट करने के लिए ईमेल पर OTP आएगा।"
                  : "Verify via Email OTP to set a new password for your account."
                : lang === "hi"
                  ? "अपना नंबर दर्ज करें — नया पासवर्ड सेट करने के लिए WhatsApp पर OTP आएगा।"
                  : "Verify via WhatsApp OTP to set a new password for your number."
              : channel === "email"
                ? lang === "hi"
                  ? "अपना ईमेल डालें — 6-अंकों का OTP आपके ईमेल पर भेजा जाएगा।"
                  : "Enter your email address — a 6-digit OTP will be sent to your inbox."
                : copy.otp.sub}
          </p>

          {otpStep === "phone" ? (
            <form onSubmit={handleSendOtp} className="mt-5 space-y-4">
              {channel === "email" ? (
                <div>
                  <label className="mb-2 block text-xs font-semibold text-[var(--wl-charcoal-muted)]">
                    {lang === "hi" ? "ईमेल एड्रेस" : "Email Address"}
                  </label>
                  <input
                    type="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="you@example.com"
                    className="input bg-[var(--wl-input-bg)] text-[var(--wl-charcoal-ink)]"
                    required
                  />
                </div>
              ) : (
                <>
                  <div>
                    <label className="mb-2 block text-xs font-semibold text-[var(--wl-charcoal-muted)]">
                      {copy.otp.countryLabel}
                    </label>
                    <select
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      className="input bg-[var(--wl-input-bg)] text-[var(--wl-charcoal-ink)]"
                    >
                      {COUNTRY_PRESETS.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.name} ({c.dialCode} {c.currency})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-2 block text-xs font-semibold text-[var(--wl-charcoal-muted)]">
                      {copy.otp.phoneLabel}
                    </label>
                    <div className="flex gap-2">
                      <span className="flex min-h-[44px] items-center rounded-xl border border-[var(--wl-charcoal-border)] bg-[var(--wl-cream-elevated)] px-3 font-mono text-sm font-medium text-[var(--wl-charcoal-ink)]">
                        {selectedCountry.dialCode}
                      </span>
                      <input
                        type="tel"
                        inputMode="numeric"
                        maxLength={14}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 14))}
                        placeholder="9876543210"
                        className="input bg-[var(--wl-input-bg)] font-mono text-[var(--wl-charcoal-ink)]"
                        required
                      />
                    </div>
                  </div>
                </>
              )}
              {error && <p className="text-xs font-semibold text-[var(--danger)]">{error}</p>}
              <button type="submit" disabled={busy} className="btn-primary w-full">
                {busy
                  ? copy.otp.sendingBtn
                  : mode === "reset"
                    ? lang === "hi"
                      ? "रीसेट OTP भेजें"
                      : "Send Reset OTP"
                    : channel === "email"
                      ? lang === "hi"
                        ? "Email OTP भेजें"
                        : "Send Email OTP"
                      : copy.otp.sendBtn}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifySignupOrReset} className="mt-5 space-y-4">
              <div className="rounded-xl bg-[var(--gold-soft)] px-4 py-3 text-xs font-semibold text-[var(--wl-charcoal-ink)]">
                {otpMode === "whatsapp"
                  ? copy.otp.whatsappBanner(`${selectedCountry.dialCode}${phone.replace(/\D/g, "")}`)
                  : otpMode === "email"
                    ? lang === "hi"
                      ? `${emailInput.trim().toLowerCase()} पर OTP भेजा गया है।`
                      : `6-digit OTP sent to ${emailInput.trim().toLowerCase()}.`
                    : copy.otp.demoBanner(generatedOtp || "")}
              </div>
              <div>
                <label className="mb-2 block text-xs font-semibold text-[var(--wl-charcoal-muted)]">
                  {copy.otp.otpLabel}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="input bg-[var(--wl-input-bg)] text-center font-mono text-xl tracking-[0.3em] text-[var(--wl-charcoal-ink)]"
                  required
                />
              </div>
              <div>
                <label className="mb-2 block text-xs font-semibold text-[var(--wl-charcoal-muted)]">
                  {mode === "reset"
                    ? lang === "hi"
                      ? "नया पासवर्ड (कम से कम 8 अक्षर)"
                      : "New password (min 8 chars)"
                    : lang === "hi"
                      ? "पासवर्ड बनाएं (कम से कम 8 अक्षर)"
                      : "Create password (min 8 chars)"}
                </label>
                <div className="relative">
                  <input
                    type={showPw ? "text" : "password"}
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="input bg-[var(--wl-input-bg)] pr-10 text-[var(--wl-charcoal-ink)]"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label={showPw ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-[var(--wl-charcoal-muted)]"
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="mb-2 block text-xs font-semibold text-[var(--wl-charcoal-muted)]">
                  {lang === "hi" ? "पासवर्ड दोबारा लिखें" : "Confirm password"}
                </label>
                <input
                  type={showPw ? "text" : "password"}
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="input bg-[var(--wl-input-bg)] text-[var(--wl-charcoal-ink)]"
                  required
                />
              </div>
              {error && <p className="text-xs font-semibold text-[var(--danger)]">{error}</p>}
              <button type="submit" disabled={busy} className="btn-primary w-full">
                {busy
                  ? copy.otp.verifyingBtn
                  : mode === "reset"
                    ? lang === "hi"
                      ? "पासवर्ड रीसेट करके लॉगिन करें"
                      : "Reset Password & Login"
                    : lang === "hi"
                      ? "वेरीफाई करें और अकाउंट बनाएं"
                      : "Verify OTP & Create Account"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setOtpStep("phone");
                  setGeneratedOtp(null);
                  setOtpInput("");
                  setError("");
                }}
                className="w-full cursor-pointer text-xs font-medium text-[var(--wl-charcoal-muted)] hover:text-[var(--wl-charcoal-ink)]"
              >
                {channel === "email"
                  ? lang === "hi"
                    ? "ईमेल बदलें"
                    : "Change email"
                  : copy.otp.changePhone}
              </button>
            </form>
          )}
        </div>
      )}

      <div className="mt-5 flex items-center gap-2 border-t border-[var(--wl-charcoal-border)] pt-4 text-xs text-[var(--wl-charcoal-muted)]">
        <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--brand)]" />
        <span>
          {lang === "hi"
            ? "पासवर्ड सुरक्षित salted hash में सेव होता है; रीसेट पर WhatsApp या Email OTP जरूरी है।"
            : "Passwords use salted scrypt hashing; resets always require WhatsApp or Email OTP."}
        </span>
      </div>
    </div>
  );
}
