export class RequestError extends Error {
  constructor(message: string, public status: number) {
    super(message);
    this.name = "RequestError";
  }
}

export async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url.startsWith("/api/auth/") ? url.replace("/api/auth/", "/api/account/") : url, { ...options, credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json", ...options.headers } });
  } catch {
    throw new RequestError("We could not connect. Your changes have not been confirmed. Check your connection and try again.", 0);
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = body && typeof body === "object" && "error" in body && typeof body.error === "string"
      ? body.error : "That request could not be completed. Please try again.";
    throw new RequestError(message, response.status);
  }
  return body as T;
}

export function downloadFile(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
