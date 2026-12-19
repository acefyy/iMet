"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AppButton } from "@/components/ui/actions";
import { request } from "@/lib/client/request";

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function PersonImageControl({ personId, imageUrl, onChange }: { personId: string; imageUrl: string | null; onChange: (imageUrl: string | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [error, setError] = useState("");
  const [capability, setCapability] = useState<"loading" | "available" | "unavailable" | "error">("loading");

  const endpoint = `/api/people/${encodeURIComponent(personId)}/image`;
  const checkCapability = useCallback(async () => {
    setCapability("loading");
    try {
      const account = await request<{ capabilities: { images: boolean } }>("/api/account/account");
      setCapability(account.capabilities.images ? "available" : "unavailable");
    } catch { setCapability("error"); }
  }, []);
  useEffect(() => { void checkCapability(); }, [checkCapability]);

  async function upload(selected = file) {
    if (!selected || busy) return;
    setError("");
    if (!IMAGE_TYPES.has(selected.type)) {
      setError("Choose a JPEG, PNG, or WebP image.");
      return;
    }
    if (selected.size > MAX_IMAGE_BYTES) {
      setError("Choose an image no larger than 4 MiB.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "content-type": selected.type }, body: selected, credentials: "same-origin", cache: "no-store" });
      if (!response.ok) {
        const result = await response.json().catch(() => null) as { error?: string } | null;
        throw new Error(result?.error || "The image could not be saved. Try again.");
      }
      setFile(null);
      setConfirmRemove(false);
      if (input.current) input.current.value = "";
      onChange(`${endpoint}?v=${Date.now()}`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The image could not be saved. Try again.");
    } finally { setBusy(false); }
  }

  async function remove() {
    if (!imageUrl || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(endpoint, { method: "DELETE", credentials: "same-origin", cache: "no-store" });
      if (!response.ok) {
        const result = await response.json().catch(() => null) as { error?: string } | null;
        throw new Error(result?.error || "The image could not be removed. Try again.");
      }
      setConfirmRemove(false);
      onChange(null);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The image could not be removed. Try again.");
    } finally { setBusy(false); }
  }

  if (capability === "loading") return <section className="person-image-control" aria-labelledby="person-image-title"><div><h2 id="person-image-title">Portrait</h2><p role="status">Checking private photo storage…</p></div></section>;
  if (capability === "unavailable") return <section className="person-image-control" aria-labelledby="person-image-title"><div><h2 id="person-image-title">Portrait</h2><p className="muted">Private portrait storage is not configured here. The initials badge still works.</p></div></section>;
  if (capability === "error") return <section className="person-image-control" aria-labelledby="person-image-title"><div><h2 id="person-image-title">Portrait</h2><p className="muted">Portrait availability could not be checked.</p></div><AppButton variant="secondary" onClick={() => { void checkCapability(); }}>Try again</AppButton></section>;

  return <section className="person-image-control" aria-labelledby="person-image-title">
    <div><h2 id="person-image-title">Portrait</h2><p className="muted">Private to your account. JPEG, PNG, or WebP, up to 4 MiB.</p></div>
    <label className="person-image-picker">
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" aria-label="Choose a portrait image" disabled={busy} onChange={(event) => { const selected = event.currentTarget.files?.[0] ?? null; setFile(selected); setError(""); if (selected) void upload(selected); }} />
      <span>{busy ? "Saving image…" : imageUrl ? "Replace portrait" : "Choose portrait"}</span>
    </label>
    {file && error && <AppButton variant="secondary" disabled={busy} onClick={() => { void upload(); }}>Try upload again</AppButton>}
    {imageUrl && !confirmRemove && <AppButton variant="ghost" disabled={busy} onClick={() => setConfirmRemove(true)}>Remove portrait</AppButton>}
    {confirmRemove && <div className="person-image-confirm" role="group" aria-label="Confirm portrait removal"><p>Remove this private portrait?</p><AppButton variant="danger" disabled={busy} onClick={() => { void remove(); }}>{busy ? "Removing…" : "Remove portrait"}</AppButton><AppButton variant="secondary" disabled={busy} onClick={() => setConfirmRemove(false)}>Keep portrait</AppButton></div>}
    <p className="form-hint" role="status" aria-live="polite">{busy ? "Working…" : imageUrl ? "Portrait saved." : "No portrait saved. The initials badge remains in use."}</p>
    {error && <p className="form-error" role="alert">{error}</p>}
  </section>;
}
