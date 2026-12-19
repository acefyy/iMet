import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import sharp from "sharp";
import { consumeLimits } from "@/lib/server/rate-limit";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "@/lib/server/db/schema";

const mockDatabaseState = vi.hoisted(() => ({ database: undefined as unknown, failDelete: false, objects: new Map<string, Uint8Array>() }));
vi.mock("@/lib/server/db", () => ({ getDb: () => mockDatabaseState.database }));
vi.mock("@/lib/server/image-storage", () => ({
  createImageKey: () => `private/11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222/${globalThis.crypto.randomUUID()}.webp`,
  putPrivateImage: async (key: string, bytes: Uint8Array) => { mockDatabaseState.objects.set(key, bytes.slice()); },
  getPrivateImage: async (key: string) => {
    const bytes = mockDatabaseState.objects.get(key);
    if (!bytes) throw new Error("not found");
    return { ContentLength: bytes.byteLength, Body: { transformToWebStream: () => new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(bytes); controller.close(); } }) } };
  },
  deletePrivateImage: async (key: string) => {
    if (mockDatabaseState.failDelete) throw new Error("Storage temporarily unavailable.");
    mockDatabaseState.objects.delete(key);
  },
  isManagedImageKey: (key: string) => /^private\/[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/i.test(key),
}));

const baseURL = "http://imet.test";
const defaultPassword = "a-long-password-for-integration-tests";
const database = new PGlite();
let closeDatabase: (() => Promise<void>) | undefined;

const accountRoute = await import("@/app/api/account/[action]/route");
const peopleRoute = await import("@/app/api/people/route");
const personRoute = await import("@/app/api/people/[id]/route");
const memoriesRoute = await import("@/app/api/people/[id]/memories/route");
const memoryRoute = await import("@/app/api/people/[id]/memories/[memoryId]/route");
const authRoute = await import("@/app/api/auth/[...all]/route");
const searchRoute = await import("@/app/api/people/search/route");
const imageRoute = await import("@/app/api/people/[id]/image/route");
const imageCleanupRoute = await import("@/app/api/cron/image-cleanup/route");

type Action = { params: Promise<{ action: string }> };
type PersonContext = { params: Promise<{ id: string }> };
type MemoryContext = { params: Promise<{ id: string; memoryId: string }> };

function headers(extra: Record<string, string> = {}) {
  return new Headers({ origin: baseURL, "content-type": "application/json", ...extra });
}

function cookieFrom(response: Response): string {
  return response.headers.getSetCookie().map((value) => value.split(";", 1)[0]).join("; ");
}

async function accountRequest(action: string, body: unknown, cookie?: string) {
  return accountRoute.POST(new Request(`${baseURL}/api/account/${action}`, {
    method: "POST",
    headers: headers({ ...(cookie ? { cookie } : {}), "x-forwarded-for": `198.51.100.${Math.floor(Math.random() * 200) + 1}` }),
    body: JSON.stringify(body),
  }), { params: Promise.resolve({ action }) } satisfies Action);
}

async function registerAccount(prefix: string) {
  const username = `${prefix}_${randomUUID().replaceAll("-", "").slice(0, 8)}`;
  const response = await accountRequest("register", { username, password: defaultPassword });
  const data = await response.json() as { recoveryCode?: string; error?: string };
  expect(response.status, data.error).toBe(201);
  const cookie = cookieFrom(response);
  expect(cookie).not.toBe("");
  expect(data.recoveryCode).toBeTruthy();
  return { username, cookie, recoveryCode: data.recoveryCode! };
}

async function savePerson(cookie: string, body: Record<string, unknown>, key = randomUUID()) {
  return peopleRoute.POST(new Request(`${baseURL}/api/people`, {
    method: "POST",
    headers: headers({ cookie, "x-idempotency-key": key, "x-forwarded-for": `198.51.100.${Math.floor(Math.random() * 200) + 1}` }),
    body: JSON.stringify(body),
  }));
}

