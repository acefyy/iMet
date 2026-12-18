import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getAuth } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { memories, people, preferences, recovery, session, user } from "@/lib/server/db/schema";
import { serializePeople } from "@/lib/server/people";
import { failure, HttpError, json, readJson, sameOrigin } from "@/lib/server/http";
import { passwordSchema, registrationSchema, usernameSchema } from "@/lib/domain/validation";
import { authLimit } from "@/lib/server/rate-limit";
import { createRecoveryCode, recoverPassword, recoveryHash, replaceRecoveryCode } from "@/lib/server/recovery";
import { recentSession, requireSession } from "@/lib/server/session";
import { capabilities } from "@/lib/server/config";

export const runtime = "nodejs";
type Context = { params: Promise<{ action: string }> };
function cookies(response: Response) { const headers = new Headers(); for (const value of response.headers.getSetCookie()) headers.append("Set-Cookie", value); return headers; }

export async function GET(request: Request, { params }: Context) {
  try {
    const { action } = await params;
    if (action === "account") {
      const current = await requireSession(request);
      const [stored] = await getDb().select().from(preferences).where(eq(preferences.ownerId, current.user.id));
      const appearance = z.enum(["system", "light", "dark"]).catch("system").parse(stored?.appearance ?? "system");
      return json({
        user: { username: current.user.username ?? null, createdAt: new Date(current.user.createdAt).toISOString() },
        settings: { appearance, pauseMotion: stored?.pauseMotion ?? false },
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
        account: { username: current.user.username ?? null, createdAt: new Date(current.user.createdAt).toISOString() },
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
    if ((await params).action !== "settings") throw new HttpError(404, "This action is not available.");
    const current = await requireSession(request);
    const input = z.object({ appearance: z.enum(["system", "light", "dark"]), pauseMotion: z.boolean() }).strict().parse(await readJson(request, 1000));
    const [saved] = await getDb().insert(preferences).values({ ownerId: current.user.id, ...input }).onConflictDoUpdate({ target: preferences.ownerId, set: input }).returning({ appearance: preferences.appearance, pauseMotion: preferences.pauseMotion });
    return json({ settings: { appearance: saved.appearance, pauseMotion: saved.pauseMotion } });
  } catch (error) { return failure(error); }
}

export async function POST(request: Request, { params }: Context) {
  try {
    sameOrigin(request);
    const { action } = await params;
    const auth = getAuth();
    const body = await readJson(request, 8000);
    if (action === "register") {
      const input = registrationSchema.parse(body);
      await authLimit(request, action, input.username);
      const code = createRecoveryCode();
      const result = await auth.api.signUpEmail({ headers: request.headers, body: { name: input.username, username: input.username, email: `${randomUUID()}@account.invalid`, password: input.password }, asResponse: true });
      if (!result.ok) throw new HttpError(400, "That username could not be registered. Try another username, or try again later.");
      const data = await result.json() as { user: { id: string } };
      try { await getDb().insert(recovery).values({ userId: data.user.id, codeHash: recoveryHash(code) }); }
      catch (error) { await getDb().delete(user).where(eq(user.id, data.user.id)); throw error; }
      return json({ recoveryCode: code }, 201, cookies(result));
    }
    if (action === "login") {
      const input = z.object({ username: usernameSchema, password: z.string().min(1).max(128) }).strict().parse(body);
      await authLimit(request, action, input.username);
      const result = await auth.api.signInUsername({ headers: request.headers, body: input, asResponse: true });
      if (!result.ok) throw new HttpError(401, "Username or password is incorrect.");
      return json({ ok: true }, 200, cookies(result));
    }
    if (action === "recover") {
      const input = z.object({ username: usernameSchema, recoveryCode: z.string().min(1).max(100), password: passwordSchema }).strict().parse(body);
      await authLimit(request, action, input.username);
      return json({ recoveryCode: await recoverPassword(input.username, input.recoveryCode, input.password) });
    }
    if (action === "delete-account") {
      await recentSession(request);
      const input = z.object({ password: z.string().min(1).max(128) }).strict().parse(body);
      const result = await auth.api.deleteUser({ headers: request.headers, body: { password: input.password }, asResponse: true });
      if (!result.ok) throw new HttpError(400, "The account could not be deleted. Check your password and try again.");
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
    if (action === "recovery-code") {
      const current = await recentSession(request);
      return json({ recoveryCode: await replaceRecoveryCode(current.user.id) });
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
