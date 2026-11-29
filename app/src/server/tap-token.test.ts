import { expect, it } from "vitest";
import { signTapToken, TAP_TOKEN_TTL_S, verifyTapToken } from "./tap-token";

const secret = "s".repeat(40);

it("vouches for the scan it was made for", () => {
  expect(verifyTapToken(secret, signTapToken(secret, "scan-1"))).toBe("scan-1");
});

it("rejects an edited scan id, another secret and garbage", () => {
  const t = signTapToken(secret, "scan-1");
  expect(verifyTapToken(secret, t.replace("scan-1", "scan-2"))).toBeNull();
  expect(verifyTapToken("x".repeat(40), t)).toBeNull();
  expect(verifyTapToken(secret, "nope")).toBeNull();
  expect(verifyTapToken(secret, undefined)).toBeNull();
});

it("expires after ten minutes", () => {
  const t = signTapToken(secret, "scan-1", 0);
  expect(verifyTapToken(secret, t, (TAP_TOKEN_TTL_S - 1) * 1000)).toBe("scan-1");
  expect(verifyTapToken(secret, t, (TAP_TOKEN_TTL_S + 1) * 1000)).toBeNull();
});
