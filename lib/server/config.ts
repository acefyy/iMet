import "server-only";

export class ConfigurationError extends Error {
  constructor(message = "Accounts are not configured on this server yet. You can still use the demo.") { super(message); this.name = "ConfigurationError"; }
}

export function accountConfigured() {
  return Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET && process.env.BETTER_AUTH_URL);
}

export function requireAccountConfig() {
  const databaseUrl = process.env.DATABASE_URL;
  const secret = process.env.BETTER_AUTH_SECRET;
  const baseURL = process.env.BETTER_AUTH_URL;
  if (!databaseUrl || !secret || secret.length < 32 || !baseURL) throw new ConfigurationError();
  let url: URL;
  try { url = new URL(baseURL); } catch { throw new ConfigurationError(); }
  if (!["http:", "https:"].includes(url.protocol) || (process.env.NODE_ENV === "production" && url.protocol !== "https:")) throw new ConfigurationError();
  return { databaseUrl, secret, baseURL: url.origin };
}

export function positiveLimit(name: string, fallback = 0): number {
  const value = process.env[name];
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
}

export function capabilities() {
  return {
    accounts: accountConfigured(),
    extraction: Boolean(accountConfigured() && process.env.GROQ_API_KEY && process.env.GROQ_MODEL && positiveLimit("GLOBAL_AI_DAILY_LIMIT")),
    transcription: Boolean(accountConfigured() && process.env.ELEVENLABS_API_KEY && process.env.ELEVENLABS_MODEL && positiveLimit("GLOBAL_TRANSCRIPTION_DAILY_SECONDS")),
    images: Boolean(accountConfigured() && process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET_NAME && process.env.CRON_SECRET),
  };
}
