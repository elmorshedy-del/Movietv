import type { SiteSession } from "@shared/session";

const LOCKED_EVENT = "site:locked";

export class SessionError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch("/api/session", { credentials: "same-origin", cache: "no-store", ...init });
  } catch {
    throw new SessionError(0, "Can't reach the site. Check your connection.");
  }
  const body = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || body === null) {
    throw new SessionError(response.status, body?.error ?? "Something went wrong. Try again in a moment.");
  }
  return body;
}

export const readSession = () => call<SiteSession>();

export const signIn = (password: string) =>
  call<{ ok: true }>({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  });

/** Forgets this device, so the password is needed again. */
export async function lockSite(): Promise<void> {
  await call<{ ok: true }>({ method: "DELETE" });
  announceLocked();
}

/** Called when the server no longer knows this device, e.g. after a new password. */
export function announceLocked(): void {
  window.dispatchEvent(new Event(LOCKED_EVENT));
}

export function onLocked(listener: () => void): () => void {
  window.addEventListener(LOCKED_EVENT, listener);
  return () => window.removeEventListener(LOCKED_EVENT, listener);
}
