"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { makeId } from "@/lib/billing";
import { clearState, loadState, saveState } from "@/lib/storage";
import {
  INITIAL_STATE,
  type BillAdjustment,
  type BusinessProfile,
  type CurrencyCode,
  type Customer,
  type DailyEntry,
  type EntryStatus,
  type GinTiState,
  type Lang,
  type PaymentMethod,
} from "@/lib/types";

interface GinTiContextValue {
  state: GinTiState;
  hydrated: boolean;
  isOnline: boolean;
  pendingSyncCount: number;
  locked: boolean;
  unlockWithPin: (pin: string) => boolean;
  setAppLockPin: (pin: string | null) => void;
  signInWithPhone: (
    phone: string,
    preset?: { countryCode: string; dialCode: string; currency: CurrencyCode }
  ) => void;
  signOut: () => void;
  updateProfile: (patch: Partial<BusinessProfile>) => void;
  setLanguage: (lang: Lang) => void;
  addCustomer: (input: Omit<Customer, "id" | "createdAt" | "active">) => Customer;
  updateCustomer: (id: string, patch: Partial<Customer>) => void;
  toggleCustomerActive: (id: string) => void;
  setEntry: (customerId: string, date: string, status: EntryStatus, quantity: number, note?: string) => void;
  markAllPresent: (date: string) => void;
  addPayment: (input: {
    customerId: string;
    month: string;
    amount: number;
    method: PaymentMethod;
    date: string;
    reference?: string;
    note?: string;
  }) => void;
  setAdjustment: (adj: BillAdjustment) => void;
  restoreBackup: (next: GinTiState) => void;
  resetAllData: () => void;
}

const GinTiContext = createContext<GinTiContextValue | null>(null);

