import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/server/http";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(async (_request: Request) => ({ user: { id: "account-user" } })),
  consumeLimits: vi.fn(async (_limits: Array<{ key: string; max: number }>) => undefined),
  privateKey: vi.fn((value: string) => `private-${value}`),
  interpretAccountPeople: vi.fn(async (_ownerId: string, _criteria: unknown, _options: unknown) => []),
}));

vi.mock("@/lib/server/session", () => ({ requireSession: mocks.requireSession }));
vi.mock("@/lib/server/rate-limit", () => ({ consumeLimits: mocks.consumeLimits, privateKey: mocks.privateKey, authLimit: vi.fn(async () => undefined) }));
vi.mock("@/lib/server/account-search", () => ({ interpretAccountPeople: mocks.interpretAccountPeople }));

const { POST } = await import("@/app/api/ai/interpret/route");
const { POST: createDemoSession } = await import("@/app/api/demo/session/route");

const secret = "demo-session-test-secret-long-enough-for-account-config";
const validCriteria = { terms: ["photographer"], city: "islamabad", tag: "", introducedBy: "" };

function request(body: unknown, cookie?: string) {
  return new Request("http://imet.test/api/ai/interpret", {
    method: "POST",
    headers: { origin: "http://imet.test", "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });
}

function mockCompletion(content: string) {
  return vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ choices: [{ message: { role: "assistant", content } }] }));
}

beforeEach(() => {
  vi.stubEnv("BETTER_AUTH_URL", "http://imet.test");
  vi.stubEnv("BETTER_AUTH_SECRET", secret);
  vi.stubEnv("DATABASE_URL", "postgresql://imet:test@localhost/imet");
  vi.stubEnv("GROQ_API_KEY", "test-groq-secret");
  mocks.requireSession.mockResolvedValue({ user: { id: "account-user" } });
  mocks.consumeLimits.mockResolvedValue(undefined);
  mocks.interpretAccountPeople.mockResolvedValue([]);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("POST /api/ai/interpret", () => {
  it("sends only the query to Groq and returns owner-scoped results for an account", async () => {
    const fetchMock = mockCompletion(JSON.stringify(validCriteria));
    mocks.interpretAccountPeople.mockResolvedValueOnce([{ person: { id: "p1", name: "Ayesha Khan" }, reasons: [{ field: "Role", text: "Photographer", match: "Photographer" }] }] as never);
    const response = await POST(request({ query: "Woh photographer jo Islamabad mein mila tha", view: "all", sort: "added", city: "", tag: "" }));
    const result = await response.json() as { mode: string; criteria: unknown; results: unknown[] };
    const providerRequest = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as { model: string; messages: Array<{ role: string; content: string }> };

    expect(response.status).toBe(200);
    expect(result.mode).toBe("account");
    expect(result.criteria).toEqual(validCriteria);
    expect(result.results).toHaveLength(1);
    expect(providerRequest.model).toBe("openai/gpt-oss-120b");
    expect(providerRequest.messages[1]).toEqual({ role: "user", content: JSON.stringify({ query: "Woh photographer jo Islamabad mein mila tha" }) });
    expect(mocks.interpretAccountPeople).toHaveBeenCalledWith("account-user", validCriteria, { favorites: false, city: "", tag: "", sort: "added" });
    expect(mocks.consumeLimits).toHaveBeenCalledWith([
      { key: "ai:extract:global", max: 500 },
      { key: "ai:interpret:account:private-account-user", max: 20 },
    ]);
  });

  it("requires an account or signed demo session before charging or calling Groq", async () => {
    mocks.requireSession.mockRejectedValue(new HttpError(401, "Log in to open your private collection."));
    const fetchMock = vi.spyOn(globalThis, "fetch");
    const response = await POST(request({ query: "photo walk", view: "all", sort: "added", city: "", tag: "" }));

    expect(response.status).toBe(401);
    expect(mocks.consumeLimits).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("issues a signed demo session and uses demo caps, returning criteria only", async () => {
    mocks.requireSession.mockRejectedValue(new HttpError(401, "Log in to open your private collection."));
    const sessionResponse = await createDemoSession(new Request("http://imet.test/api/demo/session", {
      method: "POST", headers: { origin: "http://imet.test", "content-type": "application/json", "x-forwarded-for": "198.51.100.7" }, body: "{}",
    }));
    const cookie = sessionResponse.headers.getSetCookie().map((value) => value.split(";", 1)[0]).join("; ");
    expect(sessionResponse.status).toBe(200);
    expect(cookie).toContain("imet_demo_session=");
    mockCompletion(JSON.stringify(validCriteria));
    const response = await POST(request({ query: "photographer in Islamabad", view: "all", sort: "added", city: "", tag: "" }, cookie));
    const result = await response.json() as { mode: string; results: unknown; criteria: unknown };

    expect(response.status).toBe(200);
    expect(result.mode).toBe("demo");
    expect(result.results).toBeNull();
    expect(result.criteria).toEqual(validCriteria);
    expect(mocks.interpretAccountPeople).not.toHaveBeenCalled();
    expect(mocks.consumeLimits).toHaveBeenCalledWith([
      { key: "ai:demo:global", max: 60 },
      { key: expect.stringMatching(/^ai:demo:session:private-/), max: 3 },
    ]);
  });

  it("rejects tampered demo session cookies", async () => {
    mocks.requireSession.mockRejectedValue(new HttpError(401, "Log in to open your private collection."));
    const response = await POST(request({ query: "photographer", view: "all", sort: "added", city: "", tag: "" }, "imet_demo_session=eyJzaWQiOiJ4IiwiZXhwIjo5OTk5OTk5OTk5fQ.bad"));
    expect(response.status).toBe(401);
    expect(mocks.consumeLimits).not.toHaveBeenCalled();
  });

  it("returns a generic message for invalid model output without leaking it", async () => {
    mockCompletion("{not json");
    const response = await POST(request({ query: "photographer", view: "all", sort: "added", city: "", tag: "" }));
    const result = await response.json() as { error: string };

    expect(response.status).toBe(502);
    expect(result.error).toBe("Memory search is unavailable right now. Search by name, place, or tag.");
  });

  it("turns a rate limit rejection into the documented unavailable message", async () => {
    mocks.consumeLimits.mockRejectedValueOnce(new HttpError(429, "This service has reached its limit."));
    const response = await POST(request({ query: "photographer", view: "all", sort: "added", city: "", tag: "" }));
    const result = await response.json() as { error: string };

    expect(response.status).toBe(429);
    expect(result.error).toBe("Memory search is unavailable right now. Search by name, place, or tag.");
  });
});
