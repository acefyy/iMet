import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { username } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import { getDb } from "./db";
import * as schema from "./db/schema";
import { imageCleanup, memories, people } from "./db/schema";
import { requireAccountConfig } from "./config";

export function createAuth(database: ReturnType<typeof drizzleAdapter>, config: { secret: string; baseURL: string }) {
  return betterAuth({
    appName: "iMet", secret: config.secret, baseURL: config.baseURL,
    database,
    emailAndPassword: { enabled: true, requireEmailVerification: false, minPasswordLength: 15, maxPasswordLength: 128 },
    plugins: [username({ minUsernameLength: 3, maxUsernameLength: 24, immutableUsername: true, usernameNormalization: (value) => value.toLowerCase(), usernameValidator: (value) => /^[a-zA-Z0-9_]{3,24}$/.test(value) })],
    session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24, freshAge: 60 * 10, cookieCache: { enabled: false } },
    user: { deleteUser: { enabled: true, beforeDelete: async (currentUser) => {
      await getDb().transaction(async (tx) => {
        const imageRows = await tx.select({ key: people.imageKey }).from(people).where(eq(people.ownerId, currentUser.id)).for("update");
        const keys = imageRows.flatMap((row) => row.key ? [{ key: row.key }] : []);
        if (keys.length) await tx.insert(imageCleanup).values(keys).onConflictDoNothing();
        await tx.update(memories).set({ introducedById: null }).where(eq(memories.ownerId, currentUser.id));
      });
    } } },
    trustedOrigins: [config.baseURL],
    advanced: { useSecureCookies: config.baseURL.startsWith("https://") },
    disabledPaths: ["/sign-up/email", "/sign-in/email", "/sign-in/username", "/get-session", "/request-password-reset", "/reset-password", "/change-email", "/send-verification-email", "/update-user", "/delete-user", "/list-sessions", "/revoke-session", "/revoke-sessions", "/revoke-other-sessions"],
    logger: { disabled: true },
    rateLimit: { enabled: true, storage: "database", window: 60, max: 30 },
  });
}
let auth: ReturnType<typeof createAuth> | undefined;
export function getAuth() {
  return auth ??= createAuth(drizzleAdapter(getDb(), { provider: "pg", schema, transaction: true }), requireAccountConfig());
}
