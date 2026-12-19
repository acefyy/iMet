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

export function googleConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function mailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

// Verified production models. openai/gpt-oss-120b supports strict JSON schemas on Groq;
// scribe_v3 is ElevenLabs' most accurate recorded-audio model at the same listed rate as v2.
export const GROQ_MODEL = "openai/gpt-oss-120b";
export const ELEVENLABS_MODEL = "scribe_v3";

// Daily usage caps in code. Keep them positive. Change here and redeploy to adjust.
export const DAILY_LIMITS = {
  aiGlobal: 500,
  aiAccount: 20,
  demoAiGlobal: 60,
  demoAiSession: 3,
  transcriptionGlobalSeconds: 3_600,
  transcriptionAccountSeconds: 300,
  demoTranscriptionGlobalSeconds: 900,
  demoTranscriptionSessionSeconds: 180,
} as const;

export function capabilities() {
  return {
    accounts: accountConfigured(),
    google: accountConfigured() && googleConfigured(),
    email: accountConfigured() && mailConfigured(),
    extraction: Boolean(accountConfigured() && process.env.GROQ_API_KEY && DAILY_LIMITS.aiGlobal > 0 && DAILY_LIMITS.aiAccount > 0),
    transcription: Boolean(accountConfigured() && process.env.ELEVENLABS_API_KEY && DAILY_LIMITS.transcriptionGlobalSeconds > 0 && DAILY_LIMITS.transcriptionAccountSeconds > 0),
    demoAi: Boolean(accountConfigured() && process.env.GROQ_API_KEY && DAILY_LIMITS.demoAiGlobal > 0 && DAILY_LIMITS.demoAiSession > 0),
    demoVoice: Boolean(accountConfigured() && process.env.ELEVENLABS_API_KEY && DAILY_LIMITS.demoTranscriptionGlobalSeconds > 0 && DAILY_LIMITS.demoTranscriptionSessionSeconds > 0),
    images: Boolean(accountConfigured() && process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET_NAME && process.env.CRON_SECRET),
  };
}
