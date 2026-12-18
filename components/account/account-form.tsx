"use client";

import { useRef, useState, type FormEvent } from "react";
import { Input } from "@/components/base/input/input";
import { AppButton, AppLink } from "@/components/ui/actions";
import { RiEyeLine, RiEyeOffLine, RiFileCopyLine, RiDownloadLine } from "@remixicon/react";
import { downloadFile, request } from "@/lib/client/request";

type Mode = "login" | "register" | "recover";
const titles = { login: "Welcome back.", register: "Keep the people you meet.", recover: "Find your way back." };

export function AccountForm({ mode }: { mode: Mode }) {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  const feedback = useRef<HTMLParagraphElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError("");
    try {
      const result = await request<{ recoveryCode?: string }>(`/api/auth/${mode}`, {
        method: "POST",
        body: JSON.stringify({ username: data.get("username"), password: data.get("password"), ...(mode === "recover" ? { recoveryCode: data.get("recoveryCode") } : {}) }),
      });
      form.reset();
      if (result.recoveryCode) setCode(result.recoveryCode);
      else window.location.assign(mode === "recover" ? "/login" : "/people");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "We could not complete that request.");
      requestAnimationFrame(() => feedback.current?.focus());
    } finally {
      setBusy(false);
    }
  }

  if (code) return <section className="account-sheet form-sheet" aria-labelledby="recovery-title">
    <span className="paper-label">Keep this somewhere safe</span>
    <h1 id="recovery-title" className="page-heading">Your recovery code.</h1>
    <p>This code can recover your account once if you forget your password. We cannot recover access without it. A new code replaces the previous one.</p>
    <code className="recovery-code" dir="ltr">{code}</code>
    <div className="action-row">
      <AppButton variant="secondary" leadingIcon={RiFileCopyLine} onClick={async () => { try { await navigator.clipboard.writeText(code); setCopied(true); } catch { setError("Select the code above and copy it using your device’s menu."); } }}>Copy code</AppButton>
      <AppButton variant="secondary" leadingIcon={RiDownloadLine} onClick={() => downloadFile("imet-recovery-code.txt", `iMet recovery code\n\n${code}\n\nKeep this private. It can recover your account once.\n`, "text/plain;charset=utf-8")}>Download code</AppButton>
    </div>
    <p role="status">{copied ? "Recovery code copied." : ""}</p>
    {error && <p className="form-error" role="alert">{error}</p>}
    <AppButton onClick={() => window.location.assign(mode === "recover" ? "/login" : "/people")}>Continue{mode === "recover" ? " to login" : " to your collection"}</AppButton>
  </section>;

  return <section className="account-sheet form-sheet" aria-labelledby="account-title">
    <span className="paper-label">{mode === "register" ? "Your own collection" : mode === "recover" ? "Account recovery" : "Your people are here"}</span>
    <h1 id="account-title" className="page-heading">{titles[mode]}</h1>
    <p className="muted">{mode === "register" ? "Save the little details that make someone familiar. Just a username and password, no email needed." : mode === "recover" ? "Use your username and saved recovery code to choose a new password." : "Log in with your username and password."}</p>
    <form onSubmit={submit} className="form-stack" aria-busy={busy}>
      <Input name="username" label="Username" isRequired autoComplete="username" spellCheck="false" maxLength={24} minLength={3} pattern="[A-Za-z0-9_]{3,24}" hint={mode !== "login" ? "3–24 letters, numbers, or underscores. Usernames are not case-sensitive." : undefined} className="imet-field" fieldClassName="imet-input-shell" />
      {mode === "recover" && <Input name="recoveryCode" label="Recovery code" isRequired autoComplete="off" maxLength={100} spellCheck="false" className="imet-field" fieldClassName="imet-input-shell" />}
      <Input name="password" label={mode === "recover" ? "New password" : "Password"} type={visible ? "text" : "password"} isRequired minLength={mode === "login" ? 1 : 15} maxLength={128} autoComplete={mode === "login" ? "current-password" : "new-password"} hint={mode !== "login" ? "At least 15 characters. Spaces and Unicode are welcome." : undefined} className="imet-field" fieldClassName="imet-input-shell" trailingAddon={<AppButton type="button" variant="ghost" iconOnly leadingIcon={visible ? RiEyeOffLine : RiEyeLine} aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible} onClick={() => setVisible(!visible)} />} />
      {error && <p ref={feedback} tabIndex={-1} className="form-error" role="alert">{error}</p>}
      <AppButton type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "register" ? "Create account" : mode === "recover" ? "Reset password" : "Log in"}</AppButton>
    </form>
    <div className="account-links">
      <AppLink variant="ghost" href={mode === "login" ? "/signup" : "/login"}>{mode === "login" ? "Create account" : "Log in"}</AppLink>
      {mode === "login" && <AppLink variant="ghost" href="/recover">Forgot your password?</AppLink>}
      <AppLink variant="ghost" href="/demo/people">Try demo</AppLink>
    </div>
  </section>;
}
