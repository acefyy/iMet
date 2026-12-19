import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";

// A short-lived, non-identifying signal lets the browser track the result on a clean page.
// Sending a server event from the callback would also send the original URL, including tokens.
type Outcome = "signup" | "login" | "verified";
const outcomes = new AsyncLocalStorage<Set<Outcome>>();

export function recordAccountOutcome(outcome: Outcome) {
  outcomes.getStore()?.add(outcome);
}

export async function accountEvents(request: Request, action: () => Promise<Response>) {
  const path = new URL(request.url).pathname;
  const google = path === "/api/auth/callback/google";
  const verification = path === "/api/auth/verify-email";
  if (!google && !verification && path !== "/api/account/register" && path !== "/api/account/login") return action();
  const events = new Set<Outcome>();
  const response = await outcomes.run(events, action);
  const location = response.headers.get("location");
  const failed = response.status >= 400 || (location && new URL(location, request.url).searchParams.has("error"));
  const result = verification ? (failed ? "verification_failed" : events.has("verified") ? "verified" : null)
    : events.has("signup") ? "signup" : events.has("login") && !failed ? "login" : null;
  if (!result) return response;
  const headers = new Headers(response.headers);
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  headers.append("Set-Cookie", `imet_event=${google ? "google" : "email"}_${result}; Path=/; Max-Age=60; SameSite=Lax${secure}`);
  headers.set("Cache-Control", "private, no-store");
  return new Response(response.body, { headers, status: response.status, statusText: response.statusText });
}
