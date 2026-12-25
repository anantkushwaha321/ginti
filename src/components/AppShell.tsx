"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  CheckSquare,
  LayoutDashboard,
  Lock,
  Moon,
  ReceiptIndianRupee,
  Settings,
  Sun,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import { GlobalShowcase } from "@/components/GlobalShowcase";
import {
  GinTiMotionRoot,
  GlideTabs,
  SplashAndSkeletonScreen,
  SPRING_SNAPPY,
  SquashButton,
  TRANSITION_STANDARD,
} from "@/components/MotionControls";
import { GinTiTallyMark } from "@/components/GinTiLogo";
import { useGinTi } from "@/components/GinTiProvider";
import { BUSINESS_TYPES, t } from "@/lib/i18n";

function PinLockScreen({ onUnlock }: { onUnlock: (pin: string) => boolean }) {
  const [pin, setPin] = useState("");
  const [err, setErr] = useState(false);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!onUnlock(pin)) {
      setErr(true);
      setPin("");
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] p-4">
      <form onSubmit={submit} className="card w-full max-w-sm p-6 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand)]">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold">GinTi Locked</h1>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">Enter your 4-digit PIN to continue</p>
        <input
          type="password"
          inputMode="numeric"
          maxLength={4}
          value={pin}
          onChange={(e) => {
            setErr(false);
            setPin(e.target.value.replace(/\D/g, "").slice(0, 4));
          }}
          placeholder="••••"
          className="input mt-5 text-center font-mono text-2xl tracking-[0.5em]"
        />
        {err && <p className="mt-2 text-xs font-medium text-[var(--danger)]">Incorrect PIN</p>}
        <button type="submit" className="btn-primary mt-4 w-full">
          Open register
        </button>
      </form>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { state, hydrated, isOnline, pendingSyncCount, locked, unlockWithPin, setLanguage } = useGinTi();
  const pathname = usePathname();
  const [dark, setDark] = useState(false);
  const [splashDone, setSplashDone] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.dataset.theme === "dark");
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setSplashDone(true);
      return;
    }
    const timer = setTimeout(() => setSplashDone(true), 420);
    return () => clearTimeout(timer);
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

  if (!hydrated || !splashDone) {
    return (
      <GinTiMotionRoot>
        <SplashAndSkeletonScreen />
      </GinTiMotionRoot>
    );
  }

  if (locked && state.appLockPin) {
    return (
      <GinTiMotionRoot>
        <PinLockScreen onUnlock={unlockWithPin} />
      </GinTiMotionRoot>
    );
  }

  const isPublicSupport = pathname === "/support" && (!state.session || !state.profile.name);
  if (pathname === "/admin" || pathname === "/login" || isPublicSupport) {
    return (
      <GinTiMotionRoot>
        <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)]">{children}</div>
      </GinTiMotionRoot>
    );
  }

  if (!state.session || !state.profile.name) {
    return (
      <GinTiMotionRoot>
        <GlobalShowcase dark={dark} onToggleTheme={toggleTheme} />
      </GinTiMotionRoot>
    );
  }

  const lang = state.profile.language;
  const copy = t(lang);

  const navItems = [
    { href: "/", label: copy.nav.dashboard, short: lang === "hi" ? "होम" : "Overview", icon: LayoutDashboard },
    { href: "/entry", label: copy.nav.entry, short: lang === "hi" ? "एंट्री" : "Entry", icon: CheckSquare },
    { href: "/customers", label: copy.nav.customers, short: lang === "hi" ? "ग्राहक" : "Clients", icon: Users },
    { href: "/bills", label: copy.nav.bills, short: lang === "hi" ? "बिल" : "Bills", icon: ReceiptIndianRupee },
    { href: "/settings", label: copy.nav.settings, short: lang === "hi" ? "सेटिंग" : "Settings", icon: Settings },
  ];

  const brandBadge = state.profile.logoDataUrl ? (
    <img
      src={state.profile.logoDataUrl}
      alt={state.profile.name}
      className="h-9 w-9 shrink-0 rounded-xl border border-[var(--border)] object-cover"
    />
  ) : (
    <GinTiTallyMark size={36} />
  );

  return (
    <GinTiMotionRoot>
      <div className="min-h-screen bg-[var(--bg)] md:flex">
        {/* Desktop Sidebar */}
        <aside className="no-print hidden md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col md:border-r md:border-[var(--border)] md:bg-[var(--surface)] md:p-4">
          <Link href="/" className="mb-6 flex items-center gap-2.5 px-1">
            {brandBadge}
            <div className="min-w-0">
              <div className="truncate text-sm font-bold leading-tight">{state.profile.name}</div>
              <div className="text-xs text-[var(--ink-muted)]">
                {BUSINESS_TYPES[state.profile.type][lang]} · {state.profile.currency}
              </div>
            </div>
          </Link>

          <nav className="flex flex-1 flex-col gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`relative z-10 flex min-h-[40px] items-center gap-2.5 rounded-xl px-3 text-sm font-medium transition-colors ${
                    active
                      ? "text-[var(--brand)] font-semibold"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="ginti-sidebar-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 -z-10 rounded-xl bg-[var(--brand-soft)]"
                    />
                  )}
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={active ? 2.2 : 1.7} />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="mt-4 space-y-2 border-t border-[var(--border)] pt-3">
            <div
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                isOnline
                  ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                  : "bg-[var(--warn-soft)] text-[var(--warn)]"
              }`}
            >
              {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              <span className="truncate">
                {isOnline
                  ? pendingSyncCount > 0
                    ? copy.pendingSync(pendingSyncCount)
                    : copy.online
                  : copy.offline}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <GlideTabs
                layoutId="ginti-lang-sidebar"
                value={lang}
                onChange={(l) => setLanguage(l)}
                options={[
                  { id: "en", label: "EN" },
                  { id: "hi", label: "हिं" },
                ]}
              />
              <SquashButton
                onClick={toggleTheme}
                ariaLabel="Toggle theme"
                className="btn-secondary !min-h-[38px] !px-2.5"
              >
                {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </SquashButton>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Mobile Header */}
          <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border)] bg-[var(--nav-glass)] px-4 py-2.5 backdrop-blur-md md:hidden">
            <Link href="/" className="flex min-w-0 items-center gap-2">
              {brandBadge}
              <div className="min-w-0">
                <div className="truncate text-sm font-bold leading-tight">{state.profile.name}</div>
                <div className="flex items-center gap-1 text-xs text-[var(--ink-muted)]">
                  {isOnline ? (
                    <Wifi className="h-3 w-3 text-[var(--brand)]" />
                  ) : (
                    <WifiOff className="h-3 w-3 text-[var(--warn)]" />
                  )}
                  <span>{isOnline ? state.profile.currency : copy.offline}</span>
                </div>
              </div>
            </Link>
            <div className="flex items-center gap-1.5">
              <SquashButton
                onClick={() => setLanguage(lang === "en" ? "hi" : "en")}
                className="btn-secondary !min-h-[36px] !px-2.5 text-xs"
              >
                {lang === "en" ? "हिं" : "EN"}
              </SquashButton>
              <SquashButton
                onClick={toggleTheme}
                ariaLabel="Toggle theme"
                className="btn-secondary !min-h-[36px] !px-2.5"
              >
                {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </SquashButton>
            </div>
          </header>

          <motion.main
            key={pathname}
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={TRANSITION_STANDARD}
            className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-5 md:px-7 md:pb-10 md:pt-7"
          >
            {children}
          </motion.main>

          {/* Mobile Bottom Tab Bar */}
          <nav className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[var(--border)] bg-[var(--surface)]/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`relative flex min-h-[58px] flex-col items-center justify-center gap-0.5 text-xs font-medium ${
                    active ? "text-[var(--brand)] font-semibold" : "text-[var(--ink-muted)]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="ginti-mobile-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute top-0 h-0.5 w-8 rounded-full bg-[var(--brand)]"
                    />
                  )}
                  <Icon className="h-5 w-5" strokeWidth={active ? 2.2 : 1.6} />
                  <span className="max-w-full truncate px-1">{item.short}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>
    </GinTiMotionRoot>
  );
}
