export const API_BASE_URL: string = (import.meta as any).env.VITE_API_BASE_URL || "http://localhost:5001/api";

let refreshPromise: Promise<Response> | null = null;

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

export interface ApiOptions extends RequestInit {
  body?: any;
}

export async function api<T = any>(path: string, options: ApiOptions = {}): Promise<T> {
  const isFormData = options.body instanceof FormData;
  const hasBody = options.body !== undefined && options.body !== null;
  const headers: Record<string, string> = { ...(options.headers as Record<string, string> || {}) };
  // Only set Content-Type for JSON body requests. For FormData, the browser
  // must set the correct multipart boundary automatically.
  if (hasBody && !isFormData && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    credentials: "include",
    headers,
    ...options
  });

  const skipRefreshPaths = new Set(["/auth/refresh", "/auth/login", "/auth/phone-otp/request", "/auth/phone-otp/verify"]);
  if (response.status === 401 && !skipRefreshPaths.has(path)) {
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


export async function uploadFile(file: File, purpose: string, access = "private"): Promise<any> {
  const body = new FormData();
  body.append("file", file);
  body.append("purpose", purpose);
  body.append("access", access);

  const response = await fetch(`${API_BASE_URL}/uploads`, {
    method: "POST",
    credentials: "include",
    body
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || "Upload failed");
  return payload.data;
}

export function cloudinaryThumb(url: string, width = 480): string {
  if (!url) return "";
  if (!url.includes("res.cloudinary.com")) return url;
  return url.replace("/upload/", `/upload/f_auto,q_auto,w_${width}/`);
}
