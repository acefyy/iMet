import "server-only";
import { createHmac } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb } from "./db";
import { usage } from "./db/schema";
import { requireAccountConfig } from "./config";
import { HttpError } from "./http";

export function privateKey(value: string) {
  return createHmac("sha256", requireAccountConfig().secret).update(value).digest("hex");
}
export async function consumeLimits(limits: { key: string; max: number; amount?: number }[], bucket = new Date().toISOString().slice(0, 10)) {
  await getDb().transaction(async (tx) => {
    for (const limit of [...limits].sort((a, b) => a.key.localeCompare(b.key))) {
      const amount = limit.amount ?? 1;
      if (limit.max < amount || amount <= 0) throw new HttpError(429, "This service has reached its limit. You can still enter details and search saved words.");
      const [row] = await tx.insert(usage).values({ key: limit.key, bucket, count: amount }).onConflictDoUpdate({ target: [usage.key, usage.bucket], set: { count: sql`${usage.count} + ${amount}` }, setWhere: sql`${usage.count} + ${amount} <= ${limit.max}` }).returning();
      if (!row) throw new HttpError(429, "This service has reached its limit. Please try again later.");
    }
  });
}
export async function authLimit(request: Request, action: string, username = "") {
  const forwarded = process.env.VERCEL
    ? request.headers.get("x-vercel-forwarded-for")
    : request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for");
  const network = forwarded?.split(",").at(-1)?.trim() || "shared";
  await consumeLimits([{ key: `auth:${action}:network:${privateKey(network)}`, max: 30 }, ...(username ? [{ key: `auth:${action}:user:${privateKey(username)}`, max: 10 }] : [])], String(Math.floor(Date.now() / 600000)));
}
