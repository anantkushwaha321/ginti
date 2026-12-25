"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from "framer-motion";
import { Loader2, Search, X } from "lucide-react";
import { GinTiTallyMark } from "./GinTiLogo";

/* Every animation stays inside 200ms - 400ms, GPU-only transforms/opacity */
export const EASE_WARM = [0.22, 1, 0.36, 1] as const;
export const TRANSITION_STANDARD = { duration: 0.26, ease: EASE_WARM };
export const SPRING_SNAPPY = { duration: 0.26, ease: EASE_WARM };
export const SPRING_SQUASH = { duration: 0.2, ease: EASE_WARM };

export function triggerHapticTap(): void {
  if (typeof window === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  try {
    navigator.vibrate?.(16);
  } catch {
    // Ignore unsupported devices
  }
}

export function GinTiMotionRoot({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

/** Smooth 320ms RAF number count-up respecting prefers-reduced-motion */
export function CountUpMetric({
  value,
  format,
}: {
  value: number;
  format?: (n: number) => string;
}) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(0);

  useEffect(() => {
    if (reduced) {
      setDisplay(value);
      prevRef.current = value;
      return;
    }
    const startVal = prevRef.current;
    const diff = value - startVal;
    if (Math.abs(diff) < 0.001) {
      setDisplay(value);
      return;
    }
    const duration = 320;
    const t0 = performance.now();
    let raf = 0;

    function tick(now: number) {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const next = startVal + diff * eased;
      setDisplay(next);
      if (p < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setDisplay(value);
        prevRef.current = value;
      }
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, reduced]);

  if (format) return <>{format(display)}</>;
  return <>{Math.round(display)}</>;
}

/** Golden animated checkmark tick for Delivered & Payment Success */
export function GoldenTick({ size = 18 }: { size?: number }) {
  const reduced = useReducedMotion();
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <motion.path
        d="M5 13l4 4L19 7"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={reduced ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.24, ease: EASE_WARM }}
      />
    </svg>
  );
}

/** Payment Received golden confirmation pill (280ms enter, auto-clears cleanly) */
export function PaymentSuccessToast({ visible, label }: { visible: boolean; label: string }) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 14, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.96 }}
          transition={TRANSITION_STANDARD}
          className="fixed bottom-20 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-[var(--gold)] px-4 py-2 text-xs font-semibold text-[var(--gold-ink)] shadow-lg md:bottom-8"
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--gold-ink)] text-[var(--gold)]">
            <GoldenTick size={13} />
          </span>
          <span>{label}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** 1. Toggle Squash — tactile 200ms squash-and-stretch on tap */
export function SquashButton({
  children,
  className = "",
  onClick,
  ariaLabel,
  type = "button",
  disabled = false,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  ariaLabel?: string;
  type?: "button" | "submit";
  disabled?: boolean;
}) {
  return (
    <motion.button
      type={type}
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel}
      whileTap={{ scaleX: 1.12, scaleY: 0.88 }}
      transition={SPRING_SQUASH}
      className={className}
    >
      {children}
    </motion.button>
  );
}

