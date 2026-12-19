import "server-only";
import { HttpError } from "./http";
import { readDemoSession } from "./demo-session";
import { requireSession } from "./session";

export type ProviderActor = { kind: "account"; id: string } | { kind: "demo"; id: string };

/**
 * Resolve who is requesting a server-side provider action. Signed-in accounts
 * always win; anonymous demo requests need a valid signed demo session.
 */
export async function requireProviderActor(request: Request): Promise<ProviderActor> {
  try {
    const current = await requireSession(request);
    return { kind: "account", id: current.user.id };
  } catch (error) {
    if (!(error instanceof HttpError) || error.status !== 401) throw error;
    const demo = readDemoSession(request);
    if (demo) return { kind: "demo", id: demo.sessionId };
    throw error;
  }
}
