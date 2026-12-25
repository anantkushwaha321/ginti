"use client";

import { useMemo, useState } from "react";
import { Archive, Edit3, Plus, RotateCcw, X } from "lucide-react";
import {
  ExpandableSearch,
  GlideTabs,
  HoldToConfirmButton,
  OriginModal,
  ProgressButton,
} from "@/components/MotionControls";
import { useGinTi } from "@/components/GinTiProvider";
import { currencySymbol, formatMoney } from "@/lib/billing";
import { PLAN_LABELS, t } from "@/lib/i18n";
import type { Customer, CustomerPlan } from "@/lib/types";

export default function CustomersPage() {
  const { state, addCustomer, updateCustomer, toggleCustomerActive } = useGinTi();
  const lang = state.profile.language;
  const currency = state.profile.currency || "INR";
  const sym = currencySymbol(currency);
  const copy = t(lang);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"active" | "closed">("active");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "loading" | "done">("idle");

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [plan, setPlan] = useState<CustomerPlan>("daily");
  const [rate, setRate] = useState("60");
  const [unit, setUnit] = useState(state.profile.defaultUnit || "Unit");
  const [openingBalance, setOpeningBalance] = useState("0");
  const [notes, setNotes] = useState("");

  function openNew() {
    setEditing(null);
    setName("");
    setPhone("");
    setAddress("");
    setPlan("daily");
    setRate(currency === "INR" ? "60" : "15");
    setUnit(state.profile.defaultUnit || "Unit");
    setOpeningBalance("0");
    setNotes("");
    setModalOpen(true);
  }

  function openEdit(c: Customer) {
    setEditing(c);
    setName(c.name);
    setPhone(c.phone);
    setAddress(c.address);
    setPlan(c.plan);
    setRate(String(c.rate));
    setUnit(c.unit);
    setOpeningBalance(String(c.openingBalance));
    setNotes(c.notes || "");
    setModalOpen(true);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaveState("loading");
    const payload = {
      name: name.trim(),
      phone: phone.trim().slice(0, 20),
      address: address.trim(),
      plan,
      rate: Math.max(0, Number(rate) || 0),
      unit: unit.trim() || "Unit",
      openingBalance: Math.max(0, Number(openingBalance) || 0),
      notes: notes.trim(),
    };
    if (editing) updateCustomer(editing.id, payload);
    else addCustomer(payload);
    setTimeout(() => {
      setSaveState("done");
      setTimeout(() => {
        setSaveState("idle");
        setModalOpen(false);
      }, 360);
    }, 320);
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.customers.filter((c) => {
      if (filter === "active" && !c.active) return false;
      if (filter === "closed" && c.active) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q)
      );
    });
  }, [state.customers, search, filter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{copy.customers.title}</h1>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            {state.customers.filter((c) => c.active).length} {copy.customers.active} ·{" "}
            {state.customers.filter((c) => !c.active).length} {copy.customers.closed}
          </p>
        </div>
        <button type="button" onClick={openNew} className="btn-primary text-sm">
          <Plus className="h-4 w-4" />
          {copy.customers.add}
        </button>
      </div>

      {/* Expandable Search + Pill-Glide Tabs */}
      <div className="flex flex-wrap items-center gap-2.5">
        <ExpandableSearch
          value={search}
          onChange={setSearch}
          placeholder={copy.customers.search}
        />
        <GlideTabs
          layoutId="ginti-customer-filter"
          value={filter}
          onChange={(tab) => setFilter(tab)}
          options={[
            { id: "active", label: copy.customers.active },
            { id: "closed", label: copy.customers.closed },
          ]}
        />
      </div>

      {filtered.length === 0 ? (
        <div className="card p-8 text-center text-sm text-[var(--ink-muted)]">
          {copy.customers.empty}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {filtered.map((cust) => (
            <div key={cust.id} className="card p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-base font-bold">{cust.name}</div>
                  <div className="mt-0.5 font-mono text-xs text-[var(--ink-muted)]">
                    {cust.phone || "—"}
                  </div>
                  {cust.address && (
                    <div className="mt-1 truncate text-xs text-[var(--ink-secondary)]">
                      {cust.address}
                    </div>
                  )}
                </div>
                <span className="shrink-0 rounded-lg bg-[var(--elevated)] px-2 py-1 font-mono text-xs font-semibold tabular-nums">
                  {formatMoney(cust.rate, currency)}/{cust.unit}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
                <div className="text-xs text-[var(--ink-muted)]">
                  <span>{PLAN_LABELS[cust.plan][lang]}</span>
                  {cust.openingBalance > 0 && (
                    <span className="ml-2 font-semibold text-[var(--danger)]">
                      +<span className="font-mono tabular-nums">{formatMoney(cust.openingBalance, currency)}</span> due
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(cust)}
                    aria-label={copy.customers.edit}
                    className="btn-secondary !min-h-[34px] !px-2.5 text-xs"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  {cust.active ? (
                    <HoldToConfirmButton
                      label={copy.customers.close}
                      holdingLabel="Hold…"
                      confirmedLabel="Archived"
                      holdMs={850}
                      icon={<Archive className="h-3.5 w-3.5 text-[var(--warn)]" />}
                      onConfirm={() => toggleCustomerActive(cust.id)}
                      className="!min-h-[34px] !px-2.5 text-xs"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => toggleCustomerActive(cust.id)}
                      aria-label={copy.customers.reopen}
                      className="btn-secondary !min-h-[34px] !px-2.5 text-xs"
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-[var(--brand)]" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Origin-Aware Add/Edit Modal */}
      <OriginModal open={modalOpen} onClose={() => setModalOpen(false)} origin="top-right">
        <form
          onSubmit={handleSave}
          className="card max-h-[90vh] w-full space-y-3.5 overflow-y-auto p-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">
              {editing ? copy.customers.edit : copy.customers.add}
            </h2>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="btn-secondary !min-h-[34px] !px-2"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
              {copy.customers.name} *
            </label>
            <input value={name} onChange={(e) => setName(e.target.value)} className="input" required />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                {copy.customers.phone}
              </label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 415... or 98765..."
                inputMode="tel"
                className="input font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                {copy.customers.plan}
              </label>
              <select
                value={plan}
                onChange={(e) => setPlan(e.target.value as CustomerPlan)}
                className="input"
              >
                {(Object.keys(PLAN_LABELS) as CustomerPlan[]).map((k) => (
                  <option key={k} value={k}>
                    {PLAN_LABELS[k][lang]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
              {copy.customers.address}
            </label>
            <input value={address} onChange={(e) => setAddress(e.target.value)} className="input" />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                {copy.customers.rate} ({sym})
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                className="input font-mono"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                {copy.customers.unit}
              </label>
              <input value={unit} onChange={(e) => setUnit(e.target.value)} className="input" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                {copy.customers.opening} ({sym})
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
                className="input font-mono"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
              {copy.customers.notes}
            </label>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} className="input" />
          </div>

          <ProgressButton
            type="submit"
            idleLabel={copy.customers.save}
            loadingLabel={lang === "hi" ? "सेव हो रहा…" : "Saving…"}
            doneLabel={lang === "hi" ? "सेव हो गया" : "Saved"}
            state={saveState}
            className="w-full"
          />
        </form>
      </OriginModal>
    </div>
  );
}
