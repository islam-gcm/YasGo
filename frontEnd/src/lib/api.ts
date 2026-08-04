import type { ApiEnvelope } from "../types";

// Production HTTP calls stay on the app origin and are privately proxied to
// Render by vercel.json. This keeps the HttpOnly refresh cookie first-party in
// Safari and installed iOS web apps.
const API_URL = import.meta.env.PROD
  ? "/api/v1"
  : import.meta.env.VITE_API_URL || "/api/v1";
let accessToken: string | null = null;
let refreshPromise: Promise<string> | null = null;

export class ApiError extends Error {
  status: number;
  code: string;
  details?: Array<{ field: string; message: string }>;
  constructor(
    message: string,
    status = 0,
    code = "NETWORK_ERROR",
    details?: Array<{ field: string; message: string }>,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export type FieldErrors = Record<string, string>;

export const apiFieldErrors = (
  cause: unknown,
  aliases: Record<string, string> = {},
): FieldErrors => {
  if (!(cause instanceof ApiError) || !Array.isArray(cause.details)) return {};
  return cause.details.reduce<FieldErrors>((errors, detail) => {
    const field = aliases[detail.field] || detail.field;
    if (field && !errors[field]) errors[field] = detail.message;
    return errors;
  }, {});
};

export const clearFieldError = (
  errors: FieldErrors,
  field: string,
): FieldErrors => {
  if (!errors[field]) return errors;
  const next = { ...errors };
  delete next[field];
  return next;
};

export const apiErrorMessage = (cause: unknown, fallback: string) => {
  if (!(cause instanceof ApiError)) return fallback;
  const details = cause.details as unknown;
  if (Array.isArray(details) && typeof details[0]?.message === "string")
    return details[0].message;
  if (
    details &&
    typeof details === "object" &&
    "minimum" in details &&
    "maximum" in details
  ) {
    const range = details as { minimum: unknown; maximum: unknown };
    return `${cause.message} Choose between ${range.minimum} and ${range.maximum} DZD.`;
  }
  return cause.message;
};

export const tokenStore = {
  get: () => accessToken,
  set: (token: string | null) => {
    accessToken = token;
  },
};

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit,
  timeoutMs = 20000,
) {
  const controller = new AbortController();
  let timedOut = false;
  const abort = () => controller.abort();
  if (init.signal?.aborted) controller.abort();
  else init.signal?.addEventListener("abort", abort, { once: true });
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (error) {
    if (timedOut)
      throw new ApiError(
        "YasGo is taking too long to respond. Please try again.",
        408,
        "REQUEST_TIMEOUT",
      );
    throw error;
  } finally {
    window.clearTimeout(timer);
    init.signal?.removeEventListener("abort", abort);
  }
}

async function parseResponse<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(
      body?.error?.message || "Something went wrong. Please try again.",
      response.status,
      body?.error?.code || "REQUEST_FAILED",
      body?.error?.details,
    );
  }
  return body as T;
}

async function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = fetchWithTimeout(`${API_URL}/auth/refresh`, {
      method: "POST",
      credentials: "include",
    })
      .then((response) =>
        parseResponse<ApiEnvelope<{ accessToken: string }>>(response),
      )
      .then((body) => {
        accessToken = body.data.accessToken;
        return accessToken;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

type RequestOptions = RequestInit & {
  auth?: boolean;
  retry?: number;
  timeoutMs?: number;
};

export async function request<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const {
    auth = true,
    retry = options.method && options.method !== "GET" ? 0 : 2,
    timeoutMs = 20000,
    ...init
  } = options;
  const headers = new Headers(init.headers);
  if (
    !(init.body instanceof FormData) &&
    init.body &&
    !headers.has("Content-Type")
  )
    headers.set("Content-Type", "application/json");
  if (auth && accessToken)
    headers.set("Authorization", `Bearer ${accessToken}`);

  try {
    const response = await fetchWithTimeout(
      `${API_URL}${path}`,
      {
        ...init,
        headers,
        credentials: "include",
      },
      timeoutMs,
    );
    if (response.status === 401 && auth && path !== "/auth/refresh") {
      try {
        await refreshAccessToken();
        return request<T>(path, { ...options, retry: 0 });
      } catch {
        accessToken = null;
        window.dispatchEvent(new Event("yasgo:session-expired"));
        throw new ApiError(
          "Your session has expired. Please sign in again.",
          401,
          "SESSION_EXPIRED",
        );
      }
    }
    return await parseResponse<T>(response);
  } catch (error) {
    if (error instanceof ApiError && error.status < 500) throw error;
    if (retry > 0 && !init.signal?.aborted) {
      await delay((3 - retry) * 450 + Math.random() * 120);
      return request<T>(path, { ...options, retry: retry - 1 });
    }
    if (error instanceof DOMException && error.name === "AbortError")
      throw error;
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      "We couldn't reach YasGo. Check your connection and try again.",
    );
  }
}

export const api = {
  get: <T>(path: string, signal?: AbortSignal) =>
    request<ApiEnvelope<T>>(path, { method: "GET", signal }),
  post: <T>(path: string, body?: unknown, auth = true) =>
    request<ApiEnvelope<T>>(path, {
      method: "POST",
      body: body === undefined ? undefined : JSON.stringify(body),
      auth,
    }),
  patch: <T>(path: string, body: unknown) =>
    request<ApiEnvelope<T>>(path, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  delete: <T>(path: string, body?: unknown) =>
    request<ApiEnvelope<T>>(path, {
      method: "DELETE",
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  upload: (file: File, purpose: string) => {
    const form = new FormData();
    form.append("file", file);
    form.append("purpose", purpose);
    return request<ApiEnvelope<{ file: { id: string; url: string } }>>(
      "/uploads",
      { method: "POST", body: form, timeoutMs: 60000 },
    );
  },
  logout: () => request<void>("/auth/logout", { method: "POST", retry: 0 }),
};

export const endpoint = (path: string) => `${API_URL}${path}`;
