import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { open, parseEncryptionKey, seal } from "./crypto";

const key = randomBytes(32);
const secret = randomBytes(16);

describe("seal / open", () => {
  it("round-trips", () => {
    expect(open(key, seal(key, secret, "ctx"), "ctx").equals(secret)).toBe(true);
  });

  it("uses a fresh IV every time", () => {
    expect(seal(key, secret, "ctx")).not.toBe(seal(key, secret, "ctx"));
  });

  it("refuses to open under a different context (value moved to another row)", () => {
    expect(() => open(key, seal(key, secret, "manufacturer:1:mac"), "manufacturer:2:mac")).toThrow();
  });

  it("refuses the wrong key", () => {
    expect(() => open(randomBytes(32), seal(key, secret, "ctx"), "ctx")).toThrow();
  });

  it("detects tampering", () => {
    const sealed = seal(key, secret, "ctx");
    const raw = Buffer.from(sealed.slice(3), "base64url");
    raw[raw.length - 20]! ^= 1;
    expect(() => open(key, `v1.${raw.toString("base64url")}`, "ctx")).toThrow();
  });

  it("rejects garbage", () => {
    expect(() => open(key, "v2.abc", "ctx")).toThrow();
    expect(() => open(key, "v1.", "ctx")).toThrow();
  });
});

describe("parseEncryptionKey", () => {
  it("requires exactly 32 bytes", () => {
    expect(parseEncryptionKey(randomBytes(32).toString("base64")).length).toBe(32);
    expect(() => parseEncryptionKey(randomBytes(16).toString("base64"))).toThrow();
  });
});
