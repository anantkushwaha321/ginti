"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight, CheckSquare, Download, MessageCircle, Plus } from "lucide-react";
import { CountUpMetric } from "@/components/MotionControls";
import { useGinTi } from "@/components/GinTiProvider";
import {
  billsToCsv,
  buildBillMessage,
  buildWhatsAppUrl,
  computeMonthlyBill,
  currentMonthISO,
  formatMoney,
  formatMonthLabel,
  shiftDateISO,
  todayISO,
} from "@/lib/billing";
import { t } from "@/lib/i18n";
import { downloadTextFile } from "@/lib/storage";

export default function DashboardPage() {
  const { state } = useGinTi();
  const lang = state.profile.language;
  const currency = state.profile.currency || "INR";
  const dialCode = state.profile.dialCode || "+91";
  const copy = t(lang);
  const today = todayISO();
  const month = currentMonthISO();

  const stats = useMemo(() => {
    const activeCustomers = state.customers.filter((c) => c.active);
    const todayEntries = state.entries.filter(
      (e) => e.date === today && e.status === "delivered"
    ).length;

    const bills = state.customers.map((c) =>
      computeMonthlyBill(c, month, state.entries, state.payments, state.adjustments, {
        currency,
        taxRate: state.profile.taxRate,
      })
    );

    const monthEarned = bills.reduce((s, b) => s + b.baseAmount + b.taxAmount, 0);
    const totalCollected = bills.reduce((s, b) => s + b.paidAmount + b.advanceApplied, 0);
    const totalDue = bills.reduce((s, b) => s + b.netDue, 0);
    const defaulters = bills
      .filter((b) => b.netDue > 0)
      .sort((a, b) => b.netDue - a.netDue);

    // Real 7-day delivery volume for the main chart
    const weekSeries = Array.from({ length: 7 }, (_, idx) => {
      const iso = shiftDateISO(today, idx - 6);
      const count = state.entries.filter(
        (e) => e.date === iso && e.status === "delivered"
      ).length;
      const dt = new Date(`${iso}T00:00:00`);
      const label = new Intl.DateTimeFormat(lang === "hi" ? "hi-IN" : "en-US", {
        weekday: "short",
      }).format(dt);
      return { iso, label, count, isToday: idx === 6 };
    });
    const weekPeak = Math.max(1, ...weekSeries.map((d) => d.count));

    return {
      activeCount: activeCustomers.length,
      todayEntries,
      monthEarned,
      totalCollected,
      totalDue,
      defaulters,
      bills,
      weekSeries,
      weekPeak,
    };
  }, [state, today, month, currency, lang]);

  const todayPct = stats.activeCount > 0 ? Math.round((stats.todayEntries / stats.activeCount) * 100) : 0;
  const collectionTotal = stats.totalCollected + stats.totalDue;
  const collectedPct = collectionTotal > 0 ? Math.round((stats.totalCollected / collectionTotal) * 100) : 0;

  function exportCsv() {
    downloadTextFile(`ginti-invoices-${month}.csv`, billsToCsv(stats.bills), "text/csv;charset=utf-8");
  }

  return (
    <div className="space-y-6">
      {/* Quiet Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[var(--brand)]">
            {formatMonthLabel(month, lang)}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            {state.profile.name}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/entry" className="btn-primary text-sm">
            <CheckSquare className="h-4 w-4" />
            {copy.dashboard.markToday}
          </Link>
          <button type="button" onClick={exportCsv} className="btn-secondary text-sm">
            <Download className="h-4 w-4" />
            {copy.dashboard.exportCsv}
          </button>
        </div>
      </div>

      {/* Quiet Metric Strip — pure figures + honest comparisons (Unslop § 7) */}
      <div className="grid grid-cols-2 divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-[var(--ink-muted)]">{copy.dashboard.todayEntries}</div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
            <CountUpMetric value={stats.todayEntries} />
            <span className="ml-1 text-sm font-normal text-[var(--ink-muted)]">
              / {stats.activeCount}
            </span>
          </div>
          <div className="mt-1 text-xs text-[var(--ink-muted)]">
            <span className="font-mono tabular-nums">{todayPct}%</span> complete
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-[var(--ink-muted)]">{copy.dashboard.monthEarned}</div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
            <CountUpMetric
              value={stats.monthEarned}
              format={(n) => formatMoney(n, currency)}
            />
          </div>
          <div className="mt-1 text-xs text-[var(--ink-muted)]">{currency} this month</div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-[var(--ink-muted)]">{copy.dashboard.totalDue}</div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-[var(--danger-text)]">
            <CountUpMetric
              value={stats.totalDue}
              format={(n) => formatMoney(n, currency)}
            />
          </div>
          <div className="mt-1 text-xs text-[var(--ink-muted)]">
            {stats.totalDue > 0 ? "Pending balance" : "All settled"}
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-[var(--ink-muted)]">{copy.dashboard.defaulters}</div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-[var(--danger-text)]">
            <CountUpMetric value={stats.defaulters.length} />
          </div>
          <div className="mt-1 text-xs text-[var(--ink-muted)]">Open accounts</div>
        </div>
      </div>

      {/* Asymmetric 7/5 Split: Main 7-Day Route Chart + Collection Ratio & Shortcuts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Main Chart (largest visual element on screen, muted grid, 1 accent) */}
        <section className="card p-5 lg:col-span-7">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold">
                {lang === "hi" ? "पिछले 7 दिन की डिलीवरी" : "Last 7 days activity"}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                {lang === "hi" ? "रोज़ाना मार्क की गई एंट्री" : "Delivered entries logged per day"}
              </p>
            </div>
            <Link href="/entry" className="text-xs font-semibold text-[var(--brand)] hover:underline">
              {copy.dashboard.markToday}
            </Link>
          </div>

          <div className="mt-6 grid h-36 grid-cols-7 items-end gap-2 border-b border-[var(--border)] pb-2">
            {stats.weekSeries.map((day) => {
              const ratio = Math.max(0.08, day.count / stats.weekPeak);
              return (
                <div key={day.iso} className="flex h-full flex-col items-center justify-end gap-1.5">
                  <span className="font-mono text-xs tabular-nums text-[var(--ink-muted)]">
                    {day.count > 0 ? day.count : ""}
                  </span>
                  <div className="flex h-24 w-full items-end justify-center">
                    <div
                      className={`w-full max-w-[32px] origin-bottom rounded-t-lg transition-transform duration-300 ${
                        day.isToday
                          ? "bg-[var(--brand)]"
                          : day.count > 0
                            ? "bg-[var(--ink-secondary)]"
                            : "bg-[var(--elevated)]"
                      }`}
                      style={{ height: "100%", transform: `scaleY(${ratio})` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-2 grid grid-cols-7 gap-2 text-center">
            {stats.weekSeries.map((day) => (
              <span
                key={day.iso}
                className={`text-xs ${
                  day.isToday ? "font-semibold text-[var(--brand)]" : "text-[var(--ink-muted)]"
                }`}
              >
                {day.label}
              </span>
            ))}
          </div>
        </section>

        {/* Right: Collection Health Bar + Concise Navigation List */}
        <section className="card flex flex-col justify-between p-5 lg:col-span-5">
          <div>
            <div className="flex items-baseline justify-between">
              <h2 className="text-sm font-bold">
                {lang === "hi" ? "मासिक वसूली स्थिति" : "Collection health"}
              </h2>
              <span className="font-mono text-xs font-semibold tabular-nums text-[var(--ink-secondary)]">
                {collectedPct}%
              </span>
            </div>

            <div className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-[var(--danger-soft)]">
              <div
                className="h-full w-full origin-left bg-[var(--gold)] transition-transform duration-300"
                style={{ transform: `scaleX(${collectedPct / 100})` }}
              />
            </div>

            <div className="mt-3 flex items-center justify-between text-xs">
              <div>
                <span className="inline-block h-2 w-2 rounded-full bg-[var(--gold)] mr-1.5" />
                <span className="text-[var(--ink-muted)]">Collected </span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatMoney(stats.totalCollected, currency)}
                </span>
              </div>
              <div>
                <span className="inline-block h-2 w-2 rounded-full bg-[var(--danger)] mr-1.5" />
                <span className="text-[var(--ink-muted)]">Due </span>
                <span className="font-mono font-semibold tabular-nums text-[var(--danger-text)]">
                  {formatMoney(stats.totalDue, currency)}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-5 divide-y divide-[var(--border)] border-t border-[var(--border)]">
            <Link
              href="/entry"
              className="flex items-center justify-between py-3 text-sm font-medium hover:text-[var(--brand)]"
            >
              <span>{copy.dashboard.markToday}</span>
              <ArrowRight className="h-4 w-4 text-[var(--ink-muted)]" />
            </Link>
            <Link
              href="/customers"
              className="flex items-center justify-between py-3 text-sm font-medium hover:text-[var(--brand)]"
            >
              <span>{copy.dashboard.addCustomer}</span>
              <ArrowRight className="h-4 w-4 text-[var(--ink-muted)]" />
            </Link>
            <Link
              href="/bills"
              className="flex items-center justify-between py-3 text-sm font-medium hover:text-[var(--brand)]"
            >
              <span>{copy.dashboard.viewBills}</span>
              <ArrowRight className="h-4 w-4 text-[var(--ink-muted)]" />
            </Link>
          </div>
        </section>
      </div>

      {/* Empty State or Pending Payments List */}
      {state.customers.length === 0 ? (
        <div className="card p-8 text-center">
          <h2 className="text-lg font-bold">{copy.dashboard.emptyTitle}</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-[var(--ink-secondary)]">
            {copy.dashboard.emptySub}
          </p>
          <Link href="/customers" className="btn-primary mt-5 inline-flex text-sm">
            <Plus className="h-4 w-4" />
            {copy.dashboard.addCustomer}
          </Link>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
            <h2 className="text-sm font-bold">{copy.dashboard.defaulterHeading}</h2>
            <span className="font-mono text-xs font-semibold tabular-nums text-[var(--ink-muted)]">
              {stats.defaulters.length}
            </span>
          </div>
          {stats.defaulters.length === 0 ? (
            <p className="p-6 text-center text-sm text-[var(--ink-muted)]">
              {copy.dashboard.allClear}
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {stats.defaulters.slice(0, 8).map((bill) => {
                const msg = buildBillMessage(bill, state.profile, lang);
                const waUrl = buildWhatsAppUrl(bill.customer.phone, msg, dialCode);
                return (
                  <div
                    key={bill.customer.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold">{bill.customer.name}</div>
                      <div className="text-xs text-[var(--ink-muted)]">
                        {bill.customer.phone} · {bill.totalQuantity} {bill.customer.unit}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-[var(--danger)] px-2.5 py-1 font-mono text-sm font-bold tabular-nums text-[var(--danger-ink)]">
                        {formatMoney(bill.netDue, currency)}
                      </span>
                      {bill.customer.phone && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-secondary !min-h-[36px] !px-2.5 text-xs text-[var(--brand)]"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          {copy.dashboard.remind}
                        </a>
                      )}
                      <Link href="/bills" className="btn-secondary !min-h-[36px] !px-2.5 text-xs">
                        {copy.dashboard.recordPay}
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
