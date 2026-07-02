export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5001/api";

let refreshPromise = null;

async function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = fetch(`${API_BASE_URL}/auth/refresh`, {
      method: "POST",
      credentials: "include"
    }).finally(() => {
      refreshPromise = null;
    });
  }

  const refreshResponse = await refreshPromise;
  if (!refreshResponse.ok) throw new Error("Session expired");
}

export async function api(path, options = {}) {
  const isFormData = options.body instanceof FormData;
  const hasBody = options.body !== undefined && options.body !== null;
  const headers = { ...(options.headers || {}) };
  if (hasBody && !isFormData && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    credentials: "include",
    headers,
    ...options
  });

  if (response.status === 401 && path !== "/auth/refresh" && path !== "/auth/login") {
    await refreshSession();

    const retryResponse = await fetch(`${API_BASE_URL}${path}`, {
      credentials: "include",
      headers,
      ...options
    });
    const retryPayload = await retryResponse.json().catch(() => ({}));
    if (!retryResponse.ok) throw new Error(retryPayload.message || "Request failed");
    return retryPayload.data;
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || "Request failed");
  return payload.data;
}

export async function uploadFile(file, purpose, access = "private") {
  const body = new FormData();
  body.append("file", file);
  body.append("purpose", purpose);
  body.append("access", access);
  return api("/uploads", { method: "POST", body });
}
