"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { RiUserLine } from "@remixicon/react";
import { AppButton } from "@/components/ui/actions";
import { request } from "@/lib/client/request";

const endpoint = "/api/account/portrait";
const imageTypes = ["image/jpeg", "image/png", "image/webp"];
type PortraitStatus = { available: boolean; hasPortrait: boolean };

export function ProfilePortrait() {
  const picker = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<PortraitStatus | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [revision, setRevision] = useState(0);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [busy, setBusy] = useState<"upload" | "remove" | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    request<PortraitStatus>(`${endpoint}?status=1`, { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setStatus(result); })
      .catch(() => { if (!controller.signal.aborted) setError("We couldn’t check your portrait. Try again."); });
    return () => controller.abort();
  }, [attempt]);

  function refreshPreview() {
    setPreviewFailed(false);
    setRevision((value) => value + 1);
  }

  function closeConfirmation() {
    setConfirmRemove(false);
    setError("");
    requestAnimationFrame(() => picker.current?.focus());
  }

  async function save(file: File | null) {
    if (!status || busy) return;
    setMessage("");
    setError("");
    if (file && !imageTypes.includes(file.type)) return setError("Choose a JPEG, PNG, or WebP image.");
    if (file && file.size > 4 * 1024 * 1024) return setError("Choose an image no larger than 4 MiB.");
    setBusy(file ? "upload" : "remove");
    try {
      const result = await request<{ ok: boolean }>(endpoint, file
        ? { method: "POST", headers: { "Content-Type": file.type }, body: file }
        : { method: "DELETE" });
      if (!result?.ok) throw new Error("Your change could not be confirmed. Please try again.");
      setStatus({ ...status, hasPortrait: !!file });
      refreshPreview();
      setMessage(file ? "Portrait saved." : "Portrait removed.");
      if (!file) closeConfirmation();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Your portrait could not be updated. Please try again.");
    } finally { setBusy(null); }
  }

  return <section className="form-sheet settings-section" aria-labelledby="profile-portrait-title">
    <h2 id="profile-portrait-title">Profile portrait</h2>
    {!status && !error && <p role="status">Checking your portrait…</p>}
    {status && <div className="action-row">
      <span className="person-portrait grid size-20 shrink-0 place-items-center rounded-lg border border-[var(--imet-line)] bg-[var(--imet-surface)]">
        {status.hasPortrait && !previewFailed
          ? <Image unoptimized fill sizes="80px" src={`${endpoint}?v=${revision}`} alt="Your profile portrait" onError={() => setPreviewFailed(true)} />
          : <RiUserLine aria-hidden className="muted size-8" />}
      </span>
      <div className="min-w-0 flex-1 basis-56">
        {status.available ? <>
          <p className="muted" id="profile-portrait-hint">Only you can see this photo. Choose a JPEG, PNG, or WebP up to 4 MiB.</p>
          <div className="action-row mt-3">
            <label className="person-image-picker" hidden={confirmRemove}>
              <input ref={picker} type="file" accept={imageTypes.join(",")} aria-describedby="profile-portrait-hint" disabled={!!busy || confirmRemove}
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  if (file) void save(file);
                }} />
              <span>{busy === "upload" ? "Saving…" : status.hasPortrait ? "Replace portrait" : "Choose portrait"}</span>
            </label>
            {status.hasPortrait && !confirmRemove && <AppButton variant="ghost" disabled={!!busy} onClick={() => {
              setError(""); setMessage(""); setConfirmRemove(true);
            }}>Remove portrait</AppButton>}
            {confirmRemove && <div className="person-image-confirm" role="group" aria-label="Confirm portrait removal">
              <p>Remove your profile portrait?</p>
              <AppButton autoFocus variant="secondary" disabled={!!busy} onClick={closeConfirmation}>Keep portrait</AppButton>
              <AppButton variant="danger" disabled={!!busy} onClick={() => { void save(null); }}>{busy ? "Removing…" : "Remove portrait"}</AppButton>
            </div>}
          </div>
        </> : <p className="muted">Private portrait storage is not configured here.</p>}
      </div>
    </div>}
    {previewFailed && <div className="action-row"><p role="alert">Your portrait couldn’t load.</p><AppButton variant="secondary" onClick={refreshPreview}>Reload portrait</AppButton></div>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {!status && error && <AppButton variant="secondary" onClick={() => { setError(""); setAttempt((value) => value + 1); }}>Try again</AppButton>}
    {message && <p className="form-success" role="status">{message}</p>}
  </section>;
}
