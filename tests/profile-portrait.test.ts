import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as route from "@/app/api/account/portrait/route";
import * as cleanup from "@/app/api/cron/image-cleanup/route";
import { createAuth } from "@/lib/server/auth";
import * as schema from "@/lib/server/db/schema";
import { createImageKey, createProfileImageKey, isManagedImageKey, ownsProfileImage } from "@/lib/server/image-keys";
import { HttpError } from "@/lib/server/http";

const database = new PGlite();
const db = drizzle(database, { schema });
const origin = "https://imet.test";
const endpoint = `${origin}/api/account/portrait`;
const owner = "profile-owner";
const provider = "https://example.invalid/provider.jpg";
const objects = new Map<string, Uint8Array>();
const put = vi.fn(async (key: string, bytes: Uint8Array) => { objects.set(key, bytes); });
const read = vi.fn(async (key: string) => {
  const bytes = objects.get(key);
  if (!bytes) throw new Error("Object missing");
  return { Body: { transformToWebStream: () => new Response(Uint8Array.from(bytes)).body } };
});
const cronToken = randomUUID();
let image: ArrayBuffer;

vi.mock("@/lib/server/db", () => ({ getDb: () => db }));
vi.mock("@/lib/server/session", () => ({ requireSession: async (request: Request) => {
  if (!request.headers.has("x-test-session")) throw new HttpError(401, "Sign in.");
  return { user: { id: owner } };
} }));
vi.mock("@/lib/server/config", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/server/config")>(),
  capabilities: () => ({ images: true }),
  googleConfigured: () => false,
}));
vi.mock("@/lib/server/rate-limit", () => ({ authLimit: vi.fn() }));
vi.mock("@/lib/server/image-storage", () => ({
  isManagedImageKey: (key: string) => isManagedImageKey(key),
  getPrivateImage: (key: string) => read(key),
  putPrivateImage: (key: string, bytes: Uint8Array) => put(key, bytes),
  deletePrivateImage: async (key: string) => { objects.delete(key); },
}));

function request(method = "GET", query = "", body?: ArrayBuffer) {
  return new Request(endpoint + query, { method, headers: { origin, "x-test-session": "yes", "content-type": "image/png" }, body });
}
async function account() {
  const [current] = await db.select().from(schema.user).where(eq(schema.user.id, owner));
  return current;
}
async function upload() {
  expect((await route.POST(request("POST", "", image))).status).toBe(200);
  const { image: key } = await account();
  if (!ownsProfileImage(owner, key)) throw new Error("Expected an owned portrait");
  return key;
}
async function queued() {
  return (await db.select().from(schema.imageCleanup)).map(({ key }) => key);
}
async function runCleanup() {
  const response = await cleanup.GET(new Request(`${origin}/api/cron/image-cleanup`, { headers: { authorization: `Bearer ${cronToken}` } }));
  expect(response.status).toBe(200);
}

beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_URL", origin);
  vi.stubEnv("CRON_SECRET", cronToken);
  await database.exec(await readFile(new URL("../drizzle/0000_initial.sql", import.meta.url), "utf8"));
  image = Uint8Array.from(await sharp({ create: { width: 2600, height: 1300, channels: 3, background: "white" } }).png().toBuffer()).buffer;
});
beforeEach(async () => {
  objects.clear();
  await db.delete(schema.imageCleanup);
  await db.delete(schema.user);
  await db.insert(schema.user).values({ id: owner, name: "Test", email: "owner@example.invalid", image: provider });
});
afterAll(async () => { vi.unstubAllEnvs(); await database.close(); });

describe("private profile portrait", () => {
  it("ignores provider URLs, other owners and person portraits for reads and removals", async () => {
    const personKey = createImageKey(owner, randomUUID());
    expect(isManagedImageKey(personKey)).toBe(true);
    for (const key of [provider, personKey, createProfileImageKey("someone-else")]) {
      await db.update(schema.user).set({ image: key }).where(eq(schema.user.id, owner));
      expect(await (await route.GET(request("GET", "?status=1"))).json()).toEqual({ available: true, hasPortrait: false });
      expect((await route.GET(request())).status).toBe(404);
      expect((await route.DELETE(request("DELETE"))).status).toBe(200);
      expect((await account()).image).toBe(key);
    }
    expect(read).not.toHaveBeenCalled();
    expect(await queued()).toEqual([]);
  });

  it("requires authentication and same-origin writes and rejects invalid uploads before storage", async () => {
    expect((await route.GET(new Request(endpoint))).status).toBe(401);
    expect((await route.DELETE(new Request(endpoint, { method: "DELETE" }))).status).toBe(403);
    expect((await route.POST(request("POST", "", new ArrayBuffer(4 * 1024 * 1024 + 1)))).status).toBe(413);
    expect((await route.POST(request("POST", "", new ArrayBuffer(32)))).status).toBe(400);
    expect(put).not.toHaveBeenCalled();
    expect(await queued()).toEqual([]);
  });

  it("normalizes, privately serves, replaces and removes only the attached image", async () => {
    const first = await upload();
    expect(await queued()).toEqual([]);
    expect(await (await route.GET(request("GET", "?status=1"))).json()).toEqual({ available: true, hasPortrait: true });
    const preview = await route.GET(request());
    expect(preview.headers.get("cache-control")).toBe("private, no-store");
    expect(preview.headers.get("content-type")).toBe("image/webp");
    expect(await sharp(await preview.arrayBuffer()).metadata()).toMatchObject({ format: "webp", width: 2400, height: 1200 });
    const second = await upload();
    expect(second).not.toBe(first);
    expect(await queued()).toEqual([first]);
    await db.insert(schema.imageCleanup).values({ key: second });
    await runCleanup();
    expect([...objects.keys()]).toEqual([second]);
    expect((await route.DELETE(request("DELETE"))).status).toBe(200);
    expect((await account()).image).toBeNull();
    expect(await queued()).toEqual([second]);
    await runCleanup();
    expect(objects.size).toBe(0);
  });

  it("keeps a cleanup reservation if attachment fails after storage", async () => {
    put.mockImplementationOnce(async (key, bytes) => {
      objects.set(key, bytes);
      await db.delete(schema.user).where(eq(schema.user.id, owner));
    });
    expect((await route.POST(request("POST", "", image))).status).toBe(404);
    expect(objects.size).toBe(1);
    expect(await queued()).toEqual([...objects.keys()]);
    await runCleanup();
    expect(objects.size).toBe(1);
    await db.update(schema.imageCleanup).set({ createdAt: new Date(0) });
    await runCleanup();
    expect(objects.size).toBe(0);
  });

  it("queues the current managed portrait on account deletion, not the stale session value", async () => {
    const auth = createAuth(drizzleAdapter(db, { provider: "pg", schema }), { secret: randomUUID(), baseURL: origin });
    const beforeDelete = auth.options.user.deleteUser.beforeDelete;
    const stale = await account();
    await beforeDelete(stale);
    expect(await queued()).toEqual([]);
    const key = await upload();
    await beforeDelete(stale);
    expect(await queued()).toEqual([key]);
    await db.delete(schema.user).where(eq(schema.user.id, owner));
    await db.update(schema.imageCleanup).set({ createdAt: new Date(0) });
    await runCleanup();
    expect(objects.size).toBe(0);
  });
});
