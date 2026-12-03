import { delMany, get, keys, set } from "idb-keyval";

export const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "";

export interface User {
  id: number;
  username: string;
  full_name: string;
  role: "admin" | "staff";
}

export const getToken = () => localStorage.getItem("token") ?? "";

export function getUser(): User | null {
  try {
    return JSON.parse(localStorage.getItem("user") ?? "null");
  } catch {
    return null;
  }
}

export function setSession(token: string, user?: User) {
  localStorage.setItem("token", token);
  if (user) localStorage.setItem("user", JSON.stringify(user));
}

/**
 * Forget the sign-in and remove cached staff data (registry, reports) from this device.
 * The offline action queue is left alone so unsynced work is not lost; it syncs after the next sign-in.
 */
export async function clearSession() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  try {
    const stale = (await keys()).filter(
      (k) => typeof k === "string" && k.startsWith("cache:"),
    );
    await delMany(stale);
  } catch {
    /* ignore */
  }
}

export async function signOut() {
  try {
    await request("POST", "/api/auth/logout");
  } catch {
    /* offline or already expired: still sign out locally */
  }
  await clearSession();
}

/** Thrown when the server can't be reached at all (offline, API down, proxy 502/503/504). */
export class NetworkError extends Error {
  constructor() {
    super("No connection to the server");
  }
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public body: any,
  ) {
    super(message);
  }
}

export async function request<T = any>(
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new NetworkError();
  }
  if ([502, 503, 504].includes(res.status)) throw new NetworkError();
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);

  if (res.status === 401 && path !== "/api/auth/login" && token) {
    // Session expired or the account was disabled: back to the login screen.
    await clearSession();
    if (!location.pathname.startsWith("/staff/login"))
      location.assign("/staff/login");
  }
  if (!res.ok)
    throw new ApiError(res.status, data?.error ?? res.statusText, data);
  return data as T;
}

/** GET that falls back to the last good response when offline. */
export async function cachedGet<T>(
  path: string,
): Promise<{ data: T; stale: boolean }> {
  try {
    const data = await request<T>("GET", path);
    await set("cache:" + path, data);
    return { data, stale: false };
  } catch (e) {
    if (e instanceof NetworkError) {
      const cached = await get("cache:" + path);
      if (cached !== undefined) return { data: cached as T, stale: true };
    }
    throw e;
  }
}

export async function downloadCsv(kind: string) {
  const res = await fetch(`${BASE}/api/reports/export/${kind}`, {
    headers: { Authorization: `Bearer ${getToken()}` },
  });
  if (res.status === 403)
    throw new Error("Only administrators can export data.");
  if (!res.ok) throw new Error("Export failed (are you online?)");
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = `${kind}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
