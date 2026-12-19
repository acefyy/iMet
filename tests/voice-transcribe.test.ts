import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PCM_BYTES_PER_SECOND, encodePcm, PCM_SAMPLE_RATE } from "@/lib/domain/voice";
import { HttpError } from "@/lib/server/http";
import { privateKey } from "@/lib/server/rate-limit";
import { formatRecordingTime, MAX_RECORDING_SECONDS } from "@/components/people/voice-capture";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(async (_request: Request) => ({ user: { id: "account-1" } })),
  consumeLimits: vi.fn(async (_limits: Array<{ key: string; max: number; amount?: number }>) => {}),
  providerFetch: vi.fn<typeof fetch>(),
}));

vi.mock("@/lib/server/session", () => ({ requireSession: mocks.requireSession }));
vi.mock("@/lib/server/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/server/rate-limit")>();
  return { ...actual, consumeLimits: mocks.consumeLimits, authLimit: vi.fn(async () => undefined) };
});

const { MAX_AUDIO_BYTES, MAX_PROVIDER_RESPONSE_BYTES, MAX_REQUEST_BYTES, GET, POST } = await import("@/app/api/voice/transcribe/route");
const { POST: createDemoSession } = await import("@/app/api/demo/session/route");
const providerUrl = "https://api.elevenlabs.io/v1/speech-to-text";
const requestUrl = "http://imet.test/api/voice/transcribe";
const secret = "voice-transcription-test-secret-long-enough-for-account-config";

function recordingRequest(audio = new Blob([new Uint8Array(PCM_BYTES_PER_SECOND * 18 + 2)], { type: "application/octet-stream" }), cookie?: string) {
  const form = new FormData();
  form.set("audio", audio, "recording.webm");
  return new Request(requestUrl, {
    method: "POST",
    headers: { origin: "http://imet.test", ...(cookie ? { cookie } : {}) },
    body: form,
  });
}

