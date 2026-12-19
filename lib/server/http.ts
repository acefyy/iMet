import "server-only";
import { ZodError } from "zod";
import { ConfigurationError } from "./config";

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); this.name = "HttpError"; }
}
export function json(body: unknown, status = 200, headers?: HeadersInit) {
  const result = new Headers(headers);
  result.set("Cache-Control", "private, no-store");
  result.set("Content-Type", "application/json; charset=utf-8");
  result.set("X-Content-Type-Options", "nosniff");
  return new Response(JSON.stringify(body), { status, headers: result });
}
export function failure(error: unknown): Response {
  if (error instanceof HttpError) return json({ error: error.message }, error.status);
  if (error instanceof ConfigurationError) return json({ error: error.message }, 503);
  if (error instanceof ZodError) return json({ error: error.issues[0]?.message ?? "Check the entered details." }, 400);
  console.error("Unhandled server request error", error);
  return json({ error: "We could not complete that request. Your changes have not been confirmed. Please try again." }, 500);
}
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const expected = process.env.BETTER_AUTH_URL ? new URL(process.env.BETTER_AUTH_URL).origin : new URL(request.url).origin;
  if (!origin || origin !== expected || request.headers.get("sec-fetch-site") === "cross-site") throw new HttpError(403, "This request could not be verified. Reload the page and try again.");
}
export async function boundedBodyRequest(request: Request, maxBytes: number): Promise<Request> {
  if (Number(request.headers.get("content-length")) > maxBytes) throw new HttpError(413, "That request is too large.");
  if (!request.body) return request;
  const reader = request.body.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new HttpError(413, "That request is too large.");
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return new Request(request.url, { method: request.method, headers: request.headers, body: bytes, signal: request.signal });
}

export async function readJson(request: Request, maxBytes = 20000): Promise<unknown> {
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") throw new HttpError(415, "Send this request as JSON.");
  if (Number(request.headers.get("content-length")) > maxBytes) throw new HttpError(413, "That request is too large.");
  if (!request.body) throw new HttpError(400, "No details were received.");
  const reader = request.body.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) { await reader.cancel(); throw new HttpError(413, "That request is too large."); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  try { return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); } catch { throw new HttpError(400, "The request could not be read. Please try again."); }
}
