import { useAuthStore } from "@/store/auth";

const base = () =>
  typeof window !== "undefined"
    ? process.env.NEXT_PUBLIC_API_URL ?? ""
    : process.env.NEXT_PUBLIC_API_URL ?? "";

async function refreshAccess(): Promise<string | null> {
  const refreshToken = useAuthStore.getState().refreshToken;
  if (!refreshToken) return null;
  const res = await fetch(`${base()}/api/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ refreshToken }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    accessToken: string;
    refreshToken?: string;
  };
  useAuthStore.getState().setTokens(
    data.accessToken,
    data.refreshToken ?? refreshToken
  );
  return data.accessToken;
}

export async function api<T>(
  path: string,
  init: RequestInit = {},
  retry = true
): Promise<T> {
  const token = useAuthStore.getState().accessToken;
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (
    init.body &&
    !(init.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${base()}${path}`, {
    ...init,
    headers,
    credentials: "include",
  });

  if (res.status === 401 && retry && path !== "/api/auth/refresh") {
    const next = await refreshAccess();
    if (next) return api<T>(path, init, false);
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const msg =
      typeof err === "object" && err && "error" in err
        ? String((err as { error: unknown }).error)
        : res.statusText;
    throw new Error(msg || `HTTP ${res.status}`);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}
