import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { requireAccountConfig } from "./config";

export const DEMO_SESSION_COOKIE = "imet_demo_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24;

interface DemoSessionPayload { sid: string; exp: number }

function sign(value: string, secret: string) {
  return createHmac("sha256", secret).update(value).digest("base64url");
}

export function issueDemoSession(now = Date.now()) {
  const { secret } = requireAccountConfig();
  const payload: DemoSessionPayload = { sid: randomUUID(), exp: Math.floor(now / 1000) + SESSION_TTL_SECONDS };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return { sessionId: payload.sid, token: `${encoded}.${sign(encoded, secret)}`, maxAgeSeconds: SESSION_TTL_SECONDS };
}

export function demoSessionCookie(token: string, maxAgeSeconds: number, secure: boolean) {
  return `${DEMO_SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure ? "; Secure" : ""}`;
}

function readCookie(request: Request, name: string) {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return null;
}

export function readDemoSession(request: Request): { sessionId: string } | null {
  const token = readCookie(request, DEMO_SESSION_COOKIE);
  if (!token) return null;
  const separator = token.lastIndexOf(".");
  if (separator <= 0) return null;
  const encoded = token.slice(0, separator);
  const signature = token.slice(separator + 1);
  const { secret } = requireAccountConfig();
  const expected = sign(encoded, secret);
  const receivedBytes = Buffer.from(signature);
  const expectedBytes = Buffer.from(expected);
  if (receivedBytes.length !== expectedBytes.length || !timingSafeEqual(receivedBytes, expectedBytes)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Partial<DemoSessionPayload>;
    if (typeof payload.sid !== "string" || !payload.sid || typeof payload.exp !== "number" || !Number.isFinite(payload.exp)) return null;
    if (payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return { sessionId: payload.sid };
  } catch {
    return null;
  }
}

export function demoSessionSecure() {
  return Boolean(process.env.BETTER_AUTH_URL?.startsWith("https://"));
}
