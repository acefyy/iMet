import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { z } from "zod";
import { accountEvents } from "@/lib/server/account-events";
import { getAuth } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { account, memories, people, preferences, session, user } from "@/lib/server/db/schema";
import { serializePeople } from "@/lib/server/people";
import { failure, HttpError, json, readJson, sameOrigin } from "@/lib/server/http";
import { emailSchema, passwordSchema, registrationSchema } from "@/lib/domain/validation";
import { mailPreferences, mailPreferencesSchema } from "@/lib/domain/account";
import { withDeliveryCheck } from "@/lib/server/mail";
import { authLimit } from "@/lib/server/rate-limit";
import { recentSession, requireSession } from "@/lib/server/session";
import { capabilities, mailConfigured } from "@/lib/server/config";

export const runtime = "nodejs";
type Context = { params: Promise<{ action: string }> };
function cookies(response: Response) { const headers = new Headers(); for (const value of response.headers.getSetCookie()) headers.append("Set-Cookie", value); return headers; }

async function hasPassword(userId: string) {
  const [credential] = await getDb().select({ id: account.id }).from(account).where(and(
    eq(account.userId, userId), eq(account.providerId, "credential"), isNotNull(account.password),
  )).limit(1);
  return Boolean(credential);
}

async function hasGoogle(userId: string) {
  const [google] = await getDb().select({ id: account.id }).from(account).where(and(
    eq(account.userId, userId), eq(account.providerId, "google"),
  )).limit(1);
  return Boolean(google);
}

function requireMail() {
  if (!mailConfigured()) throw new HttpError(503, "Account emails are unavailable right now. Please try again later.");
}

async function requestVerification(email: string) {
  try {
    await getAuth().api.sendVerificationEmail({ body: { email, callbackURL: "/login?verified=1" } });
  } catch {
    throw new HttpError(503, "We could not send the verification email. Please try again.");
  }
}

export async function GET(request: Request, { params }: Context) {
  try {
    const { action } = await params;
    if (action === "providers") {
      const { google, email } = capabilities();
      return json({ google, email });
    }
    if (action === "account") {
      const current = await requireSession(request);
      const [stored] = await getDb().select().from(preferences).where(eq(preferences.ownerId, current.user.id));
      const appearance = z.enum(["system", "light", "dark"]).catch("system").parse(stored?.appearance ?? "system");
      return json({
        user: { email: current.user.email, displayName: current.user.name, googleLinked: await hasGoogle(current.user.id), hasPassword: await hasPassword(current.user.id), createdAt: new Date(current.user.createdAt).toISOString() },
        settings: { appearance, pauseMotion: stored?.pauseMotion ?? false },
        mail: mailPreferences(stored),
        capabilities: capabilities(),
      });
    }
    const current = await requireSession(request);
    if (action === "sessions") {
      const sessions = await getAuth().api.listSessions({ headers: request.headers });
      return json({ sessions: sessions.map((item) => ({
        id: item.id,
        createdAt: item.createdAt.toISOString(),
        updatedAt: item.updatedAt.toISOString(),
        expiresAt: item.expiresAt.toISOString(),
        userAgent: item.userAgent ?? null,
        current: item.id === current.session.id,
      })) });
    }
    if (action === "export") {
      const db = getDb();
      const personRows = await db.select().from(people).where(eq(people.ownerId, current.user.id));
      const memoryRows = personRows.length ? await db.select().from(memories).where(and(eq(memories.ownerId, current.user.id), inArray(memories.personId, personRows.map((person) => person.id)))) : [];
      const [storedPreferences] = await db.select().from(preferences).where(eq(preferences.ownerId, current.user.id));
      return json({
        exportedAt: new Date().toISOString(),
        mail: mailPreferences(storedPreferences),
        account: { displayName: current.user.name, email: current.user.email, createdAt: new Date(current.user.createdAt).toISOString() },
        preferences: { appearance: storedPreferences?.appearance ?? "system", pauseMotion: storedPreferences?.pauseMotion ?? false },
        people: serializePeople(personRows, memoryRows),
      });
    }
    throw new HttpError(404, "This page is not here.");
  } catch (error) { return failure(error); }
}

