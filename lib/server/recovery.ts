import "server-only";
import { randomBytes, createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { getDb } from "./db";
import { account, recovery, session, user } from "./db/schema";
import { HttpError } from "./http";

export function createRecoveryCode() { return randomBytes(24).toString("hex").match(/.{1,8}/g)!.join("-"); }
export function recoveryHash(code: string) { return createHash("sha256").update(code.replace(/-/g, "").trim().toLowerCase()).digest("hex"); }
export async function replaceRecoveryCode(userId: string) {
  const code = createRecoveryCode();
  await getDb().insert(recovery).values({ userId, codeHash: recoveryHash(code) }).onConflictDoUpdate({ target: recovery.userId, set: { codeHash: recoveryHash(code), createdAt: new Date() } });
  return code;
}
export async function recoverPassword(username: string, code: string, password: string) {
  const passwordHash = await hashPassword(password);
  const replacement = createRecoveryCode();
  await getDb().transaction(async (tx) => {
    const [owner] = await tx.select({ id: user.id }).from(user).where(eq(user.username, username));
    if (!owner) throw new HttpError(400, "The username or recovery code is incorrect.");
    const [consumed] = await tx.delete(recovery).where(and(eq(recovery.userId, owner.id), eq(recovery.codeHash, recoveryHash(code)))).returning();
    if (!consumed) throw new HttpError(400, "The username or recovery code is incorrect.");
    const updated = await tx.update(account).set({ password: passwordHash, updatedAt: new Date() }).where(and(eq(account.userId, owner.id), eq(account.providerId, "credential"))).returning({ id: account.id });
    if (!updated.length) throw new HttpError(400, "The username or recovery code is incorrect.");
    await tx.delete(session).where(eq(session.userId, owner.id));
    await tx.insert(recovery).values({ userId: owner.id, codeHash: recoveryHash(replacement) });
  });
  return replacement;
}
