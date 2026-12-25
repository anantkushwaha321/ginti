"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Download, Image as ImageIcon, Lock, LogOut, ShieldCheck, Trash2, Upload } from "lucide-react";
import { HoldToConfirmButton, ProgressButton } from "@/components/MotionControls";
import { useGinTi } from "@/components/GinTiProvider";
import { BUSINESS_TYPES, t } from "@/lib/i18n";
import { downloadTextFile } from "@/lib/storage";
import { validateUploadedImageFile } from "@/lib/upload-guard";
import { CURRENCIES, type BusinessType, type CurrencyCode, type GinTiState } from "@/lib/types";

export default function SettingsPage() {
  const { state, updateProfile, setAppLockPin, restoreBackup, signOut, resetAllData } = useGinTi();
  const lang = state.profile.language;
  const copy = t(lang);
  const fileRef = useRef<HTMLInputElement>(null);
  const logoRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(state.profile.name);
  const [ownerName, setOwnerName] = useState(state.profile.ownerName);
  const [type, setType] = useState<BusinessType>(state.profile.type);
  const [currency, setCurrency] = useState<CurrencyCode>(state.profile.currency || "INR");
  const [taxRate, setTaxRate] = useState(String(state.profile.taxRate || 0));
  const [address, setAddress] = useState(state.profile.address);
  const [upiId, setUpiId] = useState(state.profile.upiId);
  const [paymentUrl, setPaymentUrl] = useState(state.profile.paymentUrl);
  const [savedMsg, setSavedMsg] = useState("");
  const [uploadErr, setUploadErr] = useState("");
  const [saveState, setSaveState] = useState<"idle" | "loading" | "done">("idle");
  const [newPin, setNewPin] = useState("");

  function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaveState("loading");
    updateProfile({
      name: name.trim(),
      ownerName: ownerName.trim(),
      type,
      currency,
      taxRate: Math.max(0, Math.min(50, Number(taxRate) || 0)),
      address: address.trim(),
      upiId: upiId.trim(),
      paymentUrl: paymentUrl.trim(),
      defaultUnit: BUSINESS_TYPES[type].defaultUnit,
    });
    setTimeout(() => {
      setSaveState("done");
      setSavedMsg(lang === "hi" ? "सेव हो गया" : "Profile saved");
      setTimeout(() => {
        setSaveState("idle");
        setSavedMsg("");
      }, 1600);
    }, 350);
  }

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadErr("");
    const check = await validateUploadedImageFile(file);
    if (!check.ok) {
      setUploadErr(check.error);
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const size = 128;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        const min = Math.min(img.width, img.height);
        const sx = (img.width - min) / 2;
        const sy = (img.height - min) / 2;
        ctx.drawImage(img, sx, sy, min, min, 0, 0, size, size);
        updateProfile({ logoDataUrl: canvas.toDataURL("image/png", 0.85) });
        setSavedMsg(lang === "hi" ? "लोगो अपडेट हो गया" : "Logo updated");
        setTimeout(() => setSavedMsg(""), 2000);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function exportJson() {
    downloadTextFile(
      `ginti-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(state, null, 2),
      "application/json"
    );
  }

  function onRestoreFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as GinTiState;
        if (parsed && Array.isArray(parsed.customers)) {
          restoreBackup(parsed);
          setSavedMsg(lang === "hi" ? "बैकअप रीस्टोर हो गया" : "Backup restored");
          setTimeout(() => setSavedMsg(""), 2500);
        }
      } catch {
        setSavedMsg("Invalid backup file.");
      }
    };
    reader.readAsText(file);
  }

  return (
    <div className="max-w-2xl space-y-5">
      <h1 className="text-2xl font-bold tracking-tight">{copy.settings.title}</h1>

      {savedMsg && (
        <div className="rounded-xl border border-[var(--brand)]/35 bg-[var(--brand-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--brand)]">
          {savedMsg}
        </div>
      )}

      {/* Business Logo + Profile */}
      <form onSubmit={saveProfile} className="card space-y-4 p-5">
        <h2 className="text-sm font-bold">{copy.settings.profile}</h2>

        <div className="flex flex-wrap items-center gap-4">
          {state.profile.logoDataUrl ? (
            <img
              src={state.profile.logoDataUrl}
              alt=""
              className="h-14 w-14 rounded-xl border border-[var(--border)] object-cover"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-[var(--elevated)] text-lg font-bold text-[var(--brand)]">
              {(state.profile.name[0] || "G").toUpperCase()}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => logoRef.current?.click()}
              className="btn-secondary !min-h-[38px] text-xs"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              {copy.settings.logo}
            </button>
            {state.profile.logoDataUrl && (
              <button
                type="button"
                onClick={() => updateProfile({ logoDataUrl: undefined })}
                className="btn-secondary !min-h-[38px] text-xs"
              >
                Remove
              </button>
            )}
            <input
              ref={logoRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={handleLogoUpload}
            />
          </div>
        </div>
        {uploadErr && <p className="text-xs font-medium text-[var(--danger)]">{uploadErr}</p>}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
              {copy.setup.bizName}
            </label>
            <input value={name} onChange={(e) => setName(e.target.value)} className="input" required />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
              {copy.setup.ownerName}
            </label>
            <input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className="input" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
              {copy.setup.bizType}
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as BusinessType)}
              className="input"
            >
              {(Object.keys(BUSINESS_TYPES) as BusinessType[]).map((k) => (
                <option key={k} value={k}>
                  {BUSINESS_TYPES[k][lang]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
              {copy.setup.currency}
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="input"
            >
              {(Object.keys(CURRENCIES) as CurrencyCode[]).map((c) => (
                <option key={c} value={c}>
                  {CURRENCIES[c].label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
              {copy.setup.taxRate}
            </label>
            <input
              type="number"
              min="0"
              max="50"
              step="0.5"
              value={taxRate}
              onChange={(e) => setTaxRate(e.target.value)}
              className="input font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
              {copy.setup.upi}
            </label>
            <input
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="name@okaxis"
              className="input font-mono text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
              {copy.setup.paymentUrl}
            </label>
            <input
              type="url"
              value={paymentUrl}
              onChange={(e) => setPaymentUrl(e.target.value)}
              placeholder="https://buy.stripe.com/..."
              className="input font-mono text-sm"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
            {copy.setup.address}
          </label>
          <input value={address} onChange={(e) => setAddress(e.target.value)} className="input" />
        </div>
        <ProgressButton
          type="submit"
          idleLabel="Save Profile"
          loadingLabel={lang === "hi" ? "सेव हो रहा…" : "Saving…"}
          doneLabel={lang === "hi" ? "सेव हो गया" : "Saved"}
          state={saveState}
          className="text-sm"
        />
      </form>

      {/* Backup & Restore */}
      <div className="card space-y-3 p-5">
        <h2 className="text-sm font-bold">{copy.settings.backup}</h2>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={exportJson} className="btn-secondary text-sm">
            <Download className="h-4 w-4" />
            {copy.settings.exportBackup}
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="btn-secondary text-sm"
          >
            <Upload className="h-4 w-4" />
            {copy.settings.restoreBackup}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={onRestoreFile}
          />
        </div>
      </div>

      {/* App Lock */}
      <div className="card space-y-3 p-5">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-[var(--brand)]" />
          <h2 className="text-sm font-bold">{copy.settings.appLock}</h2>
        </div>
        {state.appLockPin ? (
          <button
            type="button"
            onClick={() => setAppLockPin(null)}
            className="btn-secondary text-sm"
          >
            {copy.settings.removePin}
          </button>
        ) : (
          <div className="flex gap-2">
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
              placeholder="4-digit PIN"
              className="input max-w-[160px] font-mono"
            />
            <button
              type="button"
              disabled={newPin.length !== 4}
              onClick={() => {
                setAppLockPin(newPin);
                setNewPin("");
                setSavedMsg("PIN lock enabled");
              }}
              className="btn-primary text-sm disabled:opacity-50"
            >
              {copy.settings.enablePin}
            </button>
          </div>
        )}
      </div>

      {/* Privacy & Account */}
      <div className="card space-y-3 p-5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[var(--brand)]" />
          <h2 className="text-sm font-bold">{copy.settings.privacy}</h2>
        </div>
        <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
          {lang === "hi"
            ? "सभी ग्राहक रजिस्टर, दैनिक एंट्री, लोगो और बिल आपके डिवाइस ब्राउज़र में ही सुरक्षित रहते हैं। जब तक आप बैकअप एक्सपोर्ट न करें या .env.example में Supabase क्लाउड कुंजी न जोड़ें, कोई डेटा बाहर अपलोड नहीं होता।"
            : (
              <>
                All customer registers, daily entries, logos, and invoice ledgers stay strictly inside
                your device browser unless you export a backup or connect Supabase cloud keys in{" "}
                <code>.env.example</code>.
              </>
            )}
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Link href="/support" className="btn-secondary text-sm">
            Help &amp; Privacy
          </Link>
          <Link href="/admin" className="btn-secondary text-sm">
            <ShieldCheck className="h-4 w-4 text-[var(--brand)]" />
            Admin 2FA Console
          </Link>
          <button type="button" onClick={signOut} className="btn-secondary text-sm">
            <LogOut className="h-4 w-4" />
            {copy.settings.logout}
          </button>
          <HoldToConfirmButton
            label={lang === "hi" ? "डेटा हटाने के लिए दबाए रखें" : "Hold to delete account and data"}
            holdingLabel={lang === "hi" ? "दबाए रखें…" : "Keep holding…"}
            confirmedLabel={lang === "hi" ? "हटाया गया" : "Deleted"}
            holdMs={1250}
            icon={<Trash2 className="h-4 w-4 text-[var(--danger)]" />}
            onConfirm={() => resetAllData()}
            className="text-sm text-[var(--danger)]"
          />
        </div>
      </div>
    </div>
  );
}
