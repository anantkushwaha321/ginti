"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Globe,
  Menu,
  Moon,
  Pause,
  Play,
  Plus,
  Sun,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { AuthFlowPanel } from "@/components/AuthFlowPanel";
import { GinTiTallyMark } from "@/components/GinTiLogo";
import { useGinTi } from "@/components/GinTiProvider";
import { GlideTabs, TRANSITION_STANDARD } from "@/components/MotionControls";

export function GlobalShowcase({
  dark,
  onToggleTheme,
}: {
  dark: boolean;
  onToggleTheme: () => void;
}) {
  const { state, setLanguage } = useGinTi();
  const lang = state.profile.language;
  const reduced = useReducedMotion();

  const [menuOpen, setMenuOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(Boolean(state.session && !state.profile.name));
  const [activeStep, setActiveStep] = useState(0);
  const [activeStory, setActiveStory] = useState(0);
  const [storyVideoMode, setStoryVideoMode] = useState(false);
  const [videoPlaying, setVideoPlaying] = useState(true);
  const [videoMuted, setVideoMuted] = useState(true);
  const [homeVolume, setHomeVolume] = useState(250);
  const [chartRange, setChartRange] = useState<"1D" | "1W" | "1M" | "YTD" | "1Y">("1M");
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [sectionIndex, setSectionIndex] = useState(0);
  const [isLightSurface, setIsLightSurface] = useState(false);

  const stepVideoRef = useRef<HTMLVideoElement>(null);
  const storyVideoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (state.session && !state.profile.name) {
      setDrawerOpen(true);
    }
  }, [state.session, state.profile.name]);

  // Track active section and light/dark header inversion on scroll
  useEffect(() => {
    const ids = ["top", "steps", "compare", "stories", "faq", "footer"];
    function onScroll() {
      const mid = window.scrollY + window.innerHeight * 0.35;
      let activeIdx = 0;
      let light = false;
      ids.forEach((id, idx) => {
        const el = document.getElementById(id);
        if (!el) return;
        const top = el.offsetTop;
        const bottom = top + el.offsetHeight;
        if (mid >= top && mid < bottom) {
          activeIdx = idx;
          light = id === "compare" || id === "stories" || id === "faq";
        }
      });
      setSectionIndex(activeIdx);
      setIsLightSurface(light);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  function toggleVideoPlayback(ref: React.RefObject<HTMLVideoElement | null>) {
    const v = ref.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      setVideoPlaying(true);
    } else {
      v.pause();
      setVideoPlaying(false);
    }
  }

  const routeTickers = [
    "Morning Milk",
    "Tiffin Box",
    "20L Water",
    "Coaching",
    "Laundry",
    "Newspaper",
    "Elder Care",
  ];

  const steps = [
    {
      num: "Step 01",
      title: lang === "hi" ? "दैनिक डिलीवरी मार्क करें।" : "Mark daily routes.",
      desc: "Record liters, lunch boxes, or sessions on one hand in seconds, even offline inside basements.",
    },
    {
      num: "Step 02",
      title: lang === "hi" ? "ऑटो मासिक बिल तैयार।" : "Bills settle automatically.",
      desc: "Advances, vacation pauses, discounts, tax, and unpaid dues calculate automatically on settle day.",
    },
    {
      num: "Step 03",
      title: lang === "hi" ? "QR से पेमेंट कलेक्ट करें।" : "Collect with zero friction.",
      desc: "Send itemized bilingual bills over WhatsApp with instant UPI QR or global Stripe and PayPal links.",
    },
  ];

  const stories = [
    {
      name: "Rajesh Sharma",
      role: "Morning Dairy and Paneer Route",
      image: "/media/story-dairy.jpg",
      metricLabel: "Daily route homes",
      metricValue: "185 Households",
      channelLabel: "Settlement method",
      channelValue: "WhatsApp and UPI QR",
      modeLabel: "Register mode",
      modeValue: "Hindi + Offline PWA",
      quote: "Replaced 4 paper notebooks in one week.",
    },
    {
      name: "Meera Nair",
      role: "Home-Style Corporate Tiffins",
      image: "/media/story-tiffin.jpg",
      metricLabel: "Daily meal plans",
      metricValue: "120 Lunch Boxes",
      channelLabel: "Settlement method",
      channelValue: "Advance + Monthly PDF",
      modeLabel: "Register mode",
      modeValue: "Auto Pause Math",
      quote: "Vacation pauses deduct automatically now.",
    },
    {
      name: "Daniel Kapoor",
      role: "Private Math Coaching Batches",
      image: "/media/story-tutor.jpg",
      metricLabel: "Active students",
      metricValue: "64 Global Sessions",
      channelLabel: "Settlement method",
      channelValue: "Stripe and Wise Link",
      modeLabel: "Register mode",
      modeValue: "USD, GBP, INR Ready",
      quote: "Parents get clear session receipts every month.",
    },
  ];

  const currentStory = stories[activeStory] ?? stories[0];

  const legendsRail = [
    { label: "Dairy Routes,", img: "/media/story-dairy.jpg" },
    { label: "Tiffin Kitchens,", img: "/media/story-tiffin.jpg" },
    { label: "20L Water Supply,", img: "/media/step-phone.jpg" },
    { label: "Home Coaching,", img: "/media/story-tutor.jpg" },
    { label: "Laundry Care,", img: "/media/hero-stage.jpg" },
  ];

  const faqs = [
    {
      q: "Does GinTi work without mobile internet inside buildings?",
      a: "Yes. Every delivery tap saves directly in local offline storage first and syncs cleanly once signal returns.",
    },
    {
      q: "How do OTP logins work over WhatsApp?",
      a: "GinTi dispatches 6-digit verification codes server-side via the OpenWA-OTP gateway with per-IP and phone rate limiting.",
    },
    {
      q: "Do my customers need to install an app to pay?",
      a: "No app download is required. Share a printable bill or WhatsApp summary with your scannable UPI QR or Stripe link.",
    },
    {
      q: "Which currencies and languages are included?",
      a: "GinTi supports 8 global currencies including INR, USD, GBP, EUR, AED, SGD, CAD, and AUD with instant English and Hindi toggle.",
    },
    {
      q: "Can I export backups and delete my workspace anytime?",
      a: "Yes. Download full JSON ledger backups or wipe all account data anytime via Settings with a hold-to-confirm guard.",
    },
  ];

  const rangeMetrics: Record<"1D" | "1W" | "1M" | "YTD" | "1Y", { rate: string; total: string }> = {
    "1D": { rate: "100%", total: "₹5,420" },
    "1W": { rate: "99.1%", total: "₹36,800" },
    "1M": { rate: "98.4%", total: "₹1,48,200" },
    "YTD": { rate: "98.8%", total: "₹9,12,400" },
    "1Y": { rate: "99.0%", total: "₹16,84,000" },
  };

  const estimatedMonthlyRevenue = Math.round((homeVolume * 1800) / 1000);

  const pillBtnClass = isLightSurface ? "ap-pill-light" : "ap-pill-dark";
  const invertedCtaClass = isLightSurface
    ? "bg-[var(--wl-charcoal-ink)] text-[var(--wl-cream)] hover:bg-[var(--brand)] hover:text-[var(--brand-ink)]"
    : "bg-[var(--wl-cream)] text-[var(--wl-charcoal-ink)] hover:bg-[var(--gold)] hover:text-[var(--gold-ink)]";

  return (
    <div className="wl-shell">
      {/* Floating Autopilot-Style Capsule Navigation */}
      <header className="fixed inset-x-0 top-0 z-40 px-4 py-4 sm:px-8">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <a
              href="#top"
              aria-label="GinTi home"
              className={`flex h-9 w-9 items-center justify-center rounded-full backdrop-blur-md transition-colors ${pillBtnClass}`}
            >
              <GinTiTallyMark size={24} className="rounded-full" />
            </a>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-full px-4 text-xs font-medium backdrop-blur-md transition-colors ${pillBtnClass}`}
            >
              {menuOpen ? <X className="h-3.5 w-3.5" /> : <Menu className="h-3.5 w-3.5" />}
              <span>Menu</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden md:block">
              <GlideTabs
                layoutId="autopilot-lang-pill"
                value={lang}
                onChange={(l) => setLanguage(l)}
                options={[
                  { id: "en", label: "EN" },
                  { id: "hi", label: "हिं" },
                ]}
              />
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle theme"
              className={`hidden h-9 w-9 cursor-pointer items-center justify-center rounded-full backdrop-blur-md transition-colors sm:inline-flex ${pillBtnClass}`}
            >
              {dark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
            <span
              className={`hidden h-9 items-center gap-2 rounded-full px-4 text-xs backdrop-blur-md lg:inline-flex ${pillBtnClass}`}
            >
              <Globe className="h-3.5 w-3.5 text-[var(--gold)]" />
              <span>8 currencies active</span>
            </span>
            <a
              href="/login"
              className={`hidden h-9 items-center rounded-full px-4 text-xs font-medium backdrop-blur-md transition-colors sm:inline-flex ${pillBtnClass}`}
            >
              Login
            </a>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className={`inline-flex h-9 cursor-pointer items-center rounded-full px-5 text-xs font-semibold transition-colors ${invertedCtaClass}`}
            >
              Open Register
            </button>
          </div>
        </div>

        {/* Dropdown Compact Pill Navigation Drawer */}
        <AnimatePresence>
          {menuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={TRANSITION_STANDARD}
              className="mx-auto mt-3 max-w-sm rounded-3xl border border-[var(--wl-cream-border)] bg-[var(--wl-canvas-charcoal)] p-6 text-[var(--wl-cream)] sm:mx-0"
            >
              <div className="flex flex-col gap-3">
                {[
                  { href: "#steps", label: "How GinTi Works" },
                  { href: "#compare", label: "Live Preview" },
                  { href: "#stories", label: "Merchant Stories" },
                  { href: "#faq", label: "FAQ" },
                  { href: "/login", label: "Existing User Login" },
                  { href: "/download.html", label: "Overview and APK" },
                  { href: "/support", label: "Privacy and Support" },
                ].map((item) => (
                  <a
                    key={item.label}
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center justify-between border-b border-[var(--wl-cream-border)] pb-3 text-base font-medium text-[var(--wl-cream)] transition-colors hover:text-[var(--gold)]"
                  >
                    <span>{item.label}</span>
                    <ArrowRight className="h-4 w-4 opacity-60" />
                  </a>
                ))}
              </div>
              <div className="mt-4 flex items-center justify-between gap-2 pt-2">
                <GlideTabs
                  layoutId="autopilot-mobile-lang"
                  value={lang}
                  onChange={(l) => setLanguage(l)}
                  options={[
                    { id: "en", label: "EN" },
                    { id: "hi", label: "हिं" },
                  ]}
                />
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label="Toggle theme"
                  className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-[var(--wl-cream-border)] px-3 text-xs font-medium text-[var(--wl-cream)]"
                >
                  {dark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                  <span>{dark ? "Light" : "Dark"}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setDrawerOpen(true);
                }}
                className="btn-primary mt-4 w-full"
              >
                Open Register
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Right-Edge Vertical Progress Rail (6 Section Ticks) */}
      <aside
        aria-label="Section progress"
        className={`fixed right-3 top-1/2 z-30 hidden -translate-y-1/2 flex-col items-center gap-2 rounded-full px-2 py-3 backdrop-blur-md lg:flex ${pillBtnClass}`}
      >
        {["top", "steps", "compare", "stories", "faq", "footer"].map((id, idx) => (
          <a
            key={id}
            href={`#${id}`}
            aria-label={`Jump to section ${idx + 1}`}
            className={`block h-0.5 rounded-full transition-colors ${
              sectionIndex === idx ? "w-3 bg-[var(--gold)]" : "w-1.5 bg-current opacity-40"
            }`}
          />
        ))}
      </aside>

      {/* SECTION 1: Full-Bleed Dark Obsidian Hero (Launch Autopilot Exact Composition) */}
      <section
        id="top"
        className="relative flex min-h-[100svh] flex-col justify-between overflow-hidden bg-[var(--wl-canvas)] px-4 pb-8 pt-24 text-[var(--wl-cream)] sm:px-8 sm:pb-10"
      >
        {/* Studio Portrait Background + Subtle Dot Matrix Blend */}
        <div className="pointer-events-none absolute inset-0 z-0">
          <img
            src="/media/hero-stage.jpg"
            alt="GinTi digital route hardware showcase"
            className="h-full w-full object-cover object-[70%_35%] opacity-90"
          />
          <div className="ap-dot-matrix-dark absolute inset-0 opacity-50" />
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(90deg, var(--wl-canvas) 0%, var(--wl-scrim) 44%, transparent 78%), linear-gradient(180deg, transparent 58%, var(--wl-canvas) 100%)",
            }}
          />
        </div>

        {/* Floating Glassmorphic Warm Ledger Cards (Right Centerpiece — Zero Green/Blue) */}
        <div className="pointer-events-none relative z-10 mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-5">
            {/* Horizontal Marquee Route Ticker Strip */}
            <div className="ap-marquee-mask mb-6 overflow-hidden">
              <div className={reduced ? "flex gap-2 overflow-hidden" : "ap-marquee-track gap-2"}>
                {[...routeTickers, ...routeTickers].map((pill, i) => (
                  <span
                    key={`${pill}-${i}`}
                    className="shrink-0 rounded-full border border-[var(--wl-cream-border)] bg-[var(--wl-canvas-charcoal)] px-3 py-1 text-xs font-medium text-[var(--wl-cream-muted)]"
                  >
                    {pill}
                  </span>
                ))}
              </div>
            </div>

            <h1 className="max-w-sm text-2xl font-normal leading-tight tracking-[-0.025em] text-[var(--wl-cream)] sm:text-4xl">
              {lang === "hi"
                ? "दैनिक डिलीवरी पर पूरा नियंत्रण।"
                : "Instant control over daily routes."}
            </h1>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-[var(--wl-cream-muted)] sm:text-base">
              {lang === "hi"
                ? "अपना डिजिटल रजिस्टर शुरू करें और मासिक बिल ऑटोमेटिक भेजें।"
                : "Launch your digital route register and collect bills automatically."}
            </p>
          </div>

          <div className="hidden items-end justify-end gap-4 pt-36 lg:col-span-7 lg:flex">
            <div className="w-52 rounded-2xl border border-[var(--wl-cream-border)] bg-[var(--wl-glass-dark)] p-4 backdrop-blur-md">
              <div className="text-xs text-[var(--wl-cream-dim)]">Settled via QR</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--gold)]">
                ₹28,220
              </div>
              <svg viewBox="0 0 160 44" className="mt-3 h-10 w-full" aria-hidden="true">
                <path
                  d="M4 36 C 28 34, 44 22, 68 25 C 94 28, 120 12, 156 6"
                  fill="none"
                  stroke="var(--gold)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            <div className="mb-10 w-52 rounded-2xl border border-[var(--wl-cream-border)] bg-[var(--wl-glass-dark)] p-4 backdrop-blur-md">
              <div className="text-xs text-[var(--wl-cream-dim)]">Morning Dairy Log</div>
              <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--wl-cream)]">
                42 / 42 Marked
              </div>
              <svg viewBox="0 0 160 44" className="mt-3 h-10 w-full" aria-hidden="true">
                <path
                  d="M4 34 L 36 28 L 64 31 L 96 18 L 128 20 L 156 8"
                  fill="none"
                  stroke="var(--brand)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>
        </div>

        {/* Bottom Giant Wordmark + Pill Launch Button */}
        <div className="relative z-10 mt-12 flex flex-wrap items-center gap-6 pt-8">
          <div className="ap-wordmark-display text-[var(--wl-cream)]">GinTi</div>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex h-14 cursor-pointer items-center gap-3 rounded-full border border-[var(--wl-cream-border-strong)] bg-[var(--wl-glass-dark)] px-6 text-sm font-semibold text-[var(--wl-cream)] backdrop-blur-md transition-colors hover:border-[var(--gold)] active:scale-[0.98]"
          >
            <span>Start Free</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--brand)] text-[var(--brand-ink)]">
              <ArrowRight className="h-4 w-4" />
            </span>
          </button>
        </div>
      </section>

      {/* SECTION 2: 3-Step Visual + Cinetic Video Showcase */}
      <section
        id="steps"
        className="border-t border-[var(--wl-cream-border)] bg-[var(--wl-canvas)] px-4 py-20 text-[var(--wl-cream)] sm:px-8 sm:py-28"
      >
        <div className="mx-auto grid max-w-[1400px] grid-cols-1 items-center gap-12 lg:grid-cols-12">
          {/* Left Vertical Step Controls */}
          <div className="space-y-6 lg:col-span-5">
            <div className="space-y-2 border-l border-[var(--wl-cream-border)] pl-5">
              {steps.map((s, idx) => {
                const active = activeStep === idx;
                return (
                  <button
                    key={s.num}
                    type="button"
                    onClick={() => setActiveStep(idx)}
                    className={`block w-full cursor-pointer py-2 text-left transition-opacity ${
                      active ? "opacity-100" : "opacity-45 hover:opacity-80"
                    }`}
                  >
                    <div className="font-mono text-xs font-semibold text-[var(--gold)]">
                      {s.num}
                    </div>
                    <div className="mt-1 text-2xl font-medium tracking-tight sm:text-3xl">
                      {s.title}
                    </div>
                    {active && (
                      <p className="mt-2 max-w-md text-sm leading-relaxed text-[var(--wl-cream-muted)]">
                        {s.desc}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Stage: Photo / Cinetic MP4 Video / Interactive Growth Curve */}
          <div className="lg:col-span-7">
            <div className="relative overflow-hidden rounded-3xl border border-[var(--wl-cream-border)] bg-[var(--wl-canvas-charcoal)]">
              {activeStep === 0 && (
                <div className="relative aspect-[16/10] w-full">
                  <img
                    src="/media/step-phone.jpg"
                    alt="Hand holding smartphone showing GinTi route ledger"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--wl-cream-border)] bg-[var(--wl-glass-dark)] p-4 backdrop-blur-md">
                    <span className="text-xs font-semibold text-[var(--wl-cream)]">
                      Milk 1.5L + Tiffin 2 Boxes
                    </span>
                    <span className="rounded-full bg-[var(--gold)] px-3 py-1 text-xs font-semibold text-[var(--gold-ink)]">
                      1-Tap Delivered
                    </span>
                  </div>
                </div>
              )}

              {activeStep === 1 && (
                <div className="relative aspect-[16/10] w-full bg-[var(--wl-canvas)]">
                  <video
                    ref={stepVideoRef}
                    src="/media/ginti-launch.mp4"
                    poster="/media/step-phone.jpg"
                    autoPlay={!reduced}
                    loop
                    muted={videoMuted}
                    playsInline
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-4 rounded-2xl border border-[var(--wl-cream-border)] bg-[var(--wl-glass-dark)] px-4 py-3 backdrop-blur-md">
                    <button
                      type="button"
                      onClick={() => toggleVideoPlayback(stepVideoRef)}
                      aria-label={videoPlaying ? "Pause product video" : "Play product video"}
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[var(--wl-cream)] text-[var(--wl-charcoal-ink)]"
                    >
                      {videoPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    </button>
                    <span className="text-xs text-[var(--wl-cream-muted)]">
                      Auto Monthly Math + QR Video Walkthrough
                    </span>
                    <button
                      type="button"
                      onClick={() => setVideoMuted((m) => !m)}
                      aria-label={videoMuted ? "Unmute video" : "Mute video"}
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[var(--wl-cream-border)] text-[var(--wl-cream)]"
                    >
                      {videoMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
              )}

              {activeStep === 2 && (
                <div className="ap-dot-matrix-dark flex aspect-[16/10] flex-col justify-between p-6 sm:p-10">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="mb-2 text-xs text-[var(--wl-cream-dim)]">
                        Active daily customers
                      </div>
                      <div className="font-mono text-3xl font-semibold leading-none tabular-nums text-[var(--wl-cream)] sm:text-5xl">
                        {homeVolume} homes
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="mb-2 text-xs text-[var(--wl-cream-dim)]">
                        Settled volume per month
                      </div>
                      <div className="font-mono text-3xl font-semibold leading-none tabular-nums text-[var(--gold)] sm:text-5xl">
                        ₹{estimatedMonthlyRevenue}k
                      </div>
                    </div>
                  </div>

                  {/* Dot-Bar Earnings Curve */}
                  <div className="my-6 grid h-36 grid-cols-10 items-end gap-2">
                    {[18, 24, 32, 42, 54, 66, 76, 84, 92, 100].map((h, idx) => {
                      const active = (idx + 1) * 100 <= homeVolume + 90;
                      return (
                        <div key={idx} className="flex h-full items-end">
                          <div
                            className={`w-full rounded-t-lg transition-colors ${
                              active ? "bg-[var(--brand)]" : "bg-[var(--wl-bar-track)]"
                            }`}
                            style={{ height: `${h}%` }}
                          />
                        </div>
                      );
                    })}
                  </div>

                  <div>
                    <label htmlFor="route-scale-range" className="mb-2 block text-xs text-[var(--wl-cream-muted)]">
                      Slide route size from 100 to 1,000 daily deliveries
                    </label>
                    <input
                      id="route-scale-range"
                      type="range"
                      min={100}
                      max={1000}
                      step={50}
                      value={homeVolume}
                      onChange={(e) => setHomeVolume(Number(e.target.value))}
                      className="w-full cursor-pointer accent-[var(--gold)]"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Transition Closing Block */}
        <div className="mx-auto mt-24 max-w-3xl text-center">
          <h2 className="ap-spotlight-display text-[var(--wl-cream)]">
            It is your time to simplify daily billing.
          </h2>
          <p className="mx-auto mt-4 max-w-md text-sm text-[var(--wl-cream-muted)] sm:text-base">
            Create your route register, verify on WhatsApp, and send your first bill today.
          </p>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="mt-8 inline-flex h-12 cursor-pointer items-center gap-3 rounded-full bg-[var(--wl-cream)] px-7 text-sm font-semibold text-[var(--wl-charcoal-ink)] transition-colors hover:bg-[var(--gold)] active:scale-[0.98]"
          >
            <span>Open Register</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* SECTION 3: Light Half — 50/50 Editorial Split & Tilted iPhone Mockup */}
      <section
        id="compare"
        className="border-t border-[var(--wl-charcoal-border)] bg-[var(--wl-light-card)] px-4 py-12 text-[var(--wl-charcoal-ink)] sm:px-8 sm:py-16"
      >
        <div className="mx-auto grid max-w-[1400px] grid-cols-1 border-y border-[var(--wl-charcoal-border)] lg:grid-cols-2">
          {/* Left 50%: Horizontal Split Editorial Comparison */}
          <div className="flex flex-col divide-y divide-[var(--wl-charcoal-border)] lg:border-r lg:border-[var(--wl-charcoal-border)]">
            <div className="flex flex-1 items-center py-12 pr-6 sm:py-16">
              <h3 className="ap-editorial-h3">
                Paper notebooks lose entries every single month.
              </h3>
            </div>
            <div className="flex flex-1 items-center py-12 pr-6 sm:py-16">
              <h3 className="ap-editorial-h3">
                GinTi settles 30 days of route math in 30 seconds.
              </h3>
            </div>
          </div>

          {/* Right 50%: Rounded Tinted Card + Crisp Phone Mockup */}
          <div className="p-4 sm:p-10">
            <div className="ap-dot-matrix-light relative overflow-hidden rounded-3xl bg-[var(--wl-light-tint)] p-6 sm:p-10">
              <div className="mb-6 inline-flex items-center gap-2 rounded-full bg-[var(--wl-light-card)] px-3 py-1 text-xs font-medium text-[var(--wl-charcoal-muted)]">
                <span>Live phone preview</span>
              </div>

              <div className="mx-auto max-w-sm rounded-[36px] border-4 border-[var(--wl-charcoal-ink)] bg-[var(--wl-light-card)] p-5 shadow-2xl">
                <div className="flex items-center justify-between text-xs font-semibold text-[var(--wl-charcoal-ink)]">
                  <span>Sharma Dairy Route</span>
                  <span className="font-mono text-[var(--wl-charcoal-muted)]">9:41</span>
                </div>

                {/* Dark Overlay Summary Card Inside Phone */}
                <div className="mt-4 rounded-2xl bg-[var(--wl-canvas)] p-4 text-[var(--wl-cream)]">
                  <div className="flex items-baseline justify-between">
                    <div className="font-mono text-2xl font-semibold tabular-nums text-[var(--gold)]">
                      {rangeMetrics[chartRange].rate}
                    </div>
                    <div className="font-mono text-xs text-[var(--wl-cream-muted)]">
                      {rangeMetrics[chartRange].total}
                    </div>
                  </div>
                  <div className="text-xs text-[var(--wl-cream-dim)]">Collected on time</div>

                  <svg viewBox="0 0 220 52" className="my-3 h-12 w-full" aria-hidden="true">
                    <path
                      d="M4 44 C 48 42, 82 32, 128 24 C 165 18, 192 10, 216 6"
                      fill="none"
                      stroke="var(--brand)"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    <circle cx="212" cy="8" r="4" fill="var(--gold)" />
                  </svg>

                  <div className="flex items-center justify-between gap-1 text-xs">
                    {(["1D", "1W", "1M", "YTD", "1Y"] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setChartRange(tab)}
                        className={`cursor-pointer rounded-full px-2.5 py-1 font-mono text-xs font-medium ${
                          chartRange === tab
                            ? "bg-[var(--wl-cream)] text-[var(--wl-charcoal-ink)]"
                            : "text-[var(--wl-cream-dim)]"
                        }`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 border-b border-[var(--wl-charcoal-border)] pb-4">
                  <div>
                    <div className="text-xs text-[var(--wl-charcoal-muted)]">Monthly Bill</div>
                    <div className="font-mono text-sm font-semibold tabular-nums">
                      {rangeMetrics[chartRange].total}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[var(--wl-charcoal-muted)]">Sync State</div>
                    <div className="text-sm font-semibold">Local First</div>
                  </div>
                </div>

                <div className="mt-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between py-1">
                    <span className="font-medium">Marked 42 homes delivered</span>
                    <span className="font-semibold text-[var(--brand)]">Today</span>
                  </div>
                  <div className="flex items-center justify-between py-1">
                    <span className="font-medium">WhatsApp QR receipts sent</span>
                    <span className="font-medium text-[var(--wl-charcoal-muted)]">Paid</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: Merchant Stories 3-Up Video & Portrait Showcase Carousel */}
      <section
        id="stories"
        className="bg-[var(--wl-light-card)] px-4 py-20 text-[var(--wl-charcoal-ink)] sm:px-8 sm:py-28"
      >
        <div className="mx-auto max-w-[1400px]">
          <div className="text-center">
            <span className="inline-flex rounded-full bg-[var(--wl-light-tint)] px-4 py-1 text-xs font-medium text-[var(--wl-charcoal-muted)]">
              Merchant Stories
            </span>
            <h2 className="ap-spotlight-display mx-auto mt-5 max-w-4xl">
              Every local route runs calmer with GinTi.
            </h2>
          </div>

          <div className="mt-14 grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
            {/* Prev Preview Tile */}
            <button
              type="button"
              onClick={() => {
                setStoryVideoMode(false);
                setActiveStory((s) => (s + stories.length - 1) % stories.length);
              }}
              aria-label="Previous merchant story"
              className="hidden cursor-pointer overflow-hidden rounded-3xl bg-[var(--wl-canvas)] text-left opacity-80 transition-opacity hover:opacity-100 lg:col-span-2 lg:block"
            >
              <img
                src={stories[(activeStory + stories.length - 1) % stories.length].image}
                alt="Previous merchant"
                className="h-full w-full object-cover"
              />
            </button>

            {/* Center Expanded Spotlight Story Card (Photo / Remotion Video Toggle) */}
            <div className="grid grid-cols-1 overflow-hidden rounded-3xl bg-[var(--wl-canvas-charcoal)] text-[var(--wl-cream)] lg:col-span-8 lg:grid-cols-12">
              <div className="relative min-h-[340px] lg:col-span-6">
                {storyVideoMode ? (
                  <video
                    ref={storyVideoRef}
                    src="/media/ginti-launch.mp4"
                    poster={currentStory.image}
                    autoPlay={!reduced}
                    loop
                    muted={videoMuted}
                    playsInline
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <img
                    src={currentStory.image}
                    alt={currentStory.name}
                    className="h-full w-full object-cover"
                  />
                )}

                <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setStoryVideoMode((v) => !v)}
                    className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full bg-[var(--wl-glass-dark)] px-4 text-xs font-medium text-[var(--wl-cream)] backdrop-blur-md"
                  >
                    {storyVideoMode ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    <span>{storyVideoMode ? "View portrait" : "Watch product reel"}</span>
                  </button>
                  {storyVideoMode && (
                    <button
                      type="button"
                      onClick={() => setVideoMuted((m) => !m)}
                      aria-label="Toggle video audio"
                      className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[var(--wl-glass-dark)] text-[var(--wl-cream)] backdrop-blur-md"
                    >
                      {videoMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-6">
                <div>
                  <h3 className="text-2xl font-semibold tracking-tight">{currentStory.name}</h3>
                  <p className="mt-1 text-sm text-[var(--wl-cream-muted)]">{currentStory.role}</p>

                  <div className="mt-6 space-y-4 divide-y divide-[var(--wl-cream-border)] border-y border-[var(--wl-cream-border)] py-4">
                    <div>
                      <div className="text-xs text-[var(--wl-cream-dim)]">{currentStory.metricLabel}</div>
                      <div className="mt-1 text-base font-medium">{currentStory.metricValue}</div>
                    </div>
                    <div className="pt-3">
                      <div className="text-xs text-[var(--wl-cream-dim)]">{currentStory.channelLabel}</div>
                      <div className="mt-1 text-base font-medium">{currentStory.channelValue}</div>
                    </div>
                    <div className="pt-3">
                      <div className="text-xs text-[var(--wl-cream-dim)]">{currentStory.modeLabel}</div>
                      <div className="mt-1 text-base font-medium">{currentStory.modeValue}</div>
                    </div>
                  </div>
                </div>

                <div className="mt-6">
                  <div className="mb-3 text-xs text-[var(--wl-cream-dim)]">{currentStory.quote}</div>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(true)}
                    className="flex h-11 w-full cursor-pointer items-center justify-between rounded-full bg-[var(--wl-bar-track)] px-5 text-sm font-medium text-[var(--wl-cream)] transition-colors hover:bg-[var(--brand)] hover:text-[var(--brand-ink)]"
                  >
                    <span>Start Your Register</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Next Preview Tile */}
            <button
              type="button"
              onClick={() => {
                setStoryVideoMode(false);
                setActiveStory((s) => (s + 1) % stories.length);
              }}
              aria-label="Next merchant story"
              className="hidden cursor-pointer overflow-hidden rounded-3xl bg-[var(--wl-canvas)] text-left opacity-80 transition-opacity hover:opacity-100 lg:col-span-2 lg:block"
            >
              <img
                src={stories[(activeStory + 1) % stories.length].image}
                alt="Next merchant"
                className="h-full w-full object-cover"
              />
            </button>
          </div>

          <div className="mt-6 flex items-center justify-center gap-2">
            {stories.map((s, idx) => (
              <button
                key={s.name}
                type="button"
                aria-label={`Select story ${idx + 1}`}
                onClick={() => {
                  setStoryVideoMode(false);
                  setActiveStory(idx);
                }}
                className={`h-2 cursor-pointer rounded-full transition-colors ${
                  activeStory === idx ? "w-6 bg-[var(--wl-charcoal-ink)]" : "w-2 bg-[var(--wl-charcoal-border)]"
                }`}
              />
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 5: 3-Column Platform Capabilities Grid */}
      <section className="border-y border-[var(--wl-charcoal-border)] bg-[var(--wl-light-card)] text-[var(--wl-charcoal-ink)]">
        <div className="mx-auto grid max-w-[1400px] grid-cols-1 divide-y divide-[var(--wl-charcoal-border)] md:grid-cols-3 md:divide-x md:divide-y-0">
          {[
            { label: "Global currencies supported", val: "8" },
            { label: "Tap daily marking offline", val: "1-Tap" },
            { label: "Platform fee on QR settlements", val: "0%" },
          ].map((stat) => (
            <div key={stat.label} className="flex min-h-[280px] flex-col justify-between p-8 sm:min-h-[360px] sm:p-10">
              <div>
                <span className="inline-flex rounded-full bg-[var(--wl-light-tint)] px-3 py-1 text-xs font-medium text-[var(--wl-charcoal-muted)]">
                  {stat.label}
                </span>
              </div>
              <div className="ap-stat-num text-[var(--wl-charcoal-ink)]">{stat.val}</div>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION 6: Infinite Horizontal Rail (Everyday Supply Routes + Squircle Visuals) */}
      <section className="overflow-hidden border-b border-[var(--wl-charcoal-border)] bg-[var(--wl-light-card)] py-20 text-[var(--wl-charcoal-ink)]">
        <div className="mx-auto mb-10 max-w-[1400px] px-4 sm:px-8">
          <span className="inline-flex rounded-full bg-[var(--wl-light-tint)] px-4 py-1 text-xs font-medium text-[var(--wl-charcoal-muted)]">
            Built for daily supply
          </span>
        </div>

        <div className="py-4">
          <div className={reduced ? "flex items-center gap-8 overflow-x-auto px-4" : "ap-marquee-slow items-center gap-8"}>
            {[...legendsRail, ...legendsRail].map((item, idx) => (
              <div key={`${item.label}-${idx}`} className="flex shrink-0 items-center gap-6">
                <span className="text-4xl font-normal tracking-[-0.03em] text-[var(--wl-charcoal-ink)] sm:text-6xl">
                  {item.label}
                </span>
                <div className="h-24 w-24 overflow-hidden rounded-3xl bg-[var(--wl-light-tint)] sm:h-28 sm:w-28">
                  <img src={item.img} alt={item.label} className="h-full w-full object-cover" />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mx-auto mt-12 max-w-[1400px] px-4 sm:px-8">
          <p className="max-w-sm text-base font-medium leading-snug sm:text-xl">
            Replace fragile paper books with calm monthly settlements your customers already understand.
          </p>
          <a
            href="/download.html"
            className="mt-6 inline-flex h-11 items-center gap-2 rounded-full border border-[var(--wl-charcoal-border)] bg-[var(--wl-light-tint)] px-5 text-sm font-medium text-[var(--wl-charcoal-ink)] transition-colors hover:bg-[var(--gold)] hover:text-[var(--gold-ink)]"
          >
            <span>Explore interactive guide</span>
            <ArrowRight className="h-4 w-4" />
          </a>
        </div>
      </section>

      {/* SECTION 7: 2-Column Split FAQ Accordion */}
      <section
        id="faq"
        className="bg-[var(--wl-light-card)] px-4 py-20 text-[var(--wl-charcoal-ink)] sm:px-8 sm:py-28"
      >
        <div className="mx-auto grid max-w-[1400px] grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2 className="ap-editorial-h3">Most Asked Questions.</h2>
          </div>

          <div className="lg:col-span-7">
            <div className="flex items-center justify-between border-b border-[var(--wl-charcoal-border)] pb-4 text-xs text-[var(--wl-charcoal-muted)]">
              <span>Showing 5 core questions</span>
              <a
                href="/support"
                className="inline-flex items-center gap-2 rounded-full border border-[var(--wl-charcoal-border)] bg-[var(--wl-light-tint)] px-4 py-1.5 font-medium text-[var(--wl-charcoal-ink)] transition-colors hover:bg-[var(--gold)]"
              >
                <span>Help desk</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>

            <div className="divide-y divide-[var(--wl-charcoal-border)] border-b border-[var(--wl-charcoal-border)]">
              {faqs.map((item, idx) => {
                const open = openFaq === idx;
                return (
                  <div key={item.q} className="py-5">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(open ? null : idx)}
                      className="flex w-full cursor-pointer items-center justify-between gap-4 text-left"
                    >
                      <span className="text-base font-medium sm:text-lg">{item.q}</span>
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--wl-light-tint)] text-[var(--wl-charcoal-ink)]">
                        {open ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                      </span>
                    </button>
                    {open && (
                      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--wl-charcoal-muted)]">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 8: Atmospheric Landscape CTA Banner + 4-Column Dark Footer */}
      <footer id="footer" className="bg-[var(--wl-canvas)] text-[var(--wl-cream)]">
        <div className="relative min-h-[540px] overflow-hidden px-4 py-16 sm:px-8 sm:py-24">
          <img
            src="/media/footer-horizon.jpg"
            alt="Calm dusk horizon"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-85"
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: "linear-gradient(180deg, transparent 25%, var(--wl-canvas) 100%)",
            }}
          />

          <div className="relative z-10 mx-auto grid max-w-[1400px] grid-cols-1 items-start gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <h2 className="ap-editorial-h3 max-w-md text-[var(--wl-cream)]">
                Run every daily route with one tap.
              </h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="mt-6 inline-flex h-12 cursor-pointer items-center gap-3 rounded-full bg-[var(--wl-glass-dark)] px-6 text-sm font-semibold text-[var(--wl-cream)] backdrop-blur-md transition-colors hover:bg-[var(--brand)] hover:text-[var(--brand-ink)]"
              >
                <span>Open Register</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="hidden justify-end lg:col-span-5 lg:flex">
              <div className="w-64 rounded-3xl border-4 border-[var(--wl-charcoal-ink)] bg-[var(--wl-cream)] p-4 text-[var(--wl-charcoal-ink)] shadow-2xl">
                <div className="text-xs font-semibold text-[var(--wl-charcoal-muted)]">
                  Route Summary
                </div>
                <div className="mt-1 text-sm font-bold">Morning Milk and Tiffin</div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--wl-charcoal-muted)]">
                  Mark 42 customer entries in one tap and dispatch WhatsApp monthly invoices.
                </p>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="mt-4 w-full cursor-pointer rounded-full bg-[var(--wl-charcoal-ink)] py-2 text-xs font-semibold text-[var(--wl-cream)]"
                >
                  Open Live Ledger
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 4-Column Legal & Route Links */}
        <div className="mx-auto max-w-[1400px] px-4 pb-12 pt-8 sm:px-8">
          <div className="grid grid-cols-2 gap-8 border-t border-[var(--wl-cream-border)] pt-12 md:grid-cols-4">
            <div className="space-y-2 text-sm">
              <div className="mb-3 font-medium text-[var(--wl-cream-dim)]">Product</div>
              <a href="#steps" className="block hover:text-[var(--gold)]">Workflow</a>
              <a href="#compare" className="block hover:text-[var(--gold)]">Live Preview</a>
              <a href="#stories" className="block hover:text-[var(--gold)]">Merchant Stories</a>
              <a href="/download.html" className="block hover:text-[var(--gold)]">Android Overview</a>
            </div>
            <div className="space-y-2 text-sm">
              <div className="mb-3 font-medium text-[var(--wl-cream-dim)]">Access</div>
              <a href="/login" className="block hover:text-[var(--gold)]">
                Existing User Login
              </a>
              <button type="button" onClick={() => setDrawerOpen(true)} className="block cursor-pointer hover:text-[var(--gold)]">
                First-Time OTP Sign Up
              </button>
              <a href="/support" className="block hover:text-[var(--gold)]">Support Center</a>
              <a href="/admin" className="block hover:text-[var(--gold)]">Admin 2FA</a>
            </div>
            <div className="space-y-2 text-sm">
              <div className="mb-3 font-medium text-[var(--wl-cream-dim)]">Security</div>
              <p className="text-xs text-[var(--wl-cream-dim)]">
                Local offline storage, CSP headers, and server-only WhatsApp OTP keys.
              </p>
            </div>
            <div className="space-y-2 text-sm md:text-right">
              <div className="mb-3 font-medium text-[var(--wl-cream-dim)]">Owner</div>
              <span className="block text-[var(--gold)]">Owner - Anant</span>
              <span className="block text-xs text-[var(--wl-cream-dim)]">GinTi Global Ledger</span>
            </div>
          </div>

          <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--wl-cream-border)] pt-6 text-xs text-[var(--wl-cream-dim)]">
            <p className="max-w-3xl leading-relaxed">
              GinTi helps daily delivery, dairy, tiffin, water supply, and coaching businesses keep transparent accounts offline and collect payments without commission.
            </p>
            <div className="flex items-center gap-3 font-bold text-[var(--wl-cream)]">
              <GinTiTallyMark size={28} />
              <span className="text-base">GinTi</span>
            </div>
          </div>
        </div>
      </footer>

      {/* Slide-Over Paper Drawer: WhatsApp OTP Sign-In & Business Profile Setup */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget && !state.session) setDrawerOpen(false);
            }}
            className="fixed inset-0 z-50 flex justify-end bg-[var(--wl-scrim)] p-3 backdrop-blur-sm"
          >
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={TRANSITION_STANDARD}
              className="wl-drawer h-full w-full max-w-md overflow-y-auto rounded-3xl bg-[var(--wl-cream)] p-6 text-[var(--wl-charcoal-ink)] shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[var(--wl-charcoal-border)] pb-4">
                <div className="flex items-center gap-2 font-bold">
                  <Globe className="h-4 w-4 text-[var(--brand)]" />
                  <span>{!state.session ? "GinTi Account" : "Business details"}</span>
                </div>
                {!state.session && (
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    aria-label="Close sign in drawer"
                    className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[var(--wl-charcoal-border)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="mt-5">
                <AuthFlowPanel initialMode="signup" />
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