export async function PUT(request: Request, { params }: Context) {
  try {
    sameOrigin(request);
    const { action } = await params;
    if (action === "mail") {
      const current = await recentSession(request);
      const input = mailPreferencesSchema.parse(await readJson(request, 1000));
      const ownerId = current.user.id;
      if (!input.resetLinks && (!capabilities().google || !(await hasGoogle(ownerId)))) throw new HttpError(400, "Link Google before turning off password reset links.");
      const [stored] = await getDb().insert(preferences).values({ ownerId, ...input })
        .onConflictDoUpdate({ target: preferences.ownerId, set: input }).returning();
      return json({ mail: mailPreferences(stored) });
    }
    if (action !== "settings") throw new HttpError(404, "This action is not available.");
    const current = await requireSession(request);
    const input = z.object({ appearance: z.enum(["system", "light", "dark"]), pauseMotion: z.boolean() }).strict().parse(await readJson(request, 1000));
    const [saved] = await getDb().insert(preferences).values({ ownerId: current.user.id, ...input }).onConflictDoUpdate({ target: preferences.ownerId, set: input }).returning({ appearance: preferences.appearance, pauseMotion: preferences.pauseMotion });
    return json({ settings: { appearance: saved.appearance, pauseMotion: saved.pauseMotion } });
  } catch (error) { return failure(error); }
}

export async function POST(request: Request, context: Context) {
  return accountEvents(request, () => handleAccountAction(request, context));
}

