import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/** The site makes the same key from the same login, so there is no extra password to set up. */
const linkKey = (env) =>
  createHash("sha256").update(`for-you video links\n${env.TV_USERNAME}\n${env.TV_PASSWORD}`).digest();

/** Must stay the same as playUrl in server/watch/on-demand.ts. */
export function seal(env, item) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", linkKey(env), iv);
  const text = cipher.update(JSON.stringify(item), "utf8");
  return Buffer.concat([iv, text, cipher.final(), cipher.getAuthTag()]).toString("base64url");
}

/** What a link stands for, or null when it isn't ours or has ended. */
export function open(env, sealed) {
  try {
    const whole = Buffer.from(sealed, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", linkKey(env), whole.subarray(0, 12));
    decipher.setAuthTag(whole.subarray(-16));
    const text = Buffer.concat([decipher.update(whole.subarray(12, -16)), decipher.final()]);
    const item = JSON.parse(text.toString("utf8"));
    return item.until > Date.now() ? item : null;
  } catch {
    return null;
  }
}
