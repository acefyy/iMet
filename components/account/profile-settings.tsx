"use client";

import { useState, type FormEvent } from "react";
import { RiGoogleFill } from "@remixicon/react";
import { Input } from "@/components/base/input/input";
import { Checkbox } from "@/components/ephemera/checkbox";
import { AppButton } from "@/components/ui/actions";
import { request } from "@/lib/client/request";
import type { MailPreferences } from "@/lib/domain/account";
import { openGoogle } from "@/lib/client/google";

export type Account = { email: string; displayName: string; createdAt: string; hasPassword: boolean; googleLinked: boolean };
export type AccountOptions = { email: boolean; google: boolean };

type Props = {
  account: Account;
  options: AccountOptions;
  mail: MailPreferences;
  linkError: boolean;
  onRename: (name: string) => void;
};

export function ProfileSettings({ account, options, mail, linkError, onRename }: Props) {
  const [pending, setPending] = useState("");
  const [preferences, setPreferences] = useState(mail);
  const [feedback, setFeedback] = useState({ section: linkError ? "google" : "", error: linkError, text: linkError ? "Google wasn’t linked. Choose the Google account with your iMet email and try again." : "" });
  const busy = Boolean(pending);

  function notice(section: string) {
    if (feedback.section !== section) return null;
    return feedback.error ? <p role="alert" className="form-error">{feedback.text}</p> : <p role="status" className="form-success">{feedback.text}</p>;
  }

  async function save(section: string, action: () => Promise<string>) {
    if (busy) return;
    setPending(section);
    setFeedback({ section: "", error: false, text: "" });
    try {
      const text = await action();
      if (text) setFeedback({ section, text, error: false });
    } catch (reason) {
      setFeedback({ section, text: reason instanceof Error ? reason.message : "Please try again.", error: true });
    } finally { setPending(""); }
  }

  function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const displayName = new FormData(event.currentTarget).get("displayName");
    void save("name", async () => {
      const result = await request<{ displayName: string }>("/api/account/display-name", { method: "POST", body: JSON.stringify({ displayName }) });
      if (!result?.displayName) throw new Error("Your name wasn’t saved. Please try again.");
      onRename(result.displayName);
      return "Display name saved.";
    });
  }

  function changeEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const newEmail = new FormData(form).get("newEmail");
    void save("email", async () => {
      const result = await request<{ ok: boolean }>("/api/account/email", { method: "POST", body: JSON.stringify({ newEmail }) });
      if (!result?.ok) throw new Error("Your address hasn’t changed. Please try again.");
      form.reset();
      return "Check the new inbox. If the address is available, the link will confirm the change. Keep using your current email until then.";
    });
  }

  function toggle(key: keyof MailPreferences, label: string, hint: string) {
    return <label className="settings-toggle">
      <Checkbox checked={preferences[key]} disabled={busy} onCheckedChange={(checked) => {
        setPreferences((current) => ({ ...current, [key]: checked === true }));
        setFeedback({ section: "", error: false, text: "" });
      }} aria-label={label} />
      <span><strong>{label}</strong><small>{hint}</small></span>
    </label>;
  }

  return <>
    <section className="form-sheet settings-section" aria-labelledby="profile-title">
      <h2 id="profile-title">Profile</h2>
      <form method="post" onSubmit={rename} className="form-stack">
        <Input key={account.displayName} name="displayName" label="Display name" defaultValue={account.displayName} isRequired maxLength={120} autoComplete="name" />
        <AppButton type="submit" disabled={busy}>{pending === "name" ? "Saving…" : "Save display name"}</AppButton>
        {notice("name")}
      </form>
      {options.email ? <form method="post" onSubmit={changeEmail} className="form-stack">
        <Input name="newEmail" type="email" label="New email" isRequired autoComplete="email" spellCheck="false" maxLength={254} hint="Your address changes only after you confirm it in the new inbox." />
        <AppButton type="submit" variant="secondary" disabled={busy}>{pending === "email" ? "Sending…" : "Send verification link"}</AppButton>
        {notice("email")}
      </form> : <p>Email changes are unavailable until this site can send verification links.</p>}
    </section>
    <section className="form-sheet settings-section" aria-labelledby="google-title">
      <h2 id="google-title">Google sign-in</h2>
      {account.googleLinked ? <p>Google is linked to this account. Changing your iMet email won’t change which Google account you use.</p> : options.google ? <>
        <p>Choose the Google account for <strong>{account.email}</strong>. Both sign-in methods will open this collection.</p>
        <AppButton variant="secondary" leadingIcon={RiGoogleFill} disabled={busy} onClick={() => void save("google", async () => {
          await openGoogle("link");
          return "";
        })}>{pending === "google" ? "Opening Google…" : "Link Google account"}</AppButton>
      </> : <p>Google sign-in is unavailable on this site. You can still use your email and password.</p>}
      {notice("google")}
    </section>
    <section className="form-sheet settings-section" aria-labelledby="mail-title">
      <h2 id="mail-title">Account emails</h2>
      {toggle("verificationNotices", "Email verification receipts", "Send a confirmation after I verify a new address.")}
      {account.hasPassword && toggle("resetNotices", "Password reset receipts", "Let me know when my password has been reset.")}
      {account.hasPassword && account.googleLinked && options.google && toggle("resetLinks", "Password reset links", "If you turn these off, use Google to sign in when you forget your password.")}
      <p className="muted">Changing your email always requires a verification link.{account.hasPassword && !account.googleLinked && " Link Google to turn off password reset links without losing access."}</p>
      <AppButton disabled={busy} onClick={() => void save("mail", async () => {
        const result = await request<{ mail: MailPreferences }>("/api/account/mail", { method: "PUT", body: JSON.stringify(preferences) });
        if (!result?.mail) throw new Error("Your email preferences weren’t saved.");
        setPreferences(result.mail);
        return "Email preferences saved.";
      })}>{pending === "mail" ? "Saving…" : "Save email preferences"}</AppButton>
      {notice("mail")}
    </section>
  </>;
}
