"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Moon, Sun } from "lucide-react";
import { AuthFlowPanel } from "@/components/AuthFlowPanel";
import { GinTiTallyMark } from "@/components/GinTiLogo";
import { useGinTi } from "@/components/GinTiProvider";
import { GlideTabs } from "@/components/MotionControls";

export default function LoginPage() {
  const { state, setLanguage, signOut } = useGinTi();
  const router = useRouter();
  const lang = state.profile.language;
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.dataset.theme === "dark");
  }, []);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    document.documentElement.dataset.theme = next ? "dark" : "light";
    try {
      localStorage.setItem("ginti_theme", next ? "dark" : "light");
    } catch {
      // Ignore
    }
  }

  return (
    <div className="wl-shell flex min-h-screen flex-col">
      <header className="border-b border-[var(--wl-cream-border)] px-4 py-4 sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3 font-bold text-[var(--wl-cream)]">
            <GinTiTallyMark size={34} />
            <span>GinTi</span>
          </Link>

          <div className="flex items-center gap-2">
            <GlideTabs
              layoutId="login-page-lang"
              value={lang}
              onChange={(l) => setLanguage(l)}
              options={[
                { id: "en", label: "EN" },
                { id: "hi", label: "हिं" },
              ]}
            />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[var(--wl-cream-border)] bg-[var(--wl-canvas-charcoal)] text-[var(--wl-cream)]"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-2 rounded-full border border-[var(--wl-cream-border)] px-4 text-xs font-medium text-[var(--wl-cream)] hover:border-[var(--gold)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Home</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 items-center gap-12 px-4 py-12 sm:px-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-6">
          <h1 className="ap-editorial-h3 text-[var(--wl-cream)]">
            {lang === "hi"
              ? "अपने दैनिक हिसाब में वापस लॉगिन करें।"
              : "Return to your daily route ledger."}
          </h1>
          <p className="max-w-md text-sm leading-relaxed text-[var(--wl-cream-muted)] sm:text-base">
            {lang === "hi"
              ? "पहली बार WhatsApp OTP से पासवर्ड बनाएं, आगे हर बार नंबर + पासवर्ड से तुरंत लॉगिन करें, और पासवर्ड भूलने पर फिर से WhatsApp OTP से रीसेट करें।"
              : "Verify with WhatsApp OTP once to create your password. Every sign-in after that uses your mobile number and password directly."}
          </p>

          <div className="space-y-3 border-t border-[var(--wl-cream-border)] pt-6 text-sm text-[var(--wl-cream-muted)]">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs font-semibold text-[var(--gold)]">01</span>
              <span>First time: Verify via WhatsApp OTP + set your password</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs font-semibold text-[var(--brand)]">02</span>
              <span>Existing users: Login directly with phone + password</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs font-semibold text-[var(--gold)]">03</span>
              <span>Forgot password: Reset anytime via WhatsApp OTP</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="wl-drawer mx-auto w-full max-w-md rounded-3xl bg-[var(--wl-cream)] p-6 text-[var(--wl-charcoal-ink)] sm:p-8">
            {state.session && state.profile.name ? (
              <div className="space-y-4">
                <h2 className="text-xl font-bold">
                  {lang === "hi" ? "आप पहले से लॉगिन हैं" : "Already signed in"}
                </h2>
                <p className="text-sm text-[var(--wl-charcoal-muted)]">
                  Signed in as <span className="font-mono font-semibold">{state.session.phone}</span> ({state.profile.name}).
                </p>
                <button
                  type="button"
                  onClick={() => router.push("/")}
                  className="btn-primary w-full"
                >
                  Open Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => signOut()}
                  className="btn-secondary w-full"
                >
                  Sign out to switch account
                </button>
              </div>
            ) : (
              <AuthFlowPanel
                initialMode="login"
                onAuthenticated={() => router.push("/")}
              />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
