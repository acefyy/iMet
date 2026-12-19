import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { eq } from "drizzle-orm";
import { getDb } from "./db";
import { preferences } from "./db/schema";
import { HttpError } from "./http";
import { mailConfigured } from "./config";

// Escape user-controlled values before they reach an HTML email.
function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

async function send(subject: string, text: string, html: string, to: string) {
  if (!mailConfigured()) throw new Error("Email sending is not configured.");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to, subject, text, html }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Email delivery failed with status ${response.status}.`);
}

function layout(heading: string, body: string, action: string, url: string, footer: string) {
  return `<main style="max-width:560px;margin:0 auto;padding:32px 20px;font-family:Georgia,'Times New Roman',serif;color:#26221d;line-height:1.6">
<h1 style="font-size:26px;margin:0 0 16px">${heading}</h1>
<p>${body}</p>
<p style="margin:28px 0"><a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 20px;border-radius:999px;background:#26221d;color:#fbf8f1;text-decoration:none">${action}</a></p>
<p style="font-size:13px;color:#6b6257">${footer}</p>
<p style="font-size:13px;color:#6b6257">If the button does not work, open this link:<br><span style="word-break:break-all">${escapeHtml(url)}</span></p>
</main>`;
}

// Better Auth catches delivery exceptions. Report them only to the originating request.
const delivery = new AsyncLocalStorage<{ failed: boolean }>();
export async function withDeliveryCheck<T>(action: () => Promise<T>) {
  const status = { failed: false };
  const result = await delivery.run(status, action);
  if (status.failed) throw new HttpError(503, "We couldn’t send the email. Check the address and try again in a few minutes.");
  return result;
}

export async function deliverLink(link: Promise<void>) {
  try { await link; }
  catch {
    const status = delivery.getStore();
    if (status) status.failed = true;
    else throw new Error("Account email delivery failed.");
  }
}

export async function notifyAccountChange(user: { id: string; email: string }, kind: "verificationNotices" | "resetNotices") {
  try {
    const [row] = await getDb().select().from(preferences).where(eq(preferences.ownerId, user.id));
    if (!row?.[kind]) return;
    const title = kind === "verificationNotices" ? "Your iMet email was verified" : "Your iMet password was reset";
    const text = `${title}. If you didn’t do this, check your signed-in devices and secure your account immediately.`;
    await send(title, text, `<p>${text}</p>`, user.email);
  } catch {
    // A notice is optional and must not undo a successful account change.
    console.error("Could not send an account change notice.");
  }
}

export function sendVerificationEmail(to: string, url: string) {
  return send(
    "Confirm your email for iMet",
    `Confirm this address for your iMet account: ${url}\n\nThis link expires in one hour. If you did not request this, ignore this email.`,
    layout("Confirm your email.", "Confirm this address for your iMet account.", "Confirm email", url, "This link expires in one hour. If you did not request this, ignore this email."),
    to,
  );
}

export function sendPasswordResetEmail(to: string, url: string) {
  return send(
    "Choose a new iMet password",
    `Choose a new password for your iMet account: ${url}\n\nThis link expires in one hour. If you did not ask for this, ignore this email.`,
    layout("Choose a new password.", "Someone asked to reset the password for your iMet account.", "Choose a new password", url, "This link expires in one hour. If you did not ask for this, ignore this email."),
    to,
  );
}
