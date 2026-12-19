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

const inbox = new Map<string, string>();
const mailTransport = vi.fn(async (target: RequestInfo | URL, init?: RequestInit) => {
  if (String(target) !== "https://api.resend.com/emails") throw new Error("Unexpected network call");
  const message = JSON.parse(String(init?.body));
  const link = message.text.match(/https?:\/\/\S+/)?.[0];
  if (!link || !link.startsWith(`${baseURL}/api/auth/`)) throw new Error("Missing auth link");
  inbox.set(message.to, link);
  return Response.json({ id: randomUUID() });
});

async function openEmail(email: string) {
  const link = inbox.get(email);
  if (!link) throw new Error("No email received");
  inbox.delete(email);
  const response = await authRoute.GET(new Request(link));
  expect(response.status, await response.clone().text()).toBe(302);
  return new URL(response.headers.get("location")!, baseURL);
}

async function registerAccount(prefix: string) {
  const email = `${prefix}_${randomUUID().slice(0, 8)}@example.com`;
  const credentials = { email, password: defaultPassword };
  const response = await accountRequest("register", credentials);
  expect(response.status, await response.clone().text()).toBe(201);
  expect(cookieFrom(response)).toBe("imet_event=email_signup");
  expect((await openEmail(email)).href).toBe(`${baseURL}/login?verified=1`);
  const login = await accountRequest("login", credentials);
  expect(login.status, await login.clone().text()).toBe(200);
  const cookie = cookieFrom(login);
  expect(cookie).toContain("imet_event=email_login");
  expect(cookie).toContain("session_token");
  return { email, cookie };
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
    vi.stubEnv("GOOGLE_CLIENT_ID", "test-client");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "test-only");
    vi.stubEnv("RESEND_API_KEY", "test-only");
    vi.stubEnv("EMAIL_FROM", "test@example.com");
    vi.stubGlobal("fetch", mailTransport);
    process.env.CRON_SECRET = "dedicated-image-cleanup-secret";
    mockDatabaseState.database = drizzle(database, { schema });
    closeDatabase = () => database.close();
    const journal = JSON.parse(await readFile(new URL("../drizzle/meta/_journal.json", import.meta.url), "utf8"));
    const scripts = await Promise.all(journal.entries.map(({ tag }: { tag: string }) => readFile(new URL(`../drizzle/${tag}.sql`, import.meta.url), "utf8")));
    const migration = scripts.join("--> statement-breakpoint");
    for (const statement of migration.split("--> statement-breakpoint").map((value) => value.trim()).filter(Boolean)) {
      await database.exec(statement);
    }
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    await closeDatabase?.();
  });

  it("rejects usernames and placeholders, normalizes email and requires verification", async () => {
    const email = "signup@example.com";
    const input = { email: "  Signup@Example.com ", password: defaultPassword };
    for (const action of ["register", "login"]) {
      expect((await accountRequest(action, { username: "legacy", password: defaultPassword })).status).toBe(400);
      expect((await accountRequest(action, { ...input, email: "old@account.invalid" })).status).toBe(400);
    }
    expect((await accountRequest("register", input)).status).toBe(201);
    expect((await accountRequest("login", input)).status).toBe(403);
    inbox.delete(email);
    expect((await accountRequest("resend", { email })).status).toBe(200);
    await openEmail(email);
    expect((await accountRequest("login", input)).status).toBe(200);
    expect((await accountRequest("register", input)).status).toBe(201);
    expect(inbox.has(email)).toBe(false);
  });

  it("reports failed email delivery and permits retry", async () => {
    const email = "retry@example.com";
    mailTransport.mockResolvedValueOnce(new Response(null, { status: 503 }));
    expect((await accountRequest("register", { email, password: defaultPassword })).status).toBe(503);
    expect((await accountRequest("resend", { email })).status).toBe(200);
    expect((await openEmail(email)).pathname).toBe("/login");
  });

  let googleClient = 0;
  async function googleCallback(email?: string, emailVerified = true, sessionCookie?: string) {
    const response = sessionCookie ? await accountRequest("link-google", {}, sessionCookie) : await authRoute.POST(new Request(`${baseURL}/api/auth/sign-in/social`, {
      method: "POST", headers: headers({ "x-forwarded-for": `192.0.2.${++googleClient}` }),
      body: JSON.stringify({ provider: "google", callbackURL: "/people", errorCallbackURL: "/login", disableRedirect: true }),
    }));
    expect(response.status, await response.clone().text()).toBe(200);
    const url = new URL((await response.json()).url);
    expect(url.hostname).toBe("accounts.google.com");
    expect(url.searchParams.get("redirect_uri")).toBe(`${baseURL}/api/auth/callback/google`);
    const params = new URLSearchParams({ state: url.searchParams.get("state")! });
    if (email) {
      const { getAuth } = await import("@/lib/server/auth");
      const provider = (await getAuth().$context).socialProviders.find((item) => item.id === "google");
      if (!provider) throw new Error("Google is not configured");
      const id = `fixture-${email}`;
      vi.spyOn(provider, "validateAuthorizationCode").mockResolvedValueOnce({ accessToken: "fixture" });
      vi.spyOn(provider, "getUserInfo").mockResolvedValueOnce({
        user: { email, emailVerified, name: "Test account" }, data: { sub: id, email, email_verified: emailVerified },
      });
      params.set("code", "fixture");
    } else params.set("error", "access_denied");
    return authRoute.GET(new Request(`${baseURL}/api/auth/callback/google?${params}`, { headers: { cookie: [sessionCookie, cookieFrom(response)].filter(Boolean).join("; ") } }));
  }

  it("handles cancelling Google sign-in", async () => {
    const back = await googleCallback();
    expect(back.headers.get("location")).toContain("/login?error=");
  });

  it("creates a Google account, signs in again and deletes it without a password", async () => {
    const email = "google@example.com";
    const first = await googleCallback(email);
    expect(first.headers.get("location")).toContain("/people");
    const second = await googleCallback(email);
    expect(cookieFrom(first)).toContain("imet_event=google_signup");
    expect(cookieFrom(second)).toContain("imet_event=google_login");
    const cookie = cookieFrom(second);
    const settings = await accountRoute.GET(new Request(`${baseURL}/api/account/account`, { headers: headers({ cookie }) }), { params: Promise.resolve({ action: "account" }) });
    expect((await settings.json()).user).toMatchObject({ email, hasPassword: false });
    await accountRequest("recover", { email });
    expect(inbox.has(email)).toBe(false);
    expect((await accountRequest("delete-account", {}, cookie)).status).toBe(400);
    expect((await accountRequest("delete-account", { confirm: true }, cookie)).status).toBe(200);
    expect((await peopleRoute.GET(new Request(`${baseURL}/api/people`, { headers: headers({ cookie: cookieFrom(first) }) }))).status).toBe(401);
  });

  it("links Google explicitly only for the matching profile and honors reset preferences", async () => {
    const owner = await registerAccount("explicit");
    const saveMail = (resetLinks: boolean) => accountRoute.PUT(new Request(`${baseURL}/api/account/mail`, {
      method: "PUT", headers: headers({ cookie: owner.cookie }),
      body: JSON.stringify({ verificationNotices: true, resetNotices: true, resetLinks }),
    }), { params: Promise.resolve({ action: "mail" }) });
    expect((await saveMail(false)).status).toBe(400);
    const mismatch = await googleCallback(`other-${owner.email}`, true, owner.cookie);
    expect(mismatch.headers.get("location")).toContain("/settings?error=");
    const linked = await googleCallback(owner.email, true, owner.cookie);
    expect(linked.headers.get("location")).toContain("/settings?linked=1");
    expect((await accountRequest("link-google", {}, owner.cookie)).status).toBe(409);
    expect((await saveMail(false)).status).toBe(200);
    expect((await accountRequest("recover", { email: owner.email })).status).toBe(200);
    expect(inbox.has(owner.email)).toBe(false);
    expect((await saveMail(true)).status).toBe(200);
    await accountRequest("recover", { email: owner.email });
    expect(inbox.has(owner.email)).toBe(true);
    const token = (await openEmail(owner.email)).searchParams.get("token");
    mailTransport.mockResolvedValueOnce(Response.json({ id: randomUUID() }));
    expect((await accountRequest("reset", { token, password: "another long test password" })).status).toBe(200);
    expect(String(mailTransport.mock.calls.at(-1)?.[1]?.body)).toContain("Your iMet password was reset");
  });

  it("records verification outcomes without sending tokens or email in event data", async () => {
    const email = `analytics-${randomUUID()}@example.com`;
    const input = { email, password: defaultPassword };
    await accountRequest("register", input);
    const response = await authRoute.GET(new Request(inbox.get(email)!));
    expect(cookieFrom(response)).toBe("imet_event=email_verified");
    expect(cookieFrom(await accountRequest("register", input))).toBe("");
    const invalid = await authRoute.GET(new Request(`${baseURL}/api/auth/verify-email?token=invalid&callbackURL=/login`));
    expect(cookieFrom(invalid)).toBe("imet_event=email_verification_failed");
  });

  it("only links verified addresses and keeps the original collection", async () => {
    const email = "linking@example.com";
    const input = { email, password: defaultPassword };
    await accountRequest("register", input);
    expect((await googleCallback(email)).headers.get("location")).toContain("/login?error=");
    await openEmail(email);
    expect((await googleCallback(email, false)).headers.get("location")).toContain("/login?error=");
    const login = await accountRequest("login", input);
    await savePerson(cookieFrom(login), { name: "Saved before linking" });
    const cookie = cookieFrom(await googleCallback(email));
    const collection = await peopleRoute.GET(new Request(`${baseURL}/api/people`, { headers: headers({ cookie }) }));
    expect((await collection.json()).people).toMatchObject([{ name: "Saved before linking" }]);
    expect((await accountRequest("delete-account", { confirm: true }, cookie)).status).toBe(400);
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

  it("consumes a reset link once, even concurrently, and revokes previous sessions", async () => {
    const owner = await registerAccount("recover");
    const sent = await accountRequest("recover", { email: owner.email });
    const unknown = await accountRequest("recover", { email: "not-registered@example.com" });
    expect(sent.status).toBe(200);
    expect(await sent.json()).toEqual(await unknown.json());
    const callback = await openEmail(owner.email);
    expect(callback.pathname).toBe("/recover");
    const token = callback.searchParams.get("token");
    expect(token).toBeTruthy();
    const password = "replacement-password-one";
    const outcomes = await Promise.all([accountRequest("reset", { token, password }), accountRequest("reset", { token, password })]);
    expect(outcomes.map((response) => response.status).sort()).toEqual([200, 400]);
    const oldSession = await peopleRoute.GET(new Request(`${baseURL}/api/people`, { headers: headers({ cookie: owner.cookie }) }));
    expect(oldSession.status).toBe(401);
    expect((await accountRequest("reset", { token, password })).status).toBe(400);
    expect((await accountRequest("login", { email: owner.email, password })).status).toBe(200);
  });

  it("changes the display name and moves the account to a verified new email", async () => {
    const owner = await registerAccount("profile");
    const renamed = await accountRequest("display-name", { displayName: "Renamed Person" }, owner.cookie);
    expect(renamed.status).toBe(200);
    const settings = await accountRoute.GET(new Request(`${baseURL}/api/account/account`, { headers: headers({ cookie: owner.cookie }) }), { params: Promise.resolve({ action: "account" }) });
    expect((await settings.json() as { user: { displayName: string } }).user.displayName).toBe("Renamed Person");

    const taken = await registerAccount("taken");
    expect((await accountRequest("email", { newEmail: taken.email }, owner.cookie)).status).toBe(200);
    expect(inbox.has(taken.email)).toBe(false);

    const next = "moved@example.com";
    expect((await accountRequest("email", { newEmail: next }, owner.cookie)).status).toBe(200);
    expect((await openEmail(next)).href).toBe(`${baseURL}/login?verified=1`);
    expect((await accountRequest("login", { email: owner.email, password: defaultPassword })).status).toBe(401);
    expect((await accountRequest("login", { email: next, password: defaultPassword })).status).toBe(200);
    const collection = await peopleRoute.GET(new Request(`${baseURL}/api/people`, { headers: headers({ cookie: owner.cookie }) }));
    expect(collection.status).toBe(200);
  });

  it("reads account settings and updates owner-scoped preferences with the stable contract", async () => {
    const owner = await registerAccount("settings");
    const other = await registerAccount("otherprefs");
    const accountContext = { params: Promise.resolve({ action: "account" }) } satisfies Action;
    const settingsContext = { params: Promise.resolve({ action: "settings" }) } satisfies Action;
    const before = await accountRoute.GET(new Request(`${baseURL}/api/account/account`, { headers: headers({ cookie: owner.cookie }) }), accountContext);
    const initial = await before.json() as { user: { email: string; createdAt: string }; settings: { appearance: string; pauseMotion: boolean } };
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
    expect(initial.user).toMatchObject({ email: owner.email, hasPassword: true });
    expect(Number.isNaN(Date.parse(initial.user.createdAt))).toBe(false);
    expect(initial.settings).toEqual({ appearance: "system", pauseMotion: false });
    expect(update.status).toBe(200);
    expect(saved.settings).toEqual({ appearance: "dark", pauseMotion: true });
    expect(otherSettings.settings).toEqual({ appearance: "system", pauseMotion: false });
    expect(invalid.status).toBe(400);
  });

  it("exports an account with its email but no database ownership fields", async () => {
    const owner = await registerAccount("export");
    await savePerson(owner.cookie, { name: "Exported memory", memory: "A shared story" });
    const response = await accountRoute.GET(new Request(`${baseURL}/api/account/export`, { headers: headers({ cookie: owner.cookie }) }), { params: Promise.resolve({ action: "export" }) } satisfies Action);
    const result = await response.json() as { account: Record<string, unknown>; people: Array<Record<string, unknown>> };

    expect(response.status).toBe(200);
    expect(result.account).toMatchObject({ email: owner.email });
    expect(result.account).not.toHaveProperty("username");
    expect(result.people[0]).toMatchObject({ name: "Exported memory", memory: "A shared story" });
    expect(result.people[0]).not.toHaveProperty("ownerId");
  });

  it("revokes a selected other session without exposing its token", async () => {
    const owner = await registerAccount("sessions");
    const login = await accountRequest("login", { email: owner.email, password: defaultPassword });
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
    const accountCount = await database.query("SELECT COUNT(*)::int AS count FROM \"user\" WHERE email = $1", [owner.email]);
    const otherPeople = await database.query("SELECT COUNT(*)::int AS count FROM person WHERE owner_id = (SELECT id FROM \"user\" WHERE email = $1)", [other.email]);
    const ownerMemories = await database.query("SELECT COUNT(*)::int AS count FROM memory WHERE owner_id = (SELECT id FROM \"user\" WHERE email = $1)", [owner.email]);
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
