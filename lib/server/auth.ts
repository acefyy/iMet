import "server-only";
import { recordAccountOutcome } from "./account-events";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { eq } from "drizzle-orm";
import { getDb } from "./db";
import * as schema from "./db/schema";
import { imageCleanup, memories, people } from "./db/schema";
import { googleConfigured, requireAccountConfig } from "./config";
import { deliverLink, notifyAccountChange, sendPasswordResetEmail, sendVerificationEmail } from "./mail";

// Endpoints handled by app/api/account/[action] instead of Better Auth's catch-all route.
const customAccountPaths = ["/link-social", "/unlink-account", "/change-password", "/get-access-token", "/refresh-token", "/sign-up/email", "/sign-in/email", "/get-session", "/request-password-reset", "/reset-password", "/change-email", "/send-verification-email", "/update-user", "/delete-user", "/list-sessions", "/revoke-session", "/revoke-sessions", "/revoke-other-sessions"];

export function createAuth(database: ReturnType<typeof drizzleAdapter>, config: { secret: string; baseURL: string }) {
  return betterAuth({
    appName: "iMet", secret: config.secret, baseURL: config.baseURL,
    database,
    databaseHooks: {
      user: { create: { after: async () => recordAccountOutcome("signup") } },
      session: { create: { after: async () => recordAccountOutcome("login") } },
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: 15,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: ({ user, url }) => deliverLink(sendPasswordResetEmail(user.email, url)),
      onPasswordReset: ({ user }) => notifyAccountChange(user, "resetNotices"),
    },
    emailVerification: {
      // The account route requests delivery explicitly so it can report a failed send.
      sendOnSignUp: false,
      sendOnSignIn: false,
      expiresIn: 60 * 60,
      sendVerificationEmail: ({ user, url }) => deliverLink(sendVerificationEmail(user.email, url)),
      afterEmailVerification: async (user) => {
        recordAccountOutcome("verified");
        await notifyAccountChange(user, "verificationNotices");
      },
    },
    socialProviders: googleConfigured() ? {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID!,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
        prompt: "select_account",
        requireEmailVerification: true,
      },
    } : {},
    // A Google sign-in links to an existing email account only when both sides have a verified address.
    account: { accountLinking: { enabled: true, trustedProviders: [], allowDifferentEmails: false, updateUserInfoOnLink: false } },
    session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24, freshAge: 60 * 10, cookieCache: { enabled: false } },
    user: { changeEmail: { enabled: true }, deleteUser: { enabled: true, beforeDelete: async (currentUser) => {
      const { ownsProfileImage } = await import("./image-keys");
      await getDb().transaction(async (tx) => {
        const [owner] = await tx.select({ image: schema.user.image }).from(schema.user).where(eq(schema.user.id, currentUser.id)).for("update");
        if (owner && ownsProfileImage(currentUser.id, owner.image)) {
          // Better Auth deletes the user after this hook commits. Give that delete time to finish.
          await tx.insert(imageCleanup).values({ key: owner.image, createdAt: new Date(Date.now() + 60_000) }).onConflictDoNothing();
        }
        const imageRows = await tx.select({ key: people.imageKey }).from(people).where(eq(people.ownerId, currentUser.id)).for("update");
        const keys = imageRows.flatMap((row) => row.key ? [{ key: row.key }] : []);
        if (keys.length) await tx.insert(imageCleanup).values(keys).onConflictDoNothing();
        await tx.update(memories).set({ introducedById: null }).where(eq(memories.ownerId, currentUser.id));
      });
    } } },
    onAPIError: { errorURL: `${config.baseURL}/login` },
    trustedOrigins: [config.baseURL],
    advanced: { useSecureCookies: config.baseURL.startsWith("https://") },
    disabledPaths: customAccountPaths,
    logger: { disabled: true },
    rateLimit: { enabled: true, storage: "database", window: 60, max: 30 },
  });
}
let auth: ReturnType<typeof createAuth> | undefined;
export function getAuth() {
  return auth ??= createAuth(drizzleAdapter(getDb(), { provider: "pg", schema, transaction: true }), requireAccountConfig());
}
