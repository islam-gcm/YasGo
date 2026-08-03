const API_URL = (import.meta.env.VITE_API_URL || "/api/v1").replace(/\/$/, "");
let accessToken = null;
let refreshPromise = null;

export class ApiError extends Error {
  constructor(status, payload) {
    super(payload?.error?.message || `Request failed (${status})`);
    this.name = "ApiError";
    this.status = status;
    this.code = payload?.error?.code || "REQUEST_FAILED";
    this.details = payload?.error?.details;
  }
}

export const setAccessToken = (value) => { accessToken = value || null; };
export const getAccessToken = () => accessToken;
export const getApiUrl = () => API_URL;
export function resolveApiAssetUrl(value) {
  if (!value || /^(?:https?:)?\/\//i.test(value) || value.startsWith("data:") || value.startsWith("blob:")) return value || "";
  if (!/^https?:\/\//i.test(API_URL)) return value;
  return new URL(value, new URL(API_URL).origin).toString();
}

async function parse(response) {
  if (response.status === 204) return null;
  const text = await response.text();
  if (!text) return null;
  try { return JSON.parse(text); } catch { return { success: response.ok, data: text }; }
}

async function perform(path, options = {}) {
  const headers = new Headers(options.headers || {});
  const isForm = options.body instanceof FormData;
  if (options.body && !isForm && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: "include",
    headers,
    body: options.body && !isForm && typeof options.body !== "string" ? JSON.stringify(options.body) : options.body,
  });
  return { response, payload: await parse(response) };
}

export async function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = perform("/auth/refresh", { method: "POST" })
      .then(({ response, payload }) => {
        if (!response.ok) throw new ApiError(response.status, payload);
        setAccessToken(payload.data.accessToken);
        return payload;
      })
      .finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
}

export async function apiFetch(path, options = {}) {
  let result = await perform(path, options);
  if (result.response.status === 401 && !path.startsWith("/auth/") && options.retry !== false) {
    try { await refreshSession(); result = await perform(path, options); }
    catch { setAccessToken(null); }
  }
  if (!result.response.ok) throw new ApiError(result.response.status, result.payload);
  return result.payload;
}

export async function upload(file, purpose) {
  const body = new FormData();
  body.append("file", file);
  body.append("purpose", purpose);
  const result = await apiFetch("/uploads", { method: "POST", body });
  return result.data.file;
}
