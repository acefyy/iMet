"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useTheme } from "next-themes";
import { RiDownloadLine, RiDeleteBinLine, RiLogoutBoxRLine, RiRefreshLine } from "@remixicon/react";
import { Input } from "@/components/base/input/input";
import { AppButton, AppLink } from "@/components/ui/actions";
import { Checkbox } from "@/components/ephemera/checkbox";
import { Select, SelectItem } from "@/components/base/select/select";
import { ProfilePortrait } from "./profile-portrait";
import { ProfileSettings, type Account, type AccountOptions } from "./profile-settings";
import type { MailPreferences } from "@/lib/domain/account";
import { AccountForm } from "@/components/account/account-form";
import { downloadFile, request, RequestError } from "@/lib/client/request";

type Appearance = "system" | "light" | "dark";
type Settings = { appearance: Appearance; pauseMotion: boolean };
type Session = { id: string; createdAt: string; updatedAt: string; expiresAt: string; userAgent: string | null; current: boolean };
type AccountResponse = { user: Account; settings: Settings; capabilities: AccountOptions; mail: MailPreferences };
const defaultSettings: Settings = { appearance: "system", pauseMotion: false };

function displayDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function deviceLabel(agent: string | null) {
  if (!agent) return "Unknown device";
  const browser = /Edg/i.test(agent) ? "Edge" : /Firefox|FxiOS/i.test(agent) ? "Firefox" : /Chrome|CriOS/i.test(agent) ? "Chrome" : /Safari/i.test(agent) ? "Safari" : "Browser";
  const device = /iPhone/i.test(agent) ? "iPhone" : /iPad/i.test(agent) ? "iPad" : /Android/i.test(agent) ? "Android" : /Windows/i.test(agent) ? "Windows" : /Macintosh/i.test(agent) ? "Mac" : /Linux/i.test(agent) ? "Linux" : "";
  return device ? `${browser} on ${device}` : browser;
}

