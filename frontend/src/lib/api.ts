export function getCookie(name: string): string {
  if (typeof document === "undefined") return "";
  const cookies = document.cookie ? document.cookie.split(";") : [];
  for (const raw of cookies) {
    const cookie = raw.trim();
    if (cookie.startsWith(`${name}=`)) {
      return decodeURIComponent(cookie.slice(name.length + 1));
    }
  }
  return "";
}

export async function ensureCsrfCookie(): Promise<string> {
  let token = getCookie("csrftoken");
  if (!token) {
    await fetch("/api/csrf/", { credentials: "include" });
    token = getCookie("csrftoken");
  }
  return token;
}

export interface ApiError extends Error {
  status?: number;
  loginRequired?: boolean;
  profileIncomplete?: boolean;
  redirectUrl?: string;
}

export async function apiFetch<T>(
  url: string,
  options: RequestInit & { idempotencyKey?: string } = {}
): Promise<T> {
  const method = (options.method || "GET").toUpperCase();
  const headers = new Headers(options.headers || {});

  if (method !== "GET" && method !== "HEAD") {
    const csrf = await ensureCsrfCookie();
    if (csrf) headers.set("X-CSRFToken", csrf);
    if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
      headers.set("Content-Type", "application/json");
    }
  }

  if (options.idempotencyKey) {
    headers.set("X-Idempotency-Key", options.idempotencyKey);
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: "include",
  });

  const contentType = res.headers.get("content-type") || "";
  const data = contentType.includes("application/json")
    ? await res.json()
    : null;

  if (!res.ok) {
    const err: ApiError = new Error(
      (data && (data.error || data.detail)) || `Request failed (${res.status})`
    );
    err.status = res.status;
    err.loginRequired = Boolean(data?.login_required || res.status === 401);
    err.profileIncomplete = Boolean(data?.profile_incomplete);
    err.redirectUrl = data?.redirect_url;
    throw err;
  }

  return data as T;
}

export function redirectToGoogleLogin(
  nextPath?: string,
  loginPath = "/accounts/google/login/"
) {
  const target =
    nextPath ||
    (typeof window !== "undefined" ? window.location.pathname : "/shop");
  window.location.href = `${loginPath}?next=${encodeURIComponent(target)}`;
}