describe("voice transcription route", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_URL", "http://imet.test");
    vi.stubEnv("BETTER_AUTH_SECRET", secret);
    vi.stubEnv("DATABASE_URL", "postgresql://imet:test@localhost/imet");
    vi.stubEnv("ELEVENLABS_API_KEY", "server-only-test-key");
    mocks.requireSession.mockReset().mockResolvedValue({ user: { id: "account-1" } });
    mocks.consumeLimits.mockReset().mockResolvedValue(undefined);
    mocks.providerFetch.mockReset().mockResolvedValue(Response.json({ text: "Met at the bookshop." }));
    vi.stubGlobal("fetch", mocks.providerFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("reports transcription capability only to a signed-in account", async () => {
    const response = await GET(new Request(requestUrl));
    const result = await response.json() as { available: boolean };

    expect(response.status).toBe(200);
    expect(result.available).toBe(true);

    mocks.requireSession.mockRejectedValueOnce(new HttpError(401, "Log in to use voice transcription."));
    const signedOut = await GET(new Request(requestUrl));
    expect(signedOut.status).toBe(401);
  });

  it("sends the validated recording and mixed-language Scribe settings to ElevenLabs", async () => {
    const response = await POST(recordingRequest());
    const result = await response.json() as { transcript: string };
    const [url, init] = mocks.providerFetch.mock.calls[0] ?? [];
    const providerForm = init?.body as FormData;
    const audio = providerForm.get("file");
    const durationLimits = [
      { key: privateKey("voice-transcription:global"), max: 3600, amount: 19 },
      { key: privateKey("voice-transcription:account:account-1"), max: 300, amount: 19 },
    ];

    expect(response.status).toBe(200);
    expect(result.transcript).toBe("Met at the bookshop.");
    expect(url).toBe(providerUrl);
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("xi-api-key")).toBe("server-only-test-key");
    expect(new Headers(init?.headers).has("content-type")).toBe(false);
    expect(providerForm.get("model_id")).toBe("scribe_v3");
    expect(providerForm.get("language_code")).toBe("en");
    expect(providerForm.getAll("secondary_language_codes")).toEqual(["ur", "hi"]);
    expect(providerForm.get("no_verbatim")).toBe("true");
    expect(providerForm.get("numbers_format")).toBe("digits");
    expect(String(providerForm.get("transcript_edit") ?? "")).toContain("Latin script");
    expect(audio).toBeInstanceOf(File);
    if (!(audio instanceof File)) throw new Error("No provider file");
    expect(audio.name).toBe("recording.wav");
    const wav = Buffer.from(await audio.arrayBuffer());
    expect(wav.toString("ascii", 0, 4)).toBe("RIFF");
    expect(wav.readUInt32LE(24)).toBe(PCM_SAMPLE_RATE);
    expect(wav.readUInt32LE(40)).toBe(PCM_BYTES_PER_SECOND * 18 + 2);
    expect(mocks.consumeLimits).toHaveBeenCalledExactlyOnceWith(durationLimits);
    expect(mocks.consumeLimits).toHaveBeenCalledBefore(mocks.providerFetch);
  });

  it("prefers the edited transcript and falls back to raw text when editing fails", async () => {
    mocks.providerFetch.mockResolvedValueOnce(Response.json({
      text: "میں نے اسے کتاب کی دوکان پر ملا",
      edited_transcript: { kind: "transcript", text: "Main ne usay kitab ki dukan par mila" },
    }));
    const edited = await POST(recordingRequest());
    expect((await edited.json() as { transcript: string }).transcript).toBe("Main ne usay kitab ki dukan par mila");

    mocks.providerFetch.mockResolvedValueOnce(Response.json({
      text: "Met at the bookshop.",
      edited_transcript: { kind: "error", error_type: "edit_failed", message: "The transcript could not be edited." },
    }));
    const fallback = await POST(recordingRequest());
    expect((await fallback.json() as { transcript: string }).transcript).toBe("Met at the bookshop.");
  });

  it("requires a signed-in account before accepting audio", async () => {
    mocks.requireSession.mockRejectedValueOnce(new HttpError(401, "Log in to open your private collection."));

    const response = await POST(recordingRequest());

    expect(response.status).toBe(401);
    expect(mocks.consumeLimits).not.toHaveBeenCalled();
    expect(mocks.providerFetch).not.toHaveBeenCalled();
  });

  it("fails closed when the server has no ElevenLabs API key", async () => {
    vi.stubEnv("ELEVENLABS_API_KEY", "");

    const response = await POST(recordingRequest());
    const capability = await GET(new Request(requestUrl));

    expect(response.status).toBe(503);
    expect(capability.status).toBe(503);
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

  it("bounds ElevenLabs response bytes before attempting JSON parsing", async () => {
    mocks.providerFetch.mockResolvedValueOnce(new Response(new Uint8Array(MAX_PROVIDER_RESPONSE_BYTES + 1), { status: 200 }));

    const response = await POST(recordingRequest());

    expect(response.status).toBe(502);
    expect(mocks.consumeLimits).toHaveBeenCalledTimes(1);
    expect(mocks.providerFetch).toHaveBeenCalledTimes(1);
  });

  it("rejects incomplete samples and compressed uploads before spending credits", async () => {
    for (const audio of [new Blob(["x"], { type: "application/octet-stream" }), new Blob(["test"], { type: "audio/webm" })]) {
      expect((await POST(recordingRequest(audio))).status).toBe(415);
    }
    expect(mocks.consumeLimits).not.toHaveBeenCalled();
    expect(mocks.providerFetch).not.toHaveBeenCalled();
  });

  it("downmixes to mono and bounds the recording to one minute", () => {
    const length = PCM_SAMPLE_RATE * 61;
    const bytes = encodePcm({ length, sampleRate: PCM_SAMPLE_RATE, numberOfChannels: 2,
      getChannelData: (i) => new Float32Array(length).fill(i === 0 ? -1 : 0) });
    expect(bytes.byteLength).toBe(MAX_AUDIO_BYTES);
    expect(new DataView(bytes).getInt16(0, true)).toBe(-16384);
  });

  it("formats the elapsed recording time within the one-minute limit", () => {
    expect(formatRecordingTime(0)).toBe("00:00");
    expect(formatRecordingTime(9.9)).toBe("00:09");
    expect(formatRecordingTime(MAX_RECORDING_SECONDS)).toBe("01:00");
    expect(formatRecordingTime(Number.NaN)).toBe("00:00");
    expect(formatRecordingTime(500)).toBe("01:00");
  });

  it("allows a capped anonymous demo transcription using a signed demo session", async () => {
    mocks.requireSession.mockRejectedValue(new HttpError(401, "Log in to open your private collection."));
    const sessionResponse = await createDemoSession(new Request("http://imet.test/api/demo/session", {
      method: "POST", headers: { origin: "http://imet.test", "content-type": "application/json", "x-forwarded-for": "198.51.100.9" }, body: "{}",
    }));
    const cookie = sessionResponse.headers.getSetCookie().map((value) => value.split(";", 1)[0]).join("; ");
    const capability = await GET(new Request(requestUrl, { headers: { cookie } }));
    const response = await POST(recordingRequest(undefined, cookie));

    expect(sessionResponse.status).toBe(200);
    expect(capability.status).toBe(200);
    expect(response.status).toBe(200);
    expect(mocks.consumeLimits).toHaveBeenCalledWith([
      { key: privateKey("voice-transcription:demo:global"), max: 900, amount: 19 },
      { key: expect.stringMatching(/^[0-9a-f]{64}$/), max: 180, amount: 19 },
    ]);
    expect(mocks.providerFetch).toHaveBeenCalledOnce();
  });
});
