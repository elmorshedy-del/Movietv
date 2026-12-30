import { createHmac, scrypt, scryptSync, timingSafeEqual } from "node:crypto";

export const MIN_PASSWORD_LENGTH = 6;

const COOKIE_NAME = "site_session";
const SESSION_SECONDS = 90 * 24 * 60 * 60;
const ATTEMPT_WINDOW_MS = 15 * 60_000;
const MAX_ATTEMPTS_PER_VISITOR = 10;
/** Stops a guesser who keeps changing address. */
const MAX_ATTEMPTS_OVERALL = 30;

/** Deliberately slow and memory-hungry, so guesses are expensive to check. */
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEY_BYTES = 32;
/** Fixed, so everyone stays signed in when the server restarts. */
const SALT = "for-you/site-session/v1";

/** Phones like to add capitals and spaces; neither should keep her out. */
function tidy(password: string): string {
  return password.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

function deriveKey(password: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(tidy(password), SALT, KEY_BYTES, SCRYPT, (error, key) => (error ? reject(error) : resolve(key)));
  });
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

/** Null when it is missing or too short: the site then stays closed. */
export function readSitePassword(env: NodeJS.ProcessEnv = process.env): string | null {
  const password = env.SITE_PASSWORD ?? "";
  if (tidy(password).length >= MIN_PASSWORD_LENGTH) return password;
  if (password) console.warn(`SITE_PASSWORD needs at least ${MIN_PASSWORD_LENGTH} characters.`);
  return null;
}

interface SiteAuthOptions {
  /** Only for working on the site locally. The real server never sets it. */
  openWithoutPassword?: boolean;
  nowMs?: () => number;
}

/**
 * One shared password opens the whole site. The cookie is signed with a key made
 * from that password, so changing it on the server signs every device out.
 */
export class SiteAuth {
  private readonly key: Buffer | null;
  private readonly openWithoutPassword: boolean;
  private readonly nowMs: () => number;
  private attempts: { visitor: string; atMs: number }[] = [];

  constructor(
    password: string | null,
    { openWithoutPassword = false, nowMs = Date.now }: SiteAuthOptions = {},
  ) {
    this.key = password ? scryptSync(tidy(password), SALT, KEY_BYTES, SCRYPT) : null;
    this.openWithoutPassword = openWithoutPassword;
    this.nowMs = nowMs;
  }

  get hasPassword(): boolean {
    return this.key !== null;
  }

  isSignedIn(cookieHeader: string | undefined): boolean {
    if (!this.key) return this.openWithoutPassword;
    const [expires, signature] = (readCookie(cookieHeader, COOKIE_NAME) ?? "").split(".");
    const expiresAtMs = Number(expires);
    if (!signature || !Number.isFinite(expiresAtMs) || expiresAtMs <= this.nowMs()) return false;
    const given = Buffer.from(signature, "base64url");
    const expected = this.sign(expiresAtMs);
    return given.length === expected.length && timingSafeEqual(given, expected);
  }

  /** Returns the cookie to set, or why the password was not accepted. */
  async signIn(
    password: string,
    visitor: string,
    secure: boolean,
  ): Promise<{ cookie: string } | { error: "wrong-password" | "too-many-attempts" }> {
    const now = this.nowMs();
    this.attempts = this.attempts.filter((attempt) => attempt.atMs > now - ATTEMPT_WINDOW_MS);
    const mine = this.attempts.filter((attempt) => attempt.visitor === visitor).length;
    if (mine >= MAX_ATTEMPTS_PER_VISITOR || this.attempts.length >= MAX_ATTEMPTS_OVERALL) {
      return { error: "too-many-attempts" };
    }
    // Counted before the slow check, so guesses sent all at once can't slip past.
    this.attempts.push({ visitor, atMs: now });
    const key = await deriveKey(password);
    if (!this.key || !timingSafeEqual(key, this.key)) return { error: "wrong-password" };
    this.attempts = this.attempts.filter((attempt) => attempt.visitor !== visitor);
    return { cookie: this.freshCookie(secure) };
  }

  freshCookie(secure: boolean): string {
    const expiresAtMs = this.nowMs() + SESSION_SECONDS * 1000;
    const signature = this.sign(expiresAtMs).toString("base64url");
    return this.cookie(`${expiresAtMs}.${signature}`, SESSION_SECONDS, secure);
  }

  signOutCookie(secure: boolean): string {
    return this.cookie("", 0, secure);
  }

  private sign(expiresAtMs: number): Buffer {
    return createHmac("sha256", this.key!).update(String(expiresAtMs)).digest();
  }

  private cookie(value: string, maxAge: number, secure: boolean): string {
    return `${COOKIE_NAME}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
  }
}
