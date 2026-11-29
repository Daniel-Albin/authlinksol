import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * A short-lived proof that this browser made a particular genuine tap, carried in an httpOnly
 * cookie. Claiming a product needs it: holding the product is the point of the claim.
 */
export const TAP_COOKIE = "authlink_tap";
export const TAP_TOKEN_TTL_S = 10 * 60;

const mac = (secret: string, body: string) => createHmac("sha256", `authlink-tap:${secret}`).update(body).digest("base64url");

export function signTapToken(secret: string, scanId: string, now = Date.now()): string {
  const body = `${scanId}.${Math.floor(now / 1000) + TAP_TOKEN_TTL_S}`;
  return `${body}.${mac(secret, body)}`;
}

/** The scan id the token vouches for, or null if it's forged, edited or expired. */
export function verifyTapToken(secret: string, token: string | undefined, now = Date.now()): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [scanId, exp, sig] = parts as [string, string, string];
  const expected = Buffer.from(mac(secret, `${scanId}.${exp}`));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  if (Number(exp) * 1000 < now) return null;
  return scanId;
}
