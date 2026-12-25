"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Umbrella,
  WifiOff,
  X,
} from "lucide-react";
import {
  GoldenTick,
  ProgressButton,
  SPRING_SQUASH,
  triggerHapticTap,
} from "@/components/MotionControls";
import { useGinTi } from "@/components/GinTiProvider";
import { formatMoney, shiftDateISO, todayISO } from "@/lib/billing";
import { PLAN_LABELS, t } from "@/lib/i18n";

export default function EntryPage() {
  const { state, isOnline, setEntry, markAllPresent } = useGinTi();
  const lang = state.profile.language;
  const currency = state.profile.currency || "INR";
  const copy = t(lang);
  const [date, setDate] = useState(todayISO());
  const [markState, setMarkState] = useState<"idle" | "loading" | "done">("idle");

  function handleMarkAll() {
    triggerHapticTap();
    setMarkState("loading");
    markAllPresent(date);
    setTimeout(() => {
      setMarkState("done");
      setTimeout(() => setMarkState("idle"), 1100);
    }, 320);
  }

  function handleDeliver(customerId: string, quantity: number) {
    triggerHapticTap();
    setEntry(customerId, date, "delivered", quantity);
  }

  const activeCustomers = useMemo(
    () => state.customers.filter((c) => c.active),
    [state.customers]
  );

  const dayMap = useMemo(() => {
    const map = new Map<string, (typeof state.entries)[number]>();
    state.entries.filter((e) => e.date === date).forEach((e) => map.set(e.customerId, e));
    return map;
  }, [state.entries, date]);

  const markedCount = useMemo(() => {
    return activeCustomers.filter((c) => dayMap.has(c.id)).length;
  }, [activeCustomers, dayMap]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{copy.entry.title}</h1>
          <p className="mt-1 text-xs font-medium text-[var(--ink-muted)]">
            {copy.entry.markedCount(markedCount, activeCustomers.length)}
          </p>
        </div>

        <ProgressButton
          idleLabel={copy.entry.markAll}
          loadingLabel={lang === "hi" ? "मार्क हो रहा…" : "Marking…"}
          doneLabel={lang === "hi" ? "सब मार्क!" : "All marked"}
          icon={<CheckCheck className="h-4 w-4" />}
          state={markState}
          onClick={handleMarkAll}
          disabled={activeCustomers.length === 0}
          className="text-sm"
        />
      </div>

      {!isOnline && (
        <div className="flex items-center gap-2 rounded-xl border border-[var(--warn)]/30 bg-[var(--warn-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--warn)]">
          <WifiOff className="h-4 w-4 shrink-0" />
          {copy.entry.savedOffline}
        </div>
      )}

      {/* Date Bar — lets vendors fix past dates effortlessly */}
      <div className="card flex items-center justify-between gap-2 p-2.5">
        <button
          type="button"
          onClick={() => setDate((d) => shiftDateISO(d, -1))}
          aria-label="Previous day"
          className="btn-secondary !min-h-[40px] !px-2.5"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="input !min-h-[40px] !w-auto font-mono text-sm"
          />
          {date !== todayISO() && (
            <button
              type="button"
              onClick={() => setDate(todayISO())}
              className="btn-secondary !min-h-[40px] !px-3 text-xs"
            >
              {copy.entry.today}
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setDate((d) => shiftDateISO(d, 1))}
          aria-label="Next day"
          className="btn-secondary !min-h-[40px] !px-2.5"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {activeCustomers.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="text-sm text-[var(--ink-secondary)]">{copy.entry.noCustomers}</p>
          <Link href="/customers" className="btn-primary mt-4 inline-flex text-sm">
            <Plus className="h-4 w-4" />
            {copy.customers.add}
          </Link>
        </div>
      ) : (
        <div className="space-y-2.5">
          {activeCustomers.map((cust) => {
            const entry = dayMap.get(cust.id);
            const status = entry?.status;
            const qty = entry?.quantity ?? 1;

            return (
              <div
                key={cust.id}
                className={`card p-3.5 transition-colors ${
                  status === "delivered"
                    ? "!border-[var(--brand)]/45 bg-[var(--brand-soft)]/30"
                    : status === "leave"
                      ? "!border-[var(--warn)]/40 bg-[var(--warn-soft)]/25"
                      : ""
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{cust.name}</div>
                    <div className="text-xs text-[var(--ink-muted)]">
                      {PLAN_LABELS[cust.plan][lang]} · {formatMoney(cust.rate, currency)}/{cust.unit}
                    </div>
                  </div>

                  {/* Action Controls */}
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Quantity Stepper */}
                    <div className="inline-flex items-center rounded-xl border border-[var(--border-strong)] bg-[var(--surface)]">
                      <button
                        type="button"
                        onClick={() => setEntry(cust.id, date, "delivered", Math.max(0.5, (status === "delivered" ? qty : 1) - 0.5))}
                        aria-label="Decrease quantity"
                        className="flex h-10 w-9 items-center justify-center rounded-l-xl hover:bg-[var(--elevated)] cursor-pointer"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-[48px] text-center font-mono text-xs font-semibold tabular-nums">
                        {status === "delivered" ? qty : status === "leave" ? "—" : 1}{" "}
                        {status !== "leave" ? cust.unit : ""}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEntry(cust.id, date, "delivered", (status === "delivered" ? qty : 0.5) + 0.5)}
                        aria-label="Increase quantity"
                        className="flex h-10 w-9 items-center justify-center rounded-r-xl hover:bg-[var(--elevated)] cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <motion.button
                      type="button"
                      whileTap={{ scaleX: 1.12, scaleY: 0.88 }}
                      transition={SPRING_SQUASH}
                      onClick={() => handleDeliver(cust.id, status === "delivered" ? qty : 1)}
                      className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold cursor-pointer ${
                        status === "delivered"
                          ? "bg-[var(--brand)] text-[var(--brand-ink)]"
                          : "border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink-secondary)]"
                      }`}
                    >
                      {status === "delivered" ? (
                        <span className="text-[var(--gold)]">
                          <GoldenTick size={15} />
                        </span>
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      {copy.entry.delivered}
                    </motion.button>

                    <motion.button
                      type="button"
                      whileTap={{ scaleX: 1.12, scaleY: 0.88 }}
                      transition={SPRING_SQUASH}
                      onClick={() => setEntry(cust.id, date, "leave", 0)}
                      className={`inline-flex h-10 items-center gap-1 rounded-xl px-2.5 text-xs font-semibold cursor-pointer ${
                        status === "leave"
                          ? "bg-[var(--warn)] text-white"
                          : "border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink-secondary)]"
                      }`}
                    >
                      <Umbrella className="h-3.5 w-3.5" />
                      {copy.entry.leave}
                    </motion.button>

                    <motion.button
                      type="button"
                      whileTap={{ scaleX: 1.12, scaleY: 0.88 }}
                      transition={SPRING_SQUASH}
                      onClick={() => setEntry(cust.id, date, "absent", 0)}
                      aria-label={copy.entry.absent}
                      className={`inline-flex h-10 w-10 items-center justify-center rounded-xl cursor-pointer ${
                        status === "absent"
                          ? "bg-[var(--danger)] text-white"
                          : "border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink-muted)]"
                      }`}
                    >
                      <X className="h-4 w-4" />
                    </motion.button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