describe("server API integration with isolated PostgreSQL", () => {
  beforeAll(async () => {
    process.env.DATABASE_URL = "postgresql://imet:test@localhost/imet";
    process.env.BETTER_AUTH_SECRET = "integration-test-secret-that-is-long-enough-for-better-auth";
    process.env.BETTER_AUTH_URL = baseURL;
    process.env.CRON_SECRET = "dedicated-image-cleanup-secret";
    mockDatabaseState.database = drizzle(database, { schema });
    closeDatabase = () => database.close();
    const migration = await readFile(new URL("../drizzle/0000_initial.sql", import.meta.url), "utf8");
    for (const statement of migration.split("--> statement-breakpoint").map((value) => value.trim()).filter(Boolean)) {
      await database.exec(statement);
    }
  });

  afterAll(async () => {
    await closeDatabase?.();
  });

  it("enforces account ownership and serializes only public person fields", async () => {
    const alice = await registerAccount("alice");
    const bob = await registerAccount("bob");
    const aliceSave = await savePerson(alice.cookie, { name: "Alex Rivera", memory: "Met at the bookshop" });
    const bobSave = await savePerson(bob.cookie, { name: "Private contact" });
    const alicePerson = (await aliceSave.json() as { person: { id: string; memories: Array<Record<string, unknown>>; [key: string]: unknown } }).person;
    const bobPerson = (await bobSave.json() as { person: { id: string } }).person;

    expect(aliceSave.status).toBe(201);
    expect(alicePerson).not.toHaveProperty("ownerId");
    expect(alicePerson.memories[0]).not.toHaveProperty("ownerId");
    expect(alicePerson.memories[0]).not.toHaveProperty("personId");

    const collection = await peopleRoute.GET(new Request(`${baseURL}/api/people`, { headers: headers({ cookie: alice.cookie }) }));
    const listed = await collection.json() as { people: Array<{ id: string }> };
    expect(listed.people.map((person) => person.id)).toEqual([alicePerson.id]);

    const otherAccountDetail = await personRoute.GET(new Request(`${baseURL}/api/people/${bobPerson.id}`, { headers: headers({ cookie: alice.cookie }) }), { params: Promise.resolve({ id: bobPerson.id }) } satisfies PersonContext);
    expect(otherAccountDetail.status).toBe(404);
  });

  it("searches private memories through a POST body and keeps results owner-scoped", async () => {
    const owner = await registerAccount("search");
    const other = await registerAccount("searchother");
    await savePerson(owner.cookie, { name: "Garden contact", memory: "Met at the garden shop", city: "Bristol", tags: ["Plants"] });
    await savePerson(other.cookie, { name: "Private shop contact", memory: "Met at the garden shop" });
    const response = await searchRoute.POST(new Request(`${baseURL}/api/people/search`, {
      method: "POST",
      headers: headers({ cookie: owner.cookie }),
      body: JSON.stringify({ query: "garden", view: "all", sort: "added", city: "", tag: "" }),
    }));
    const result = await response.json() as { people: Array<{ name: string; memory: string }> };

    expect(response.status).toBe(200);
    expect(result.people).toHaveLength(1);
    expect(result.people[0]).toMatchObject({ name: "Garden contact", memory: "Met at the garden shop" });
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("makes person creation idempotent and rejects key reuse with different data", async () => {
    const owner = await registerAccount("repeat");
    const key = randomUUID();
    const payload = { name: "Morgan Lee", role: "Designer" };
    const first = await savePerson(owner.cookie, payload, key);
    const retried = await savePerson(owner.cookie, payload, key);
    const changed = await savePerson(owner.cookie, { name: "Different person" }, key);
    const firstPerson = (await first.json() as { person: { id: string } }).person;
    const retryPerson = (await retried.json() as { person: { id: string } }).person;

    expect(first.status).toBe(201);
    expect(retried.status).toBe(201);
    expect(retryPerson.id).toBe(firstPerson.id);
    expect(changed.status).toBe(409);
  });

  it("links introducers within one account and keeps memories valid after deleting the introducer", async () => {
    const owner = await registerAccount("link");
    const outsider = await registerAccount("outsider");
    const introducerResponse = await savePerson(owner.cookie, { name: "Introducer" });
    const introducer = (await introducerResponse.json() as { person: { id: string } }).person;
    const childResponse = await savePerson(owner.cookie, { name: "Introduced person", memory: "A useful connection", introducedBy: "Introducer", introducedById: introducer.id });
    const child = (await childResponse.json() as { person: { id: string } }).person;
    const rejected = await savePerson(outsider.cookie, { name: "Wrong owner", introducedBy: "Introducer", introducedById: introducer.id });
    const deleted = await personRoute.DELETE(new Request(`${baseURL}/api/people/${introducer.id}`, { method: "DELETE", headers: headers({ cookie: owner.cookie }) }), { params: Promise.resolve({ id: introducer.id }) } satisfies PersonContext);
    const remaining = await personRoute.GET(new Request(`${baseURL}/api/people/${child.id}`, { headers: headers({ cookie: owner.cookie }) }), { params: Promise.resolve({ id: child.id }) } satisfies PersonContext);
    const childAfterDelete = (await remaining.json() as { person: { memories: Array<{ introducedBy: string; introducedById: string | null }> } }).person;

    expect(childResponse.status).toBe(201);
    expect(rejected.status).toBe(400);
    expect(deleted.status).toBe(200);
    expect(childAfterDelete.memories[0]).toMatchObject({ introducedBy: "Introducer", introducedById: null });
  });

  it("edits and deletes individual memories within an owner's person timeline", async () => {
    const owner = await registerAccount("memedit");
    const outsider = await registerAccount("memother");
    const saved = await savePerson(owner.cookie, { name: "Timeline Person", memory: "First meeting", place: "Bookshop", metOn: "2026-01-10" });
    const person = (await saved.json() as { person: { id: string; memories: Array<{ id: string; note: string }> } }).person;
    const secondResponse = await memoriesRoute.POST(new Request(`${baseURL}/api/people/${person.id}/memories`, {
      method: "POST",
      headers: headers({ cookie: owner.cookie }),
      body: JSON.stringify({ note: "Second meeting", place: "Tea house", metOn: "2026-02-14", introducedBy: "Nadia", introducedById: null }),
    }), { params: Promise.resolve({ id: person.id }) } satisfies PersonContext);
    expect(secondResponse.status).toBe(200);
    const secondMemory = (await secondResponse.json() as { memory: { id: string } }).memory;
    const olderMemoryId = person.memories[0]!.id;

    const outsiderEdit = await memoryRoute.PATCH(new Request(`${baseURL}/api/people/${person.id}/memories/${olderMemoryId}`, {
      method: "PATCH",
      headers: headers({ cookie: outsider.cookie }),
      body: JSON.stringify({ note: "Hijacked", place: "", metOn: null, introducedBy: "", introducedById: null }),
    }), { params: Promise.resolve({ id: person.id, memoryId: olderMemoryId }) } satisfies MemoryContext);
    expect(outsiderEdit.status).toBe(404);

    const edited = await memoryRoute.PATCH(new Request(`${baseURL}/api/people/${person.id}/memories/${olderMemoryId}`, {
      method: "PATCH",
      headers: headers({ cookie: owner.cookie }),
      body: JSON.stringify({ note: "First meeting updated", place: "Corner bookshop", metOn: "2026-01-12", introducedBy: "Tariq", introducedById: null }),
    }), { params: Promise.resolve({ id: person.id, memoryId: olderMemoryId }) } satisfies MemoryContext);
    expect(edited.status).toBe(200);
    const editedData = await edited.json() as { memory: { note: string; place: string; metOn: string; introducedBy: string } };
    expect(editedData.memory).toMatchObject({ note: "First meeting updated", place: "Corner bookshop", metOn: "2026-01-12", introducedBy: "Tariq" });

    const outsiderDelete = await memoryRoute.DELETE(new Request(`${baseURL}/api/people/${person.id}/memories/${secondMemory.id}`, {
      method: "DELETE",
      headers: headers({ cookie: outsider.cookie }),
    }), { params: Promise.resolve({ id: person.id, memoryId: secondMemory.id }) } satisfies MemoryContext);
    expect(outsiderDelete.status).toBe(404);

    const removed = await memoryRoute.DELETE(new Request(`${baseURL}/api/people/${person.id}/memories/${secondMemory.id}`, {
      method: "DELETE",
      headers: headers({ cookie: owner.cookie }),
    }), { params: Promise.resolve({ id: person.id, memoryId: secondMemory.id }) } satisfies MemoryContext);
    expect(removed.status).toBe(200);

    const reloaded = await personRoute.GET(new Request(`${baseURL}/api/people/${person.id}`, { headers: headers({ cookie: owner.cookie }) }), { params: Promise.resolve({ id: person.id }) } satisfies PersonContext);
    const after = (await reloaded.json() as { person: { memory: string; memories: Array<{ id: string; note: string }> } }).person;
    expect(after.memories).toHaveLength(1);
    expect(after.memories[0]).toMatchObject({ id: olderMemoryId, note: "First meeting updated" });
    expect(after.memory).toBe("First meeting updated");
  });

  it("consumes recovery codes once and revokes every prior session", async () => {
    const owner = await registerAccount("recover");
    const [first, second] = await Promise.all([
      accountRequest("recover", { username: owner.username, recoveryCode: owner.recoveryCode, password: "replacement-password-one" }),
      accountRequest("recover", { username: owner.username, recoveryCode: owner.recoveryCode, password: "replacement-password-two" }),
    ]);
    const outcomes = [first, second];
    expect(outcomes.filter((response) => response.status === 200)).toHaveLength(1);
    expect(outcomes.filter((response) => response.status === 400)).toHaveLength(1);

    const oldSession = await peopleRoute.GET(new Request(`${baseURL}/api/people`, { headers: headers({ cookie: owner.cookie }) }));
    expect(oldSession.status).toBe(401);
    const reused = await accountRequest("recover", { username: owner.username, recoveryCode: owner.recoveryCode, password: "replacement-password-three" });
    expect(reused.status).toBe(400);
  });

  it("reads account settings and updates owner-scoped preferences with the stable contract", async () => {
    const owner = await registerAccount("settings");
    const other = await registerAccount("otherprefs");
    const accountContext = { params: Promise.resolve({ action: "account" }) } satisfies Action;
    const settingsContext = { params: Promise.resolve({ action: "settings" }) } satisfies Action;
    const before = await accountRoute.GET(new Request(`${baseURL}/api/account/account`, { headers: headers({ cookie: owner.cookie }) }), accountContext);
    const initial = await before.json() as { user: { username: string; createdAt: string }; settings: { appearance: string; pauseMotion: boolean } };
    const update = await accountRoute.PUT(new Request(`${baseURL}/api/account/settings`, {
      method: "PUT",
      headers: headers({ cookie: owner.cookie }),
      body: JSON.stringify({ appearance: "dark", pauseMotion: true }),
    }), settingsContext);
    const saved = await update.json() as { settings: { appearance: string; pauseMotion: boolean } };
    const otherView = await accountRoute.GET(new Request(`${baseURL}/api/account/account`, { headers: headers({ cookie: other.cookie }) }), accountContext);
    const otherSettings = await otherView.json() as { settings: { appearance: string; pauseMotion: boolean } };
    const invalid = await accountRoute.PUT(new Request(`${baseURL}/api/account/settings`, {
      method: "PUT",
      headers: headers({ cookie: owner.cookie }),
      body: JSON.stringify({ appearance: "sepia", pauseMotion: false, ownerId: "attacker" }),
    }), settingsContext);

    expect(before.status).toBe(200);
    expect(initial.user).toMatchObject({ username: owner.username });
    expect(Number.isNaN(Date.parse(initial.user.createdAt))).toBe(false);
    expect(initial.settings).toEqual({ appearance: "system", pauseMotion: false });
    expect(update.status).toBe(200);
    expect(saved.settings).toEqual({ appearance: "dark", pauseMotion: true });
    expect(otherSettings.settings).toEqual({ appearance: "system", pauseMotion: false });
    expect(invalid.status).toBe(400);
  });

  it("exports an account without leaking synthetic email or database ownership fields", async () => {
    const owner = await registerAccount("export");
    await savePerson(owner.cookie, { name: "Exported memory", memory: "A shared story" });
    const response = await accountRoute.GET(new Request(`${baseURL}/api/account/export`, { headers: headers({ cookie: owner.cookie }) }), { params: Promise.resolve({ action: "export" }) } satisfies Action);
    const result = await response.json() as { account: Record<string, unknown>; people: Array<Record<string, unknown>> };

    expect(response.status).toBe(200);
    expect(result.account).toMatchObject({ username: owner.username });
    expect(result.account).not.toHaveProperty("email");
    expect(result.people[0]).toMatchObject({ name: "Exported memory", memory: "A shared story" });
    expect(result.people[0]).not.toHaveProperty("ownerId");
  });

  it("revokes a selected other session without exposing its token", async () => {
    const owner = await registerAccount("sessions");
    const login = await accountRequest("login", { username: owner.username, password: defaultPassword });
    const secondCookie = cookieFrom(login);
    const listed = await accountRoute.GET(new Request(`${baseURL}/api/account/sessions`, { headers: headers({ cookie: owner.cookie }) }), { params: Promise.resolve({ action: "sessions" }) } satisfies Action);
    const sessions = (await listed.json() as { sessions: Array<{ id: string; current: boolean; [key: string]: unknown }> }).sessions;
    const other = sessions.find((item) => !item.current);
    expect(other).toBeTruthy();
    expect(sessions.every((item) => !Object.hasOwn(item, "token"))).toBe(true);

    const revoke = await accountRequest("revoke-session", { sessionId: other!.id }, owner.cookie);
    const after = await accountRoute.GET(new Request(`${baseURL}/api/account/sessions`, { headers: headers({ cookie: owner.cookie }) }), { params: Promise.resolve({ action: "sessions" }) } satisfies Action);
    const remaining = (await after.json() as { sessions: Array<{ id: string }> }).sessions;
    const revokedCheck = await peopleRoute.GET(new Request(`${baseURL}/api/people`, { headers: headers({ cookie: secondCookie }) }));

    expect(revoke.status).toBe(200);
    expect(remaining.some((item) => item.id === other!.id)).toBe(false);
    expect(revokedCheck.status).toBe(401);
  });

  it("deletes the account and cascades linked memories while queuing owned images", async () => {
    const owner = await registerAccount("delete");
    const other = await registerAccount("stays");
    const introducerResponse = await savePerson(owner.cookie, { name: "Account-owned introducer" });
    const introducer = (await introducerResponse.json() as { person: { id: string } }).person;
    const childResponse = await savePerson(owner.cookie, { name: "Account-owned introduction", memory: "Met here", introducedBy: "Account-owned introducer", introducedById: introducer.id });
    await database.query("UPDATE person SET image_key = $1 WHERE id = $2", ["account-image-fixture", introducer.id]);
    await savePerson(other.cookie, { name: "Other-owned" });
    const response = await accountRequest("delete-account", { password: defaultPassword }, owner.cookie);
    const accountCount = await database.query("SELECT COUNT(*)::int AS count FROM \"user\" WHERE username = $1", [owner.username]);
    const otherPeople = await database.query("SELECT COUNT(*)::int AS count FROM person WHERE owner_id = (SELECT id FROM \"user\" WHERE username = $1)", [other.username]);
    const ownerMemories = await database.query("SELECT COUNT(*)::int AS count FROM memory WHERE owner_id = (SELECT id FROM \"user\" WHERE username = $1)", [owner.username]);
    const imageQueue = await database.query("SELECT key FROM image_cleanup WHERE key = $1", ["account-image-fixture"]);
    const otherCollection = await peopleRoute.GET(new Request(`${baseURL}/api/people`, { headers: headers({ cookie: other.cookie }) }));

    expect(childResponse.status).toBe(201);
    expect(response.status).toBe(200);
    expect((accountCount.rows[0] as { count: number }).count).toBe(0);
    expect((otherPeople.rows[0] as { count: number }).count).toBe(1);
    expect((ownerMemories.rows[0] as { count: number }).count).toBe(0);
    expect(imageQueue.rows).toHaveLength(1);
    expect(otherCollection.status).toBe(200);
  });

  it("stores private normalized images, enforces owner access, and drains queued deletes", async () => {
    const owner = await registerAccount("imageowner");
    const other = await registerAccount("imageother");
    const save = await savePerson(owner.cookie, { name: "Image person" });
    const person = (await save.json() as { person: { id: string; imageKey: string | null } }).person;
    const source = await sharp({ create: { width: 36, height: 24, channels: 3, background: "#8a5c32" } }).png().toBuffer();
    mockDatabaseState.objects.clear();
    const context = { params: Promise.resolve({ id: person.id }) };
    const endpoint = baseURL + "/api/people/" + person.id + "/image";
    const put = (cookie: string) => imageRoute.POST(new Request(endpoint, {
      method: "POST", headers: headers({ cookie, "content-type": "image/png" }), body: source,
    }), context);
    expect((await put(other.cookie)).status).toBe(404);
    expect(mockDatabaseState.objects.size).toBe(0);
    const upload = await imageRoute.POST(new Request(`${baseURL}/api/people/${person.id}/image`, {
      method: "POST", headers: headers({ cookie: owner.cookie, "content-type": "image/png" }), body: source,
    }), { params: Promise.resolve({ id: person.id }) } satisfies PersonContext);
    expect(upload.status, await upload.clone().text()).toBe(200);
    const uploadedPerson = await personRoute.GET(new Request(`${baseURL}/api/people/${person.id}`, { headers: headers({ cookie: owner.cookie }) }), { params: Promise.resolve({ id: person.id }) } satisfies PersonContext);
    const serialized = (await uploadedPerson.json() as { person: { imageKey: string } }).person;
    const key = [...mockDatabaseState.objects.keys()][0];
    const denied = await imageRoute.GET(new Request(`${baseURL}/api/people/${person.id}/image`, { headers: headers({ cookie: other.cookie }) }), { params: Promise.resolve({ id: person.id }) } satisfies PersonContext);
    const fetched = await imageRoute.GET(new Request(`${baseURL}/api/people/${person.id}/image`, { headers: headers({ cookie: owner.cookie }) }), { params: Promise.resolve({ id: person.id }) } satisfies PersonContext);
    expect(fetched.status).toBe(200);
    const fetchedBytes = Buffer.from(await fetched.arrayBuffer());
    const fetchedMetadata = await sharp(fetchedBytes).metadata();

    expect(serialized.imageKey).toBe(`/api/people/${person.id}/image`);
    expect(serialized.imageKey).not.toContain(key);
    expect(denied.status).toBe(404);
    expect(fetched.headers.get("cache-control")).toBe("private, no-store");
    expect(fetched.headers.get("content-type")).toBe("image/webp");
    expect(fetchedMetadata.format).toBe("webp");

    const runCleanup = () => imageCleanupRoute.GET(new Request(baseURL + "/api/cron/image-cleanup", {
      headers: { authorization: "Bearer " + process.env.CRON_SECRET },
    }));
    expect((await put(owner.cookie)).status).toBe(200);
    expect(mockDatabaseState.objects.size).toBe(2);
    mockDatabaseState.failDelete = true;
    expect((await runCleanup()).status).toBe(503);
    mockDatabaseState.failDelete = false;
    expect((await runCleanup()).status).toBe(200);
    expect(mockDatabaseState.objects.has(key)).toBe(false);
    expect(mockDatabaseState.objects.size).toBe(1);
    const [replacement] = mockDatabaseState.objects.keys();
    await database.query("INSERT INTO image_cleanup (key) VALUES ($1)", [replacement]);
    expect((await runCleanup()).status).toBe(200);
    expect(mockDatabaseState.objects.has(replacement)).toBe(true);
    const removed = await imageRoute.DELETE(new Request(`${baseURL}/api/people/${person.id}/image`, {
      method: "DELETE", headers: headers({ cookie: owner.cookie }),
    }), { params: Promise.resolve({ id: person.id }) } satisfies PersonContext);
    const unauthenticatedCleanup = await imageCleanupRoute.POST(new Request(`${baseURL}/api/cron/image-cleanup`, { method: "POST" }));
    const cleanup = await imageCleanupRoute.POST(new Request(`${baseURL}/api/cron/image-cleanup`, { method: "POST", headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } }));
    const cleanupResult = await cleanup.json() as { deleted: number; failed: number };

    expect(removed.status).toBe(200);
    expect(unauthenticatedCleanup.status).toBe(401);
    expect(cleanup.status).toBe(200);
    expect(cleanupResult).toMatchObject({ deleted: 1, failed: 0 });
    expect(mockDatabaseState.objects.size).toBe(0);
  });

  it("applies concurrent rate limits atomically and rolls back earlier counters on rejection", async () => {
    const bucket = randomUUID();
    const networkKey = `test-network-${randomUUID()}`;
    const attempts = await Promise.allSettled(Array.from({ length: 5 }, () => consumeLimits([{ key: networkKey, max: 3 }], bucket)));
    const count = await database.query("SELECT count FROM usage WHERE key = $1 AND bucket = $2", [networkKey, bucket]);
    const firstKey = `test-first-${randomUUID()}`;
    const fullKey = `test-full-${randomUUID()}`;
    const rollbackBucket = randomUUID();
    await consumeLimits([{ key: fullKey, max: 1 }], rollbackBucket);
    const rejected = await consumeLimits([{ key: firstKey, max: 1 }, { key: fullKey, max: 1 }], rollbackBucket).then(() => false, () => true);
    const rolledBack = await database.query("SELECT count FROM usage WHERE key = $1 AND bucket = $2", [firstKey, rollbackBucket]);

    expect(attempts.filter((result) => result.status === "fulfilled")).toHaveLength(3);
    expect(count.rows[0]).toMatchObject({ count: 3 });
    expect(rejected).toBe(true);
    expect(rolledBack.rows).toHaveLength(0);
  });

  it("rejects cross-site and oversized custom requests, and blocks direct username sign-in", async () => {
    const noOrigin = await peopleRoute.POST(new Request(`${baseURL}/api/people`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-idempotency-key": randomUUID() },
      body: JSON.stringify({ name: "Blocked" }),
    }));
    const oversized = await accountRequest("login", { username: "large", password: "x".repeat(9000) });
    const direct = await authRoute.POST(new Request(`${baseURL}/api/auth/sign-in/username`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ username: "nobody", password: defaultPassword }),
    }));
    const directSessionList = await authRoute.GET(new Request(`${baseURL}/api/auth/list-sessions`, { headers: headers() }));
    const directSession = await authRoute.GET(new Request(`${baseURL}/api/auth/get-session`, { headers: headers() }));
    const oversizedAuth = await authRoute.POST(new Request(`${baseURL}/api/auth/sign-out`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ padding: "x".repeat(9000) }),
    }));

    expect(noOrigin.status).toBe(403);
    expect(oversized.status).toBe(413);
    expect(direct.status).toBe(404);
    expect(directSessionList.status).toBe(404);
    expect(directSession.status).toBe(404);
    expect(oversizedAuth.status).toBe(413);
  });
});