export function AccountSettings({ linkError = false }: { linkError?: boolean }) {
  const { setTheme } = useTheme();
  const [profile, setProfile] = useState<AccountResponse | null>(null);
  const account = profile?.user;
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [configurationError, setConfigurationError] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  async function load() {
    setLoading(true); setError(""); setNeedsLogin(false); setConfigurationError(false);
    try {
      const [current, sessionList] = await Promise.all([
        request<AccountResponse>("/api/account/account"),
        request<{ sessions: Session[] }>("/api/account/sessions"),
      ]);
      setProfile(current);
      setSettings(current.settings);
      setTheme(current.settings.appearance);
      document.documentElement.dataset.motion = current.settings.pauseMotion ? "paused" : "full";
      localStorage.setItem("imet:pause-motion:v1", String(current.settings.pauseMotion));
      window.dispatchEvent(new Event("imet:motion-change"));
      setSessions(sessionList.sessions);
    } catch (failure) {
      if (failure instanceof RequestError && failure.status === 401) setNeedsLogin(true);
      else if (failure instanceof RequestError && failure.status === 503) setConfigurationError(true);
      else setError(failure instanceof Error ? failure.message : "Your settings could not be opened.");
    } finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, []);

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy("settings"); setError(""); setMessage("");
    const previous = settings;
    try {
      const result = await request<{ settings: Settings }>("/api/account/settings", { method: "PUT", body: JSON.stringify(settings) });
      setSettings(result.settings); setTheme(result.settings.appearance);
      document.documentElement.dataset.motion = result.settings.pauseMotion ? "paused" : "full";
      localStorage.setItem("imet:pause-motion:v1", String(result.settings.pauseMotion));
      window.dispatchEvent(new Event("imet:motion-change"));
      setMessage("Your preferences are saved.");
    } catch (failure) {
      setSettings(previous);
      setError(failure instanceof Error ? failure.message : "Your preferences were not saved.");
    } finally { setBusy(""); }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy("password"); setError(""); setMessage("");
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      await request("/api/account/password", { method: "POST", body: JSON.stringify({ currentPassword: data.get("currentPassword"), newPassword: data.get("newPassword") }) });
      form.reset(); setMessage("Your password was changed. Other sessions were signed out.");
      await load();
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Your password was not changed."); }
    finally { setBusy(""); }
  }

  async function revokeSession(sessionId: string) {
    setBusy(sessionId); setError(""); setMessage("");
    try {
      await request("/api/account/revoke-session", { method: "POST", body: JSON.stringify({ sessionId }) });
      setSessions((current) => current.filter((item) => item.id !== sessionId));
      setMessage("That session was signed out.");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "That session could not be signed out."); }
    finally { setBusy(""); }
  }

  async function revokeOtherSessions() {
    setBusy("sessions"); setError(""); setMessage("");
    try {
      await request("/api/account/revoke-sessions", { method: "POST", body: "{}" });
      await load(); setMessage("Other sessions were signed out.");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Other sessions could not be signed out."); }
    finally { setBusy(""); }
  }

  async function exportCollection() {
    setBusy("export"); setError(""); setMessage("");
    try {
      const data = await request<unknown>("/api/account/export");
      downloadFile("imet-private-collection.json", JSON.stringify(data, null, 2), "application/json;charset=utf-8");
      setMessage("Your private collection export was downloaded.");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Your collection could not be exported."); }
    finally { setBusy(""); }
  }

  async function signOut() {
    setBusy("logout"); setError("");
    try { await request("/api/account/logout", { method: "POST", body: "{}" }); window.location.assign("/"); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "You are still signed in. Try again."); setBusy(""); }
  }

  async function deleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!account || !deleting || busy) return;
    setBusy("delete"); setError(""); setMessage(""); setDeleteError("");
    const data = new FormData(event.currentTarget);
    const body = account.hasPassword ? { password: data.get("deletePassword") } : { confirm: true };
    try {
      const result = await request<{ ok: boolean }>("/api/account/delete-account", { method: "POST", body: JSON.stringify(body) });
      if (result?.ok !== true) throw new Error("We couldn’t confirm that the account was deleted.");
      window.location.assign("/");
    }
    catch (failure) { setDeleteError(failure instanceof Error ? failure.message : "The account was not deleted."); setBusy(""); }
  }

  if (loading) return <p role="status" className="form-sheet">Opening your account settings…</p>;
  if (needsLogin) return <section className="account-gate"><p className="paper-label">Your private collection</p><AccountForm mode="login" /></section>;
  if (configurationError) return <section className="empty-state"><h1 className="page-heading">Account settings are not available yet.</h1><p>This server needs its account database configured. Your demo collection is still available on this device.</p><AppLink href="/demo/people">Open the demo</AppLink></section>;
  if (!account || !profile) return <section className="empty-state"><h1 className="page-heading">Settings could not open.</h1><p role="alert">{error || "Your settings could not be opened."}</p><AppButton variant="secondary" leadingIcon={RiRefreshLine} onClick={() => { void load(); }}>Try again</AppButton></section>;

  return <div className="settings-layout">
    <header>
      <h1 className="page-heading">Account <span className="ink-swipe">settings.</span></h1>
      <p className="muted"><strong>{account.displayName}</strong> · {account.email}<br />Joined {displayDate(account.createdAt)}.</p>
    </header>
    <ProfilePortrait />
    <ProfileSettings account={account} options={profile.capabilities} mail={profile.mail} linkError={linkError}
      onRename={(displayName) => setProfile({ ...profile, user: { ...account, displayName } })} />
    {error && <p className="form-error" role="alert">{error}</p>}
    {message && <p className="form-success" role="status">{message}</p>}
    <section className="form-sheet settings-section" aria-labelledby="appearance-title"><h2 id="appearance-title">Appearance</h2>
      <form onSubmit={saveSettings} className="form-stack">
        <Select label="Theme" selectedKey={settings.appearance} onSelectionChange={(key) => { if (key === "system" || key === "light" || key === "dark") setSettings((current) => ({ ...current, appearance: key })); }}><SelectItem id="system">System</SelectItem><SelectItem id="light">Light</SelectItem><SelectItem id="dark">Dark</SelectItem></Select>
        <label className="settings-toggle"><Checkbox checked={settings.pauseMotion} onCheckedChange={(checked) => setSettings((current) => ({ ...current, pauseMotion: checked === true }))} aria-label="Pause decorative motion" /><span><strong>Pause decorative motion</strong><small>Keep badges and page transitions still. Your device’s reduced-motion setting is always respected.</small></span></label>
        <AppButton type="submit" disabled={busy === "settings"}>{busy === "settings" ? "Saving…" : "Save appearance"}</AppButton>
      </form>
    </section>
    {account.hasPassword && <section className="form-sheet settings-section" aria-labelledby="password-title"><h2 id="password-title">Password</h2>
      <form method="post" onSubmit={changePassword} className="form-stack">
        <Input name="currentPassword" label="Current password" type="password" isRequired autoComplete="current-password" maxLength={128} />
        <Input name="newPassword" label="New password" type="password" isRequired minLength={15} maxLength={128} autoComplete="new-password" hint="At least 15 characters. Spaces and Unicode are welcome." />
        <AppButton type="submit" disabled={busy === "password"}>{busy === "password" ? "Changing…" : "Change password"}</AppButton>
      </form>
    </section>}
    <section className="form-sheet settings-section" aria-labelledby="sessions-title"><div className="section-heading-row"><div><h2 id="sessions-title">Signed-in devices</h2><p>Sign out a device you no longer use.</p></div><AppButton variant="secondary" disabled={!!busy || !sessions.some((item) => !item.current)} onClick={() => { void revokeOtherSessions(); }}>{busy === "sessions" ? "Signing out…" : "Sign out all other devices"}</AppButton></div>
      <ul className="session-list">{sessions.map((session) => <li key={session.id}><div><strong>{session.current ? `This device · ${deviceLabel(session.userAgent)}` : deviceLabel(session.userAgent)}</strong><p>Last active {displayDate(session.updatedAt)}. Expires {displayDate(session.expiresAt)}.</p></div>{!session.current && <AppButton variant="ghost" disabled={!!busy} onClick={() => { void revokeSession(session.id); }}>{busy === session.id ? "Signing out…" : "Sign out"}</AppButton>}</li>)}</ul>
    </section>
    <section className="form-sheet settings-section" aria-labelledby="data-title"><h2 id="data-title">Your data</h2><p>Your export includes people and memories. It stays on your device after download.</p><div className="action-row"><AppButton variant="secondary" leadingIcon={RiDownloadLine} disabled={busy === "export"} onClick={() => { void exportCollection(); }}>{busy === "export" ? "Preparing…" : "Download collection"}</AppButton><AppButton variant="ghost" leadingIcon={RiLogoutBoxRLine} disabled={busy === "logout"} onClick={() => { void signOut(); }}>{busy === "logout" ? "Signing out…" : "Log out"}</AppButton></div></section>
    <section className="form-sheet settings-section delete-account-section" aria-labelledby="delete-account-title"><h2 id="delete-account-title">Delete account</h2><p>This permanently removes your account, people, memories, and sessions. This cannot be undone.</p>
      {!deleting ? <AppButton variant="danger" leadingIcon={RiDeleteBinLine} disabled={!!busy} onClick={() => setDeleting(true)}>Delete account…</AppButton> :
        <form method="post" onSubmit={deleteAccount} className="form-stack" aria-busy={busy === "delete"}>
          {account.hasPassword ? <Input name="deletePassword" label="Password" type="password" isRequired autoComplete="current-password"
            maxLength={128} hint="Enter your password to confirm deletion." /> :
            <p>Delete the iMet account for <strong>{account.email}</strong>? This won’t delete your Google account.</p>}
          {deleteError && <p role="alert" className="form-error">{deleteError}</p>}
          <div className="action-row">
            <AppButton type="button" variant="secondary" disabled={busy === "delete"} onClick={() => { setDeleting(false); setDeleteError(""); }}>Keep account</AppButton>
            <AppButton type="submit" variant="danger" disabled={!!busy}>{busy === "delete" ? "Deleting…" : "Permanently delete account"}</AppButton>
          </div>
        </form>}
    </section>
  </div>;
}