export function GinTiProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<GinTiState>(INITIAL_STATE);
  const [hydrated, setHydrated] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    const loaded = loadState();
    setState(loaded);
    setLocked(Boolean(loaded.appLockPin));
    setIsOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    setHydrated(true);

    const onOnline = () => {
      setIsOnline(true);
      setState((prev) => ({
        ...prev,
        entries: prev.entries.map((e) => (e.synced ? e : { ...e, synced: true })),
        lastSyncedAt: new Date().toISOString(),
      }));
    };
    const onOffline = () => setIsOnline(false);

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    saveState(state);
  }, [state, hydrated]);

  const pendingSyncCount = useMemo(
    () => state.entries.filter((e) => !e.synced).length,
    [state.entries]
  );

  const unlockWithPin = useCallback(
    (pin: string) => {
      if (!state.appLockPin || pin === state.appLockPin) {
        setLocked(false);
        return true;
      }
      return false;
    },
    [state.appLockPin]
  );

  const setAppLockPin = useCallback((pin: string | null) => {
    setState((prev) => ({ ...prev, appLockPin: pin }));
    if (!pin) setLocked(false);
  }, []);

  const signInWithPhone = useCallback(
    (
      phone: string,
      preset?: { countryCode: string; dialCode: string; currency: CurrencyCode }
    ) => {
      setState((prev) => ({
        ...prev,
        session: {
          phone,
          verifiedAt: new Date().toISOString(),
          mode: "local-otp",
        },
        profile: {
          ...prev.profile,
          phone: prev.profile.phone || phone,
          countryCode: prev.profile.name ? prev.profile.countryCode : (preset?.countryCode ?? prev.profile.countryCode),
          dialCode: prev.profile.name ? prev.profile.dialCode : (preset?.dialCode ?? prev.profile.dialCode),
          currency: prev.profile.name ? prev.profile.currency : (preset?.currency ?? prev.profile.currency),
        },
      }));
      if (!phone.includes("@")) {
        fetch("/api/auth/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone }),
        }).catch(() => {});
      }
    },
    []
  );

  const signOut = useCallback(() => {
    setState((prev) => ({ ...prev, session: null }));
    fetch("/api/auth/session", { method: "DELETE" }).catch(() => {});
  }, []);

  const updateProfile = useCallback((patch: Partial<BusinessProfile>) => {
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...patch },
    }));
  }, []);

  const setLanguage = useCallback((lang: Lang) => {
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, language: lang },
    }));
  }, []);

  const addCustomer = useCallback(
    (input: Omit<Customer, "id" | "createdAt" | "active">) => {
      const created: Customer = {
        ...input,
        id: makeId("cust"),
        active: true,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        customers: [created, ...prev.customers],
      }));
      return created;
    },
    []
  );

  const updateCustomer = useCallback((id: string, patch: Partial<Customer>) => {
    setState((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  }, []);

  const toggleCustomerActive = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => (c.id === id ? { ...c, active: !c.active } : c)),
    }));
  }, []);

  const setEntry = useCallback(
    (customerId: string, date: string, status: EntryStatus, quantity: number, note?: string) => {
      const onlineNow = typeof navigator !== "undefined" ? navigator.onLine : true;
      setState((prev) => {
        const idx = prev.entries.findIndex((e) => e.customerId === customerId && e.date === date);
        const safeQty = status === "delivered" ? Math.max(0, Math.round(quantity * 100) / 100) : 0;
        const nextEntry: DailyEntry = {
          id: idx >= 0 ? prev.entries[idx].id : makeId("ent"),
          customerId,
          date,
          status,
          quantity: safeQty,
          note: note ?? (idx >= 0 ? prev.entries[idx].note : undefined),
          updatedAt: new Date().toISOString(),
          synced: onlineNow,
        };
        const entries = [...prev.entries];
        if (idx >= 0) entries[idx] = nextEntry;
        else entries.push(nextEntry);
        return {
          ...prev,
          entries,
          lastSyncedAt: onlineNow ? new Date().toISOString() : prev.lastSyncedAt,
        };
      });
    },
    []
  );

  const markAllPresent = useCallback((date: string) => {
    const onlineNow = typeof navigator !== "undefined" ? navigator.onLine : true;
    setState((prev) => {
      const entries = [...prev.entries];
      const nowIso = new Date().toISOString();
      prev.customers
        .filter((c) => c.active)
        .forEach((cust) => {
          const idx = entries.findIndex((e) => e.customerId === cust.id && e.date === date);
          if (idx >= 0 && entries[idx].status === "leave") return;
          const prevQty = idx >= 0 && entries[idx].quantity > 0 ? entries[idx].quantity : 1;
          const item: DailyEntry = {
            id: idx >= 0 ? entries[idx].id : makeId("ent"),
            customerId: cust.id,
            date,
            status: "delivered",
            quantity: prevQty,
            note: idx >= 0 ? entries[idx].note : undefined,
            updatedAt: nowIso,
            synced: onlineNow,
          };
          if (idx >= 0) entries[idx] = item;
          else entries.push(item);
        });
      return {
        ...prev,
        entries,
        lastSyncedAt: onlineNow ? nowIso : prev.lastSyncedAt,
      };
    });
  }, []);

  const addPayment = useCallback(
    (input: {
      customerId: string;
      month: string;
      amount: number;
      method: PaymentMethod;
      date: string;
      reference?: string;
      note?: string;
    }) => {
      if (input.amount <= 0) return;
      setState((prev) => ({
        ...prev,
        payments: [
          {
            ...input,
            id: makeId("pay"),
            amount: Math.round(input.amount * 100) / 100,
            createdAt: new Date().toISOString(),
          },
          ...prev.payments,
        ],
      }));
    },
    []
  );

  const setAdjustment = useCallback((adj: BillAdjustment) => {
    setState((prev) => {
      const idx = prev.adjustments.findIndex(
        (a) => a.customerId === adj.customerId && a.month === adj.month
      );
      const next = [...prev.adjustments];
      if (idx >= 0) next[idx] = adj;
      else next.push(adj);
      return { ...prev, adjustments: next };
    });
  }, []);

  const restoreBackup = useCallback((next: GinTiState) => {
    setState({
      ...INITIAL_STATE,
      ...next,
      profile: { ...INITIAL_STATE.profile, ...(next.profile ?? {}) },
    });
  }, []);

  const resetAllData = useCallback(() => {
    clearState();
    setState(INITIAL_STATE);
    setLocked(false);
  }, []);

  const value = useMemo<GinTiContextValue>(
    () => ({
      state,
      hydrated,
      isOnline,
      pendingSyncCount,
      locked,
      unlockWithPin,
      setAppLockPin,
      signInWithPhone,
      signOut,
      updateProfile,
      setLanguage,
      addCustomer,
      updateCustomer,
      toggleCustomerActive,
      setEntry,
      markAllPresent,
      addPayment,
      setAdjustment,
      restoreBackup,
      resetAllData,
    }),
    [
      state,
      hydrated,
      isOnline,
      pendingSyncCount,
      locked,
      unlockWithPin,
      setAppLockPin,
      signInWithPhone,
      signOut,
      updateProfile,
      setLanguage,
      addCustomer,
      updateCustomer,
      toggleCustomerActive,
      setEntry,
      markAllPresent,
      addPayment,
      setAdjustment,
      restoreBackup,
      resetAllData,
    ]
  );

  return <GinTiContext.Provider value={value}>{children}</GinTiContext.Provider>;
}

export function useGinTi() {
  const ctx = useContext(GinTiContext);
  if (!ctx) throw new Error("useGinTi must be used inside GinTiProvider");
  return ctx;
}