/** 2. Pill Glide (+ Toggle Squash) — shared layoutId pill gliding smoothly (240ms) */
export function GlideTabs<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  className = "",
}: {
  options: { id: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  layoutId: string;
  className?: string;
}) {
  return (
    <div
      className={`inline-flex rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-1 ${className}`}
      role="tablist"
    >
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <motion.button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.id)}
            whileTap={{ scaleX: 1.1, scaleY: 0.9 }}
            transition={SPRING_SQUASH}
            className={`relative z-10 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
              active ? "text-[var(--brand-ink)]" : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={SPRING_SNAPPY}
                className="absolute inset-0 -z-10 rounded-xl bg-[var(--brand)]"
              />
            )}
            {opt.label}
          </motion.button>
        );
      })}
    </div>
  );
}

/** 3. Button to Progress — idle -> progress sweep (320ms) -> golden checkmark confirmation */
export function ProgressButton({
  idleLabel,
  loadingLabel = "Saving…",
  doneLabel = "Done",
  icon,
  state = "idle",
  type = "button",
  onClick,
  disabled = false,
  className = "",
}: {
  idleLabel: string;
  loadingLabel?: string;
  doneLabel?: string;
  icon?: React.ReactNode;
  state?: "idle" | "loading" | "done";
  type?: "button" | "submit";
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <motion.button
      type={type}
      disabled={disabled || state === "loading"}
      onClick={onClick}
      whileTap={{ scaleX: 1.04, scaleY: 0.95 }}
      transition={SPRING_SQUASH}
      className={`btn-primary relative overflow-hidden ${className} ${
        disabled ? "opacity-50" : ""
      }`}
    >
      {state === "loading" && (
        <motion.span
          aria-hidden="true"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.34, ease: "easeInOut" }}
          className="absolute inset-0 origin-left bg-black/15"
        />
      )}
      {state === "loading" ? (
        <span className="relative z-10 inline-flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>{loadingLabel}</span>
        </span>
      ) : state === "done" ? (
        <motion.span
          key="done"
          initial={{ opacity: 0.85, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={TRANSITION_STANDARD}
          className="relative z-10 inline-flex items-center gap-1.5 text-[var(--gold)]"
        >
          <GoldenTick size={17} />
          <span className="text-[var(--brand-ink)]">{doneLabel}</span>
        </motion.span>
      ) : (
        <span className="relative z-10 inline-flex items-center gap-2">
          {icon}
          <span>{idleLabel}</span>
        </span>
      )}
    </motion.button>
  );
}

/** 4. Hold to Confirm — deliberate press-and-hold bar preventing accidental destructive clicks */
export function HoldToConfirmButton({
  label,
  holdingLabel = "Keep holding…",
  confirmedLabel = "Confirmed",
  icon,
  holdMs = 1150,
  onConfirm,
  className = "",
}: {
  label: string;
  holdingLabel?: string;
  confirmedLabel?: string;
  icon?: React.ReactNode;
  holdMs?: number;
  onConfirm: () => void;
  className?: string;
}) {
  const [holding, setHolding] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  function startHold() {
    if (confirmed) return;
    setHolding(true);
    timerRef.current = setTimeout(() => {
      setHolding(false);
      setConfirmed(true);
      triggerHapticTap();
      onConfirm();
      setTimeout(() => setConfirmed(false), 1200);
    }, holdMs);
  }

  function cancelHold() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setHolding(false);
  }

  return (
    <motion.button
      type="button"
      onPointerDown={startHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && !e.repeat) {
          e.preventDefault();
          startHold();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === "Enter" || e.key === " ") cancelHold();
      }}
      whileTap={{ scale: 0.98 }}
      transition={SPRING_SQUASH}
      className={`btn-secondary relative select-none overflow-hidden ${className}`}
    >
      {holding && (
        <motion.span
          aria-hidden="true"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: holdMs / 1000, ease: "linear" }}
          className="absolute inset-0 origin-left bg-[var(--danger-soft)]"
        />
      )}
      <span className="relative z-10 inline-flex items-center gap-2">
        {icon}
        <span>{confirmed ? confirmedLabel : holding ? holdingLabel : label}</span>
      </span>
    </motion.button>
  );
}

/** 5. Splash Screen + Skeleton Handoff (Autopilot preloader geometry + sculpted GinTi mark + live %) */
export function SplashAndSkeletonScreen() {
  const reduced = useReducedMotion();
  const [pct, setPct] = useState(reduced ? 100 : 12);

  useEffect(() => {
    if (reduced) return;
    let frame = 0;
    const id = setInterval(() => {
      frame += 1;
      setPct((prev) => Math.min(100, prev + (frame < 4 ? 18 : 24)));
    }, 85);
    return () => clearInterval(id);
  }, [reduced]);

  return (
    <div className="fixed inset-0 z-50 flex min-h-screen flex-col justify-between bg-[var(--wl-canvas)] p-6 text-[var(--wl-cream)] sm:p-10">
      <div />
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-6 sm:grid-cols-3">
        <div className="text-center text-sm font-medium text-[var(--wl-cream-muted)] sm:text-left">
          Instant control over daily routes.
        </div>
        <div className="flex flex-col items-center justify-center">
          <motion.div
            initial={reduced ? false : { scale: 0.9, opacity: 0.5 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.26, ease: EASE_WARM }}
            className="flex h-20 w-20 items-center justify-center rounded-3xl border border-[var(--wl-cream-border)] bg-[var(--wl-canvas-charcoal)]"
          >
            <GinTiTallyMark size={48} animated />
          </motion.div>
        </div>
        <div className="text-center text-lg font-bold tracking-tight sm:text-right">GinTi</div>
      </div>
      <div className="text-center font-mono text-xs tabular-nums text-[var(--wl-cream-dim)]">
        {pct}%
      </div>
    </div>
  );
}

/** 6. Origin-Aware Menu / Modal — 240ms directional expand */
export function OriginModal({
  open,
  onClose,
  origin = "center",
  children,
}: {
  open: boolean;
  onClose: () => void;
  origin?: "center" | "top-right" | "bottom";
  children: React.ReactNode;
}) {
  const originClass =
    origin === "top-right"
      ? "origin-top-right"
      : origin === "bottom"
        ? "origin-bottom"
        : "origin-center";

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--modal-scrim)] p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 4 }}
            transition={TRANSITION_STANDARD}
            className={`w-full max-w-md ${originClass}`}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** 7. Search Expand — focused search container smoothly expands cleanly in 240ms */
export function ExpandableSearch({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
}) {
  const [focused, setFocused] = useState(false);
  const expanded = focused || value.length > 0;

  return (
    <motion.div
      animate={{ scale: expanded ? 1.01 : 1 }}
      transition={TRANSITION_STANDARD}
      className="relative flex-1 min-w-[200px]"
    >
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
      <input
        value={value}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="input !pl-10 !pr-9"
      />
      <AnimatePresence>
        {value.length > 0 && (
          <motion.button
            type="button"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={SPRING_SQUASH}
            onClick={() => onChange("")}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--elevated)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </motion.button>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
