// Typed client for the TownHall GPT API. Exposed to the legacy app.js as window.THApi.
import type { ApiError, Case, CaseState, ChatRequest, ChatResponse, UploadResponse } from "@shared/types";
import { emptyCaseState } from "@shared/types";

export class ApiCallError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

async function call<T>(method: string, path: string, body?: unknown, timeoutMs = 30_000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(path, {
      method,
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const e = (data as ApiError | null)?.error;
      throw new ApiCallError(res.status, e?.code ?? "http_error", e?.message ?? `Request failed (${res.status})`);
    }
    if (data === null) throw new ApiCallError(res.status, "bad_response", "Unexpected response from the server");
    return data as T;
  } catch (err) {
    if (err instanceof ApiCallError) throw err;
    throw new ApiCallError(0, "network", (err as Error).name === "AbortError" ? "The request timed out" : "Network error");
  } finally {
    clearTimeout(timer);
  }
}

export const THApi = {
  chat: (req: ChatRequest) => call<ChatResponse>("POST", "/api/chat", req),
  createCase: (caseState: CaseState, contact?: { name?: string; phone?: string; email?: string }) =>
    call<Case>("POST", "/api/cases", { caseState, contact }),
  getCase: (ref: string) => call<Case>("GET", "/api/cases/" + encodeURIComponent(ref.trim().toUpperCase()), undefined, 15_000),
  /** Presigned PUT straight to the private photo bucket. Returns the S3 key to keep in caseState.photos. */
  uploadPhoto: async (file: File): Promise<string> => {
    const { key, putUrl } = await call<UploadResponse>("POST", "/api/uploads", { contentType: file.type, size: file.size });
    const res = await fetch(putUrl, { method: "PUT", headers: { "content-type": file.type }, body: file }).catch(() => null);
    if (!res || !res.ok) throw new ApiCallError(res?.status ?? 0, "upload_failed", "Photo upload failed");
    return key;
  },
  health: () => call<{ ok: boolean; model: string; version: string }>("GET", "/api/health"),
  emptyCaseState,
};

declare global {
  interface Window {
    THApi: typeof THApi;
  }
}
