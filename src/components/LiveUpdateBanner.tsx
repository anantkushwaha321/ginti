"use client";

import { useEffect, useRef, useState } from "react";
import { RefreshCw, X } from "lucide-react";

interface ReleasePayload {
  version: string;
  buildId?: string;
  title: string;
  notes: string;
  forceRefresh: boolean;
  updatedAt: string;
}

export function LiveUpdateBanner() {
  const baseVersionRef = useRef<string | null>(null);
  const [update, setUpdate] = useState<ReleasePayload | null>(null);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function checkVersion() {
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        if (!res.ok || !active) return;
        const data = (await res.json()) as ReleasePayload;
        const tag = data?.buildId || data?.version;
        if (!tag) return;

        if (baseVersionRef.current === null) {
          baseVersionRef.current = tag;
          return;
        }

        if (tag !== baseVersionRef.current) {
          setUpdate(data);
        }
      } catch {
        // Ignore offline polling errors cleanly
      }
    }

    checkVersion();
    const timer = window.setInterval(checkVersion, 60_000);
    const onVis = () => {
      if (document.visibilityState === "visible") {
        checkVersion();
      }
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  if (!update || dismissedVersion === update.version) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed bottom-20 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-[var(--brand)] bg-[var(--ink-primary)] px-4 py-3 text-[var(--bg-canvas)] shadow-lg md:bottom-6"
    >
      <div className="min-w-0">
        <div className="text-xs font-bold">
          Update available · v{update.version}
        </div>
        <p className="truncate text-xs opacity-85">
          {update.notes || update.title}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--brand)] px-3 text-xs font-semibold text-white transition hover:opacity-95"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Update
        </button>
        {!update.forceRefresh && (
          <button
            type="button"
            onClick={() => setDismissedVersion(update.version)}
            aria-label="Dismiss update notice"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg opacity-75 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
