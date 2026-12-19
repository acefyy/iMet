import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/server/http";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(async (_request: Request) => ({ user: { id: "account-user" } })),
  consumeLimits: vi.fn(async (_limits: { key: string; max: number }[]) => undefined),
  privateKey: vi.fn((value: string) => `private-${value}`),
}));

vi.mock("@/lib/server/session", () => ({ requireSession: mocks.requireSession }));
vi.mock("@/lib/server/rate-limit", () => ({
  consumeLimits: mocks.consumeLimits,
  privateKey: mocks.privateKey,
  authLimit: vi.fn(async () => undefined),
}));

const { POST } = await import("@/app/api/ai/extract/route");
const { POST: createDemoSession } = await import("@/app/api/demo/session/route");

const sourceText = "Met Sam at the garden shop. They work at Fern Studio in Bristol.";
const validDraft = {
  name: "Sam",
  role: "",
  organization: "Fern Studio",
  city: "Bristol",
  phone: "",
  memory: "Met at the garden shop.",
  place: "the garden shop",
  metOn: "",
  introducedBy: "",
  tags: [],
};

function request(body: unknown) {
  return new Request("http://imet.test/api/ai/extract", {
    method: "POST",
    headers: { origin: "http://imet.test", "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function mockCompletion(content: string) {
  return vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({
    choices: [{ message: { role: "assistant", content } }],
  }));
}

async function responseData(response: Response) {
  return await response.json() as Record<string, unknown>;
}

beforeEach(() => {
  vi.stubEnv("BETTER_AUTH_URL", "http://imet.test");
  vi.stubEnv("BETTER_AUTH_SECRET", "extract-test-secret-long-enough-for-account-config");
  vi.stubEnv("DATABASE_URL", "postgresql://imet:test@localhost/imet");
  vi.stubEnv("GROQ_API_KEY", "test-groq-secret");
  mocks.requireSession.mockResolvedValue({ user: { id: "account-user" } });
  mocks.consumeLimits.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/ai/extract", () => {
  it("requests a validated draft from Groq and returns it as editable and unsaved", async () => {
    const fetchMock = mockCompletion(JSON.stringify(validDraft));
    const response = await POST(request({ sourceText }));
    const result = await responseData(response);
    const options = fetchMock.mock.calls[0]?.[1];
    const providerRequest = JSON.parse(String(options?.body)) as {
      model: string;
      response_format: { type: string };
      reasoning_effort: string;
      reasoning_format: string;
      messages: Array<{ role: string; content: string }>;
    };

    expect(response.status).toBe(200);
    expect(result).toEqual({ draft: validDraft, editable: true, saved: false });
    expect(JSON.stringify(result)).not.toContain(sourceText);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect(new Headers(options?.headers).get("authorization")).toBe("Bearer test-groq-secret");
    expect(providerRequest).toMatchObject({ model: "openai/gpt-oss-120b", response_format: { type: "json_object" }, reasoning_effort: "low", reasoning_format: "hidden" });
    expect(providerRequest.messages[0]?.role).toBe("system");
    expect(providerRequest.messages[1]).toEqual({ role: "user", content: JSON.stringify({ note: sourceText }) });
    expect(options?.signal).toBeInstanceOf(AbortSignal);
    expect(mocks.consumeLimits).toHaveBeenCalledWith([
      { key: "ai:extract:global", max: 500 },
      { key: "ai:extract:account:private-account-user", max: 20 },
    ]);
  });

  it("fails closed when the server has no Groq API key", async () => {
    vi.stubEnv("GROQ_API_KEY", "");
    const fetchMock = vi.spyOn(globalThis, "fetch");
    const response = await POST(request({ sourceText }));

    expect(response.status).toBe(503);
    expect(mocks.consumeLimits).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("requires an authenticated session before charging a usage limit or contacting Groq", async () => {
    mocks.requireSession.mockRejectedValue(new HttpError(401, "Log in to open your private collection."));
    const fetchMock = vi.spyOn(globalThis, "fetch");
    const response = await POST(request({ sourceText }));

    expect(response.status).toBe(401);
    expect(mocks.consumeLimits).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects malformed model JSON without exposing its content", async () => {
    const fetchMock = mockCompletion("{not valid JSON");
    const response = await POST(request({ sourceText }));
    const result = await responseData(response);

    expect(response.status).toBe(502);
    expect(result).toEqual({ error: "Text extraction did not return a usable draft. Your note is still here." });
    expect(JSON.stringify(result)).not.toContain("not valid JSON");
    expect(mocks.consumeLimits).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("rejects output with unknown draft fields", async () => {
    const fetchMock = mockCompletion(JSON.stringify({ ...validDraft, accountId: "unexpected" }));
    const response = await POST(request({ sourceText }));
    const result = await responseData(response);

    expect(response.status).toBe(502);
    expect(result).toEqual({ error: "Text extraction did not return a usable draft. Your note is still here." });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("rejects oversized model output", async () => {
    const fetchMock = mockCompletion(JSON.stringify({ ...validDraft, memory: "x".repeat(9000) }));
    const response = await POST(request({ sourceText }));

    expect(response.status).toBe(502);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("returns a generic error when Groq rejects the request", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(
      JSON.stringify({ error: { message: "provider-internal-detail test-groq-secret" } }),
      { status: 429, headers: { "content-type": "application/json" } },
    ));
    const response = await POST(request({ sourceText }));
    const result = await responseData(response);

    expect(response.status).toBe(502);
    expect(JSON.stringify(result)).not.toContain("provider-internal-detail");
    expect(JSON.stringify(result)).not.toContain("test-groq-secret");
    expect(result).toEqual({ error: "Text extraction is temporarily unavailable. Your note is still here." });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("rejects unexpected request fields before contacting the provider", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    const response = await POST(request({ sourceText, saved: true }));

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("uses the signed demo session path and demo caps for anonymous demo extraction", async () => {
    mocks.requireSession.mockRejectedValue(new HttpError(401, "Log in to open your private collection."));
    const sessionResponse = await createDemoSession(new Request("http://imet.test/api/demo/session", {
      method: "POST", headers: { origin: "http://imet.test", "content-type": "application/json", "x-forwarded-for": "198.51.100.8" }, body: "{}",
    }));
    const cookie = sessionResponse.headers.getSetCookie().map((value) => value.split(";", 1)[0]).join("; ");
    const fetchMock = mockCompletion(JSON.stringify(validDraft));
    const response = await POST(new Request("http://imet.test/api/ai/extract", {
      method: "POST",
      headers: { origin: "http://imet.test", "content-type": "application/json", cookie },
      body: JSON.stringify({ sourceText }),
    }));

    expect(sessionResponse.status).toBe(200);
    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(mocks.consumeLimits).toHaveBeenCalledWith([
      { key: "ai:demo:global", max: 60 },
      { key: expect.stringMatching(/^ai:demo:session:private-/), max: 3 },
    ]);
  });
});
