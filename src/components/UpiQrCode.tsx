"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function UpiQrCode({ value, size = 192 }: { value: string; size?: number }) {
  const [dataUrl, setDataUrl] = useState("");

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size,
      margin: 1,
      color: { dark: "#1F1B1A", light: "#ffffff" },
    })
      .then((out) => {
        if (active) setDataUrl(out);
      })
      .catch(() => {
        if (active) setDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        className="flex items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--qr-bg)] text-xs text-[var(--qr-ink)]"
        style={{ width: size, height: size }}
      >
        QR…
      </div>
    );
  }

  return (
    <div
      className="inline-block overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--qr-bg)] p-2"
      style={{ width: size + 16, height: size + 16 }}
    >
      <img
        src={dataUrl}
        width={size}
        height={size}
        alt="Payment QR code"
        className="block h-full w-full"
      />
    </div>
  );
}
