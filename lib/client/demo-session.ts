import { request } from "@/lib/client/request";

let ready = false;
let pending: Promise<boolean> | null = null;

/**
 * Get a signed, short-lived demo session before using capped provider actions
 * in the browser demo. Reuses the existing signed cookie across reloads so
 * the per-session allowance stays bounded.
 */
export async function ensureDemoSession(): Promise<boolean> {
  if (ready) return true;
  if (!pending) {
    pending = (async () => {
      try {
        await request<{ ok: true }>("/api/demo/session");
        ready = true;
        return true;
      } catch {
        try {
          await request<{ ok: true }>("/api/demo/session", { method: "POST", body: "{}" });
          ready = true;
          return true;
        } catch {
          return false;
        }
      }
    })().finally(() => { pending = null; });
  }
  return pending;
}
