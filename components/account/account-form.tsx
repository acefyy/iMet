"use client";

import { consumeAccountEvent } from "@/components/shell/site-analytics";
import { openGoogle } from "@/lib/client/google";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { RiEyeLine, RiEyeOffLine, RiGoogleFill } from "@remixicon/react";
import { Input } from "@/components/base/input/input";
import { AppButton, AppLink } from "@/components/ui/actions";
import { request, RequestError } from "@/lib/client/request";

type AccountFormProps =
  | { mode: "login"; notice?: "verified" | "reset" | "error" }
  | { mode: "register" }
  | { mode: "recover"; invalidLink?: boolean }
  | { mode: "reset"; token: string };

type Providers = { email: boolean; google: boolean };
const screens = {
  login: { title: "Welcome back.", action: "Log in", pending: "Logging in…", endpoint: "/api/account/login" },
  register: { title: "Keep the people you meet.", action: "Create account", pending: "Creating account…", endpoint: "/api/account/register" },
  recover: { title: "Forgot your password?", action: "Send reset link", pending: "Sending…", endpoint: "/api/account/recover" },
  reset: { title: "Choose a new password.", action: "Reset password", pending: "Resetting…", endpoint: "/api/account/reset" },
};

function useProviders(mode: AccountFormProps["mode"]) {
  const [providers, setProviders] = useState<Providers | "failed" | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (mode === "reset") return;
    const controller = new AbortController();
    request<Providers>("/api/account/providers", { signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      setProviders(typeof result?.email === "boolean" && typeof result.google === "boolean" ? result : "failed");
    }).catch(() => {
      if (!controller.signal.aborted) setProviders("failed");
    });
    return () => controller.abort();
  }, [mode, attempt]);
  function retry() {
    setProviders(null);
    setAttempt((value) => value + 1);
  }
  return { providers, retry };
}

async function postAccount(endpoint: string, body: object) {
  const result = await request<{ ok: boolean }>(endpoint, { method: "POST", body: JSON.stringify(body) });
  if (result?.ok !== true) throw new Error("We could not confirm that request. Please try again.");
}

