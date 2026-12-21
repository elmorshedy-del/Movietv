import { createHmac, timingSafeEqual } from "node:crypto";

const COOKIE_NAME = "watch_session";
const SESSION_DAYS = 90;
const ATTEMPT_WINDOW_MS = 15 * 60_000;
const MAX_ATTEMPTS_PER_VISITOR = 10;
/** Stops a guesser who keeps changing address. */
const MAX_ATTEMPTS_OVERALL = 60;

function sameText(a: string, b: string): boolean {
  const key = "watch-compare";
  const digest = (value: string) => createHmac("sha256", key).update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}

function readCookie(header: string | undefined, name: string): string | null {
  for (const part of (header ?? "").split(";")) {
    const separator = part.indexOf("=");
    if (separator > 0 && part.slice(0, separator).trim() === name) {
      return part.slice(separator + 1).trim();
    }
  }
  return null;
}

/**
 * One shared code opens the room. The cookie is signed with that code, so
 * changing it on the server signs every device out.
 */
export class WatchAuth {
  private failures: { visitor: string; atMs: number }[] = [];

  constructor(
    private readonly passcode: string | null,
    private readonly nowMs: () => number = Date.now,
  ) {}

  private sign(expiresAtMs: number): string {
    return createHmac("sha256", `watch-session:${this.passcode}`)
      .update(String(expiresAtMs))
      .digest("base64url");
  }

  isSignedIn(cookieHeader: string | undefined): boolean {
    if (!this.passcode) return false;
    const [expires, signature] = (readCookie(cookieHeader, COOKIE_NAME) ?? "").split(".");
    const expiresAtMs = Number(expires);
    if (!signature || !Number.isFinite(expiresAtMs) || expiresAtMs <= this.nowMs()) {
      return false;
    }
    return sameText(signature, this.sign(expiresAtMs));
  }

  /** Returns the cookie to set, or why the code was not accepted. */
  signIn(
    passcode: string,
    visitor: string,
    secure: boolean,
  ): { cookie: string } | { error: "wrong-code" | "too-many-attempts" } {
    const now = this.nowMs();
    this.failures = this.failures.filter((f) => f.atMs > now - ATTEMPT_WINDOW_MS);
    const mine = this.failures.filter((f) => f.visitor === visitor).length;
    if (mine >= MAX_ATTEMPTS_PER_VISITOR || this.failures.length >= MAX_ATTEMPTS_OVERALL) {
      return { error: "too-many-attempts" };
    }
    if (!this.passcode || !sameText(passcode.trim(), this.passcode)) {
      this.failures.push({ visitor, atMs: now });
      return { error: "wrong-code" };
    }
    const maxAge = SESSION_DAYS * 24 * 60 * 60;
    const expiresAtMs = now + maxAge * 1000;
    return {
      cookie: this.cookie(`${expiresAtMs}.${this.sign(expiresAtMs)}`, maxAge, secure),
    };
  }

  signOutCookie(secure: boolean): string {
    return this.cookie("", 0, secure);
  }

  private cookie(value: string, maxAge: number, secure: boolean): string {
    return `${COOKIE_NAME}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
  }
}
