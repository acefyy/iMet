import "server-only";
import { headers } from "next/headers";
import { getAuth } from "./auth";
import { HttpError } from "./http";

export async function requireSession(request?: Request) {
  const current = await getAuth().api.getSession({ headers: request?.headers ?? await headers() });
  if (!current) throw new HttpError(401, "Log in to open your private collection.");
  return current;
}
export async function recentSession(request: Request) {
  const current = await requireSession(request);
  const age = Date.now() - new Date(current.session.createdAt).getTime();
  if (!Number.isFinite(age) || age < 0 || age > 10 * 60 * 1000) throw new HttpError(403, "Log out and log in again before changing this account setting.");
  return current;
}