export function AccountForm(props: AccountFormProps) {
  const { mode } = props;
  const screen = screens[mode];
  const { providers, retry } = useProviders(mode);
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState<"submit" | "resend" | "google" | null>(null);
  const [inbox, setInbox] = useState("");
  const [unverified, setUnverified] = useState("");
  const [error, setError] = useState(
    mode === "recover" && props.invalidLink ? "This reset link is invalid or expired. Request a new one below." :
    mode === "login" && props.notice === "error" ? "We couldn’t complete sign-in or verify your email. Try again or use the latest link in your inbox." : "",
  );
  const [message, setMessage] = useState(
    mode === "login" && props.notice === "verified" ? "Email verified. You can log in now." :
    mode === "login" && props.notice === "reset" ? "Password changed. Log in with your new password." : "",
  );
  const feedback = useRef<HTMLParagraphElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const busy = pending !== null;
  const canSend = providers && providers !== "failed" && providers.email;
  const showGoogle = providers && providers !== "failed" && providers.google && (mode === "register" || mode === "login");
  const showForm = mode === "login" || mode === "reset" || canSend;
  const verificationEmail = mode === "register" ? inbox : unverified;

  function begin(action: NonNullable<typeof pending>) {
    setPending(action);
    setError("");
    setMessage("");
  }

  function fail(reason: unknown) {
    setError(reason instanceof Error ? reason.message : "We couldn’t complete that request. Please try again.");
    setPending(null);
    requestAnimationFrame(() => feedback.current?.focus());
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !showForm) return;
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const password = data.get("password");
    const body = mode === "recover" ? { email } : mode === "reset" ? { token: props.token, password } : { email, password };
    begin("submit");
    setUnverified("");
    try {
      await postAccount(screen.endpoint, body);
      if (mode === "login") return window.location.assign("/people");
      if (mode === "reset") return window.location.replace("/login?reset=1");
      setInbox(email);
      setVisible(false);
      setPending(null);
      requestAnimationFrame(() => heading.current?.focus());
    } catch (failure) {
      if (mode === "login" && failure instanceof RequestError && failure.status === 403) setUnverified(email);
      fail(failure);
    } finally {
      if (mode === "register") consumeAccountEvent();
    }
  }

  async function resend() {
    if (busy || !verificationEmail || !canSend) return;
    begin("resend");
    try {
      await postAccount("/api/account/resend", { email: verificationEmail });
      setMessage("Check your inbox for a new verification link.");
      setPending(null);
    } catch (failure) { fail(failure); }
  }

  async function continueWithGoogle() {
    if (busy || !showGoogle) return;
    begin("google");
    setUnverified("");
    try {
      await openGoogle("login");
    } catch {
      fail(new Error("We couldn’t open Google sign-in. Please try again."));
    }
  }

  const title = inbox ? "Check your inbox." : screen.title;
  const lastWord = title.lastIndexOf(" ") + 1;
  return <section className="account-sheet form-sheet" aria-labelledby="account-title">
    <h1 ref={heading} tabIndex={-1} id="account-title" className="page-heading">{title.slice(0, lastWord)}<span className="ink-swipe">{title.slice(lastWord)}</span></h1>
    {inbox ? <p role="status">{mode === "recover"
      ? <>If <strong>{inbox}</strong> has an iMet password, you’ll get a link to reset it. If you signed up with Google, log in with Google instead.</>
      : <>If <strong>{inbox}</strong> is new, open the verification link before logging in. Already have an account? Log in instead or reset your password.</>}</p> : <>
      {mode === "register" && canSend && <p className="muted">If you sign up by email, we’ll send a link to confirm your address.</p>}
      {mode === "recover" && canSend && <p className="muted">Enter your account email to request a password reset link.</p>}
    </>}
    {error && <p ref={feedback} tabIndex={-1} className="form-error" role="alert">{error}</p>}
    {message && <p className="form-success" role="status">{message}</p>}
    {mode !== "reset" && providers === null && <p className="muted" role="status">Checking account options…</p>}
    {providers === "failed" && <div className="action-row">
      <p role="alert">We couldn’t load the account options.</p>
      <AppButton variant="secondary" disabled={busy} onClick={retry}>Try again</AppButton>
    </div>}
    {providers && providers !== "failed" && !providers.email && (mode !== "login" || unverified) &&
      <p role="status" className="muted">{mode === "register" ? "Email signup" : mode === "recover" ? "Sending password reset links" : "Sending verification emails"} is unavailable because this site isn’t set up to send account emails. {showGoogle ? "You can continue with Google instead." : "You can still try the demo without an account."}</p>}
    {verificationEmail && canSend && <AppButton variant="secondary" disabled={busy} onClick={resend}>
      {pending === "resend" ? "Sending…" : "Resend verification email"}
    </AppButton>}
    {!inbox && showForm && <form method="post" onSubmit={submit} className="form-stack" aria-busy={busy}>
      {mode !== "reset" && <Input name="email" type="email" label="Email" isRequired autoComplete="email" spellCheck="false" maxLength={254}
        isReadOnly={busy} errorMessage="Enter a valid email address." onChange={() => {
          if (unverified) { setUnverified(""); setError(""); setMessage(""); }
        }} />}
      {mode !== "recover" && <Input name="password" label={mode === "reset" ? "New password" : "Password"}
        type={visible ? "text" : "password"} isRequired isReadOnly={busy} minLength={mode === "login" ? 1 : 15} maxLength={128}
        autoComplete={mode === "login" ? "current-password" : "new-password"}
        hint={mode !== "login" ? "Use at least 15 characters. Spaces are welcome." : undefined}
        errorMessage={mode === "login" ? "Enter your password." : "Use 15 to 128 characters."}
        trailingAddon={<AppButton type="button" variant="ghost" iconOnly leadingIcon={visible ? RiEyeOffLine : RiEyeLine}
          aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible} onClick={() => setVisible(!visible)} />} />}
      <AppButton type="submit" disabled={busy}>{pending === "submit" ? screen.pending : screen.action}</AppButton>
    </form>}
    {!inbox && showGoogle && <AppButton variant="secondary" leadingIcon={RiGoogleFill} disabled={busy} onClick={continueWithGoogle}>
      {pending === "google" ? "Opening Google…" : "Continue with Google"}
    </AppButton>}
    <div className="account-links">
      <AppLink href={mode === "login" ? "/signup" : "/login"}>{mode === "login" ? "Create account" : "Log in"}</AppLink>
      <AppLink variant="secondary" href="/demo/people">Try demo</AppLink>
      {mode === "login" && <AppLink variant="ghost" href="/recover">Forgot your password?</AppLink>}
      {mode === "reset" && <AppLink variant="ghost" href="/recover">Request a new link</AppLink>}
      {inbox && <AppButton variant="ghost" disabled={busy} onClick={() => {
        setInbox(""); setMessage(""); setError(""); heading.current?.focus();
      }}>Use another email</AppButton>}
    </div>
  </section>;
}
