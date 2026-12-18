import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/server/http";
import { privateKey } from "@/lib/server/rate-limit";
import { formatRecordingTime, MAX_RECORDING_SECONDS } from "@/components/people/voice-capture";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(async (_request: Request) => ({ user: { id: "account-1" } })),
  consumeLimits: vi.fn(async (_limits: Array<{ key: string; max: number; amount: number }>) => {}),
  providerFetch: vi.fn<typeof fetch>(),
}));

vi.mock("@/lib/server/session", () => ({ requireSession: mocks.requireSession }));
vi.mock("@/lib/server/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/server/rate-limit")>();
  return { ...actual, consumeLimits: mocks.consumeLimits };
});

const { MAX_AUDIO_BYTES, MAX_REQUEST_BYTES, POST } = await import("@/app/api/voice/transcribe/route");
const providerUrl = "https://api.elevenlabs.io/v1/speech-to-text";
const requestUrl = "http://imet.test/api/voice/transcribe";
const secret = "voice-transcription-test-secret-long-enough-for-account-config";

function recordingRequest(audio = new Blob(["mock audio"], { type: "audio/webm" })) {
  const form = new FormData();
  form.set("audio", audio, "recording.webm");
  return new Request(requestUrl, {
    method: "POST",
    headers: { origin: "http://imet.test" },
    body: form,
  });
}

describe("voice transcription route", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_URL", "http://imet.test");
    vi.stubEnv("BETTER_AUTH_SECRET", secret);
    vi.stubEnv("DATABASE_URL", "postgresql://imet:test@localhost/imet");
    vi.stubEnv("ELEVENLABS_API_KEY", "server-only-test-key");
    vi.stubEnv("ELEVENLABS_MODEL", "scribe_v2");
    vi.stubEnv("GLOBAL_TRANSCRIPTION_DAILY_SECONDS", "600");
    vi.stubEnv("ACCOUNT_TRANSCRIPTION_DAILY_SECONDS", "300");
    mocks.requireSession.mockReset().mockResolvedValue({ user: { id: "account-1" } });
    mocks.consumeLimits.mockReset().mockResolvedValue(undefined);
    mocks.providerFetch.mockReset().mockResolvedValue(Response.json({ text: "Met at the bookshop." }));
    vi.stubGlobal("fetch", mocks.providerFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("sends the validated recording and configured model to ElevenLabs", async () => {
    const response = await POST(recordingRequest());
    const result = await response.json() as { transcript: string };
    const [url, init] = mocks.providerFetch.mock.calls[0] ?? [];
    const providerForm = init?.body as FormData;
    const audio = providerForm.get("file");
    const expectedLimits = [
      { key: privateKey("voice-transcription:global"), max: 600, amount: MAX_RECORDING_SECONDS },
      { key: privateKey("voice-transcription:account:account-1"), max: 300, amount: MAX_RECORDING_SECONDS },
    ];

    expect(response.status).toBe(200);
    expect(result.transcript).toBe("Met at the bookshop.");
    expect(url).toBe(providerUrl);
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("xi-api-key")).toBe("server-only-test-key");
    expect(new Headers(init?.headers).has("content-type")).toBe(false);
    expect(providerForm.get("model_id")).toBe("scribe_v2");
    expect(audio).toBeInstanceOf(File);
    expect((audio as File).name).toBe("recording.webm");
    expect(mocks.consumeLimits).toHaveBeenCalledWith(expectedLimits);
  });

  it("requires a signed-in account before accepting audio", async () => {
    mocks.requireSession.mockRejectedValueOnce(new HttpError(401, "Log in to open your private collection."));

    const response = await POST(recordingRequest());

    expect(response.status).toBe(401);
    expect(mocks.consumeLimits).not.toHaveBeenCalled();
    expect(mocks.providerFetch).not.toHaveBeenCalled();
  });

  it("fails closed when the durable global usage cap is missing", async () => {
    vi.stubEnv("GLOBAL_TRANSCRIPTION_DAILY_SECONDS", "");

    const response = await POST(recordingRequest());

    expect(response.status).toBe(503);
    expect(mocks.consumeLimits).not.toHaveBeenCalled();
    expect(mocks.providerFetch).not.toHaveBeenCalled();
  });

  it("rejects request bodies beyond the byte cap before parsing or charging them", async () => {
    const oversized = new Uint8Array(MAX_REQUEST_BYTES + 1);
    const request = new Request(requestUrl, {
      method: "POST",
      headers: { origin: "http://imet.test", "content-type": "multipart/form-data; boundary=unused" },
      body: oversized,
    });

    const response = await POST(request);

    expect(response.status).toBe(413);
    expect(mocks.consumeLimits).not.toHaveBeenCalled();
    expect(mocks.providerFetch).not.toHaveBeenCalled();
  });

  it("enforces the per-file cap before reserving usage", async () => {
    const audio = new Blob([new Uint8Array(MAX_AUDIO_BYTES + 1)], { type: "audio/webm" });

    const response = await POST(recordingRequest(audio));

    expect(response.status).toBe(413);
    expect(mocks.consumeLimits).not.toHaveBeenCalled();
    expect(mocks.providerFetch).not.toHaveBeenCalled();
  });

  it("does not call ElevenLabs when a durable usage reservation is denied", async () => {
    mocks.consumeLimits.mockRejectedValueOnce(new HttpError(429, "This service has reached its limit. Please try again later."));

    const response = await POST(recordingRequest());

    expect(response.status).toBe(429);
    expect(mocks.providerFetch).not.toHaveBeenCalled();
  });

  it("returns a clear provider failure without exposing provider response details", async () => {
    mocks.providerFetch.mockResolvedValueOnce(new Response(JSON.stringify({ error: "private provider details" }), { status: 500 }));

    const response = await POST(recordingRequest());
    const result = await response.json() as { error: string };

    expect(response.status).toBe(502);
    expect(result.error).toContain("transcription service");
    expect(result.error).not.toContain("private provider details");
  });

  it("formats the elapsed recording time within the one-minute limit", () => {
    expect(formatRecordingTime(0)).toBe("00:00");
    expect(formatRecordingTime(9.9)).toBe("00:09");
    expect(formatRecordingTime(MAX_RECORDING_SECONDS)).toBe("01:00");
    expect(formatRecordingTime(Number.NaN)).toBe("00:00");
    expect(formatRecordingTime(500)).toBe("01:00");
  });
});