async function handleAccountAction(request: Request, { params }: Context) {
  try {
    sameOrigin(request);
    const { action } = await params;
    const auth = getAuth();
    const body = await readJson(request, 8000);
    if (action === "register") {
      const input = registrationSchema.parse(body);
      await authLimit(request, action, input.email);
      requireMail();
      const result = await auth.api.signUpEmail({ headers: request.headers, body: { ...input, name: input.email.split("@")[0] }, asResponse: true });
      if (!result.ok) throw new HttpError(400, "We could not create this account. Check your email and password and try again.");
      await requestVerification(input.email);
      return json({ ok: true }, 201);
    }
    if (action === "login") {
      const input = z.object({ email: emailSchema, password: z.string().min(1).max(128) }).strict().parse(body);
      await authLimit(request, action, input.email);
      const result = await auth.api.signInEmail({ headers: request.headers, body: input, asResponse: true });
      if (result.status === 403) throw new HttpError(403, "Confirm your email before logging in.");
      if (!result.ok) throw new HttpError(401, "Email or password is incorrect.");
      return json({ ok: true }, 200, cookies(result));
    }
    if (action === "resend" || action === "recover") {
      const { email } = z.object({ email: emailSchema }).strict().parse(body);
      await authLimit(request, action, email);
      requireMail();
      if (action === "resend") {
        await requestVerification(email);
      } else {
        // Better Auth can add a password on reset. Only issue links to password accounts.
        const [credential] = await getDb().select({ resetLinks: preferences.resetLinks }).from(account).innerJoin(user, eq(user.id, account.userId))
          .leftJoin(preferences, eq(preferences.ownerId, user.id))
          .where(and(eq(user.email, email), eq(account.providerId, "credential"), isNotNull(account.password))).limit(1);
        if (credential && credential.resetLinks !== false) await withDeliveryCheck(() => auth.api.requestPasswordReset({ body: { email, redirectTo: "/recover" } }));
      }
      return json({ ok: true });
    }
    if (action === "reset") {
      const input = z.object({ token: z.string().min(1).max(512), password: passwordSchema }).strict().parse(body);
      await authLimit(request, action, input.token);
      const result = await auth.api.resetPassword({ body: { token: input.token, newPassword: input.password }, asResponse: true });
      if (!result.ok) throw new HttpError(400, "This reset link is invalid or expired. Request a new one.");
      return json({ ok: true });
    }
    if (action === "delete-account") {
      const current = await recentSession(request);
      const passwordRequired = await hasPassword(current.user.id);
      const confirmation = passwordRequired
        ? z.object({ password: z.string().min(1).max(128) }).strict().parse(body)
        : z.object({ confirm: z.literal(true) }).strict().parse(body);
      const result = await auth.api.deleteUser({ headers: request.headers, body: "password" in confirmation ? confirmation : {}, asResponse: true });
      if (!result.ok) throw new HttpError(400, passwordRequired ? "Check your password and try again." : "Log in again before deleting your account.");
      return json({ ok: true }, 200, cookies(result));
    }
    if (action === "revoke-session") {
      const current = await recentSession(request);
      const input = z.object({ sessionId: z.string().min(1).max(200) }).strict().parse(body);
      if (input.sessionId === current.session.id) throw new HttpError(400, "Use log out to end the session on this device.");
      const [target] = await getDb().select({ token: session.token }).from(session).where(and(eq(session.userId, current.user.id), eq(session.id, input.sessionId)));
      if (!target) throw new HttpError(404, "That session is not available.");
      const result = await auth.api.revokeSession({ headers: request.headers, body: { token: target.token }, asResponse: true });
      if (!result.ok) throw new HttpError(500, "That session could not be revoked. Please try again.");
      return json({ ok: true });
    }
    if (action === "logout") {
      await requireSession(request);
      const result = await auth.api.signOut({ headers: request.headers, asResponse: true });
      if (!result.ok) throw new HttpError(500, "Log out could not be confirmed. Please try again.");
      return json({ ok: true }, 200, cookies(result));
    }
    if (action === "password") {
      await recentSession(request);
      const input = z.object({ currentPassword: z.string().min(1).max(128), newPassword: passwordSchema }).strict().parse(body);
      const result = await auth.api.changePassword({ headers: request.headers, body: { ...input, revokeOtherSessions: true }, asResponse: true });
      if (!result.ok) throw new HttpError(400, "The password could not be changed. Check your current password.");
      return json({ ok: true }, 200, cookies(result));
    }
    if (action === "display-name") {
      const current = await requireSession(request);
      const input = z.object({ displayName: z.string().trim().min(1, "Enter a display name.").max(120) }).strict().parse(body);
      await authLimit(request, action, current.user.id);
      const result = await auth.api.updateUser({ headers: request.headers, body: { name: input.displayName }, asResponse: true });
      if (!result.ok) throw new HttpError(400, "We couldn’t save your display name. Try again.");
      return json({ ok: true, displayName: input.displayName }, 200, cookies(result));
    }
    if (action === "link-google") {
      const current = await recentSession(request);
      z.object({}).strict().parse(body);
      if (!capabilities().google) throw new HttpError(503, "Google sign-in is unavailable. Please try again later.");
      if (!current.user.emailVerified) throw new HttpError(403, "Verify your email before linking Google.");
      await authLimit(request, action, current.user.id);
      if (await hasGoogle(current.user.id)) throw new HttpError(409, "Google is already linked. Refresh your settings.");
      const result = await auth.api.linkSocialAccount({ headers: request.headers, asResponse: true, body: {
        provider: "google", callbackURL: "/settings?linked=1", errorCallbackURL: "/settings", disableRedirect: true,
      } });
      if (!result.ok) throw new HttpError(400, "We couldn’t start Google linking. Log in again and retry.");
      const { url } = z.object({ url: z.url() }).parse(await result.json());
      return json({ url }, 200, cookies(result));
    }
    if (action === "email") {
      const current = await recentSession(request);
      const input = z.object({ newEmail: emailSchema }).strict().parse(body);
      await authLimit(request, action, current.user.email);
      requireMail();
      // The change applies only after the link sent to the new address is opened.
      // Better Auth answers 200 for an address already in use so it cannot be probed.
      if (input.newEmail === current.user.email) throw new HttpError(400, "That’s already your account email. Enter a different address.");
      const result = await withDeliveryCheck(() => auth.api.changeEmail({ headers: request.headers, body: { newEmail: input.newEmail, callbackURL: "/login?verified=1" }, asResponse: true }));
      if (!result.ok) throw new HttpError(400, "Your email could not be changed. Check the address and try again.");
      return json({ ok: true });
    }
    if (action === "revoke-sessions") {
      await recentSession(request);
      const result = await auth.api.revokeOtherSessions({ headers: request.headers, asResponse: true });
      if (!result.ok) throw new HttpError(500, "Other sessions could not be revoked. Please try again.");
      return json({ ok: true });
    }
    throw new HttpError(404, "This action is not available.");
  } catch (error) { return failure(error); }
}
