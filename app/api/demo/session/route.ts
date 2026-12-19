import { requireAccountConfig } from "@/lib/server/config";
import { demoSessionCookie, demoSessionSecure, issueDemoSession, readDemoSession } from "@/lib/server/demo-session";
import { failure, HttpError, json, sameOrigin } from "@/lib/server/http";
import { authLimit } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

/** Check whether the current browser already has a valid signed demo session. */
export async function GET(request: Request) {
  try {
    requireAccountConfig();
    if (!readDemoSession(request)) throw new HttpError(401, "No demo session.");
    return json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}

/** Issue a short-lived signed demo session used only to cap anonymous provider actions. */
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    requireAccountConfig();
    await authLimit(request, "demo-session");
    const { token, maxAgeSeconds } = issueDemoSession();
    const headers = new Headers();
    headers.append("Set-Cookie", demoSessionCookie(token, maxAgeSeconds, demoSessionSecure()));
    return json({ ok: true }, 200, headers);
  } catch (error) {
    return failure(error);
  }
}
