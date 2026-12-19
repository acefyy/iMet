import { failure, HttpError, json, sameOrigin } from "@/lib/server/http";
import { positiveLimit } from "@/lib/server/config";
import { requireSession } from "@/lib/server/session";
import { consumeLimits, privateKey } from "@/lib/server/rate-limit";
import { MAX_PCM_BYTES, PCM_BYTES_PER_SECOND, RECORDING_SECONDS, pcmWavHeader } from "@/lib/domain/voice";

export const runtime = "nodejs";

export const MAX_REQUEST_BYTES = MAX_PCM_BYTES + 16 * 1024;
export const MAX_AUDIO_BYTES = MAX_PCM_BYTES;
export const MAX_TRANSCRIPT_CHARACTERS = 4000;
export const MAX_PROVIDER_RESPONSE_BYTES = 64 * 1024;
const MAX_TRANSCRIPTION_SECONDS = RECORDING_SECONDS;
const ELEVENLABS_TRANSCRIPTION_URL = "https://api.elevenlabs.io/v1/speech-to-text";

async function readRequestBody(request: Request): Promise<Uint8Array> {
  const contentLength = request.headers.get("content-length");
  if (contentLength && (!/^\d+$/.test(contentLength) || Number(contentLength) > MAX_REQUEST_BYTES)) {
    throw new HttpError(413, "That recording is too large. Make a shorter recording and try again.");
  }
  if (!request.body) throw new HttpError(400, "No recording was received. Record a note and try again.");

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_REQUEST_BYTES) {
        await reader.cancel();
        throw new HttpError(413, "That recording is too large. Make a shorter recording and try again.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

function providerError(status: number): HttpError {
  if (status === 400 || status === 413 || status === 422) {
    return new HttpError(422, "The transcription service could not read this recording. Record it again or type your note instead.");
  }
  if (status === 401 || status === 403) {
    return new HttpError(503, "Voice transcription could not authenticate with its provider. Try again later, or type your note instead.");
  }
  if (status === 429) {
    return new HttpError(429, "Voice transcription has reached its provider limit. Try again later, or type your note instead.");
  }
  return new HttpError(502, "The transcription service could not complete this recording. Try again, or type your note instead.");
}

async function readProviderResponse(response: Response): Promise<unknown> {
  const contentLength = response.headers.get("content-length");
  if (contentLength && (!/^\d+$/.test(contentLength) || Number(contentLength) > MAX_PROVIDER_RESPONSE_BYTES)) {
    throw new HttpError(502, "The transcription service returned an unreadable response. Try again, or type your note instead.");
  }
  if (!response.body) throw new HttpError(502, "The transcription service returned an unreadable response. Try again, or type your note instead.");

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_PROVIDER_RESPONSE_BYTES) {
        await reader.cancel();
        throw new HttpError(502, "The transcription service returned an unreadable response. Try again, or type your note instead.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    throw new HttpError(502, "The transcription service returned an unreadable response. Try again, or type your note instead.");
  }
}

function transcriptionConfigured() {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const modelId = process.env.ELEVENLABS_MODEL;
  const globalLimit = positiveLimit("GLOBAL_TRANSCRIPTION_DAILY_SECONDS");
  const accountLimit = positiveLimit("ACCOUNT_TRANSCRIPTION_DAILY_SECONDS", 300);
  return Boolean(apiKey && modelId && globalLimit && accountLimit);
}

export async function GET(request: Request) {
  try {
    await requireSession(request);
    if (!transcriptionConfigured()) throw new HttpError(503, "Voice transcription is not configured. Type your note instead.");
    return json({ available: true });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const current = await requireSession(request);

    const apiKey = process.env.ELEVENLABS_API_KEY;
    const modelId = process.env.ELEVENLABS_MODEL;
    const globalLimit = positiveLimit("GLOBAL_TRANSCRIPTION_DAILY_SECONDS");
    const accountLimit = positiveLimit("ACCOUNT_TRANSCRIPTION_DAILY_SECONDS", 300);
    if (!apiKey || !modelId || !globalLimit || !accountLimit) {
      throw new HttpError(503, "Voice transcription is not configured. Type your note instead.");
    }

    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().startsWith("multipart/form-data;")) {
      throw new HttpError(415, "Send a recording to transcribe. You can type your note instead.");
    }

    const bytes = await readRequestBody(request);
    let form: FormData;
    try {
      const bodyBuffer = new ArrayBuffer(bytes.byteLength);
      new Uint8Array(bodyBuffer).set(bytes);
      const multipartRequest = new Request("http://imet.local", {
        method: "POST",
        headers: { "content-type": contentType },
        body: bodyBuffer,
      });
      form = await multipartRequest.formData();
    } catch {
      throw new HttpError(400, "The recording could not be read. Try recording it again.");
    }

    const audio = form.get("audio");
    if (!(audio instanceof File) || audio.size === 0) {
      throw new HttpError(400, "No recording was received. Record a note and try again.");
    }
    if (audio.size > MAX_AUDIO_BYTES) {
      throw new HttpError(413, "That recording is too large. Make a shorter recording and try again.");
    }
    if (audio.type !== "application/octet-stream" || audio.size % 2 !== 0) {
      throw new HttpError(415, "This recording could not be read. Record again, or type your note instead.");
    }
    const duration = audio.size / PCM_BYTES_PER_SECOND;
    if (duration <= 0 || duration > MAX_TRANSCRIPTION_SECONDS) {
      throw new HttpError(413, "That recording is longer than 60 seconds. Record a shorter note or type it instead.");
    }

    const amount = Math.ceil(duration);
    await consumeLimits([
      { key: privateKey("voice-transcription:global"), max: globalLimit, amount },
      { key: privateKey(`voice-transcription:account:${current.user.id}`), max: accountLimit, amount },
    ]);

    const providerFile = new File([pcmWavHeader(audio.size), audio], "recording.wav", { type: "audio/wav" });
    const providerForm = new FormData();
    providerForm.set("file", providerFile);
    providerForm.set("model_id", modelId);

    let providerResponse: Response;
    try {
      providerResponse = await fetch(ELEVENLABS_TRANSCRIPTION_URL, {
        method: "POST",
        headers: { "xi-api-key": apiKey },
        body: providerForm,
        signal: AbortSignal.timeout(45_000),
      });
    } catch {
      throw new HttpError(502, "The transcription service could not be reached. Your recording is still on this device. Try again or type your note instead.");
    }
    if (!providerResponse.ok) throw providerError(providerResponse.status);

    let result: unknown;
    try {
      result = await readProviderResponse(providerResponse);
    } catch (error) {
      if (error instanceof HttpError) throw error;
      throw new HttpError(502, "The transcription service returned an unreadable response. Try again, or type your note instead.");
    }
    const transcript = result && typeof result === "object" && "text" in result ? result.text : undefined;
    if (typeof transcript !== "string" || !transcript.trim()) {
      throw new HttpError(422, "The recording did not contain a transcript. Try again, or type your note instead.");
    }
    if (transcript.length > MAX_TRANSCRIPT_CHARACTERS) {
      throw new HttpError(422, "That transcript is longer than the 4,000-character note limit. Record a shorter note or type a summary instead.");
    }

    return json({ transcript });
  } catch (error) {
    return failure(error);
  }
}
