import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  deriveTagKey,
  parseSunParams,
  randomUid,
  SunError,
  verifySunMessage,
  VirtualTag,
  type VerifySunOptions,
} from "../src/index.js";

const metaReadKey = randomBytes(16);
const masterKey = randomBytes(16);
const fileReadKeyFor = (uid: Buffer) => deriveTagKey(masterKey, uid, 2);

function newTag() {
  const uid = randomUid();
  return new VirtualTag(uid, { metaReadKey, fileReadKey: fileReadKeyFor(uid) });
}

function verifyUrl(url: string, overrides: Partial<VerifySunOptions> = {}) {
  const q = new URL(url).searchParams;
  return verifySunMessage({
    ...parseSunParams({ e: q.get("e"), c: q.get("c") }),
    metaReadKey,
    fileReadKey: fileReadKeyFor,
    ...overrides,
  });
}

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (err) {
    if (err instanceof SunError) return err.code;
    throw err;
  }
  return undefined;
}

describe("verifySunMessage with a virtual tag", () => {
  it("accepts a fresh tap and returns its UID and counter", () => {
    const tag = newTag();
    const first = verifyUrl(tag.tap("https://authlink.test/t/acme"));
    const second = verifyUrl(tag.tap("https://authlink.test/t/acme"));
    expect(first.uid.equals(tag.uid)).toBe(true);
    expect(first.counter).toBe(1);
    expect(second.counter).toBe(2);
  });

  it("produces a different URL on every tap", () => {
    const tag = newTag();
    expect(tag.tap("https://a.test/")).not.toBe(tag.tap("https://a.test/"));
  });

  it("rejects a tap whose MAC was edited", () => {
    const url = new URL(newTag().tap("https://a.test/"));
    const c = url.searchParams.get("c")!;
    url.searchParams.set("c", (c[0] === "0" ? "1" : "0") + c.slice(1));
    expect(codeOf(() => verifyUrl(url.toString()))).toBe("bad_mac");
  });

  it("rejects a tag that uses another manufacturer's MAC key", () => {
    const uid = randomUid();
    const foreign = new VirtualTag(uid, { metaReadKey, fileReadKey: deriveTagKey(randomBytes(16), uid, 2) });
    expect(codeOf(() => verifyUrl(foreign.tap("https://a.test/")))).toBe("bad_mac");
  });

  it("rejects PICC data encrypted with the wrong meta-read key", () => {
    const uid = randomUid();
    const foreign = new VirtualTag(uid, { metaReadKey: randomBytes(16), fileReadKey: fileReadKeyFor(uid) });
    // Wrong-key decryption almost always fails the tag-byte check; if it slips through, the MAC still fails.
    expect(["bad_picc_data", "bad_mac"]).toContain(codeOf(() => verifyUrl(foreign.tap("https://a.test/"))));
  });

  it("rejects a valid MAC moved onto another tag's PICC data", () => {
    const a = new URL(newTag().tap("https://a.test/"));
    const b = new URL(newTag().tap("https://a.test/"));
    a.searchParams.set("c", b.searchParams.get("c")!);
    expect(codeOf(() => verifyUrl(a.toString()))).toBe("bad_mac");
  });
});

describe("parseSunParams", () => {
  it.each([
    [{ e: undefined, c: "00".repeat(8) }],
    [{ e: "zz".repeat(16), c: "00".repeat(8) }],
    [{ e: "00".repeat(15), c: "00".repeat(8) }],
    [{ e: "00".repeat(16), c: "00".repeat(9) }],
  ])("rejects malformed input %#", (params) => {
    expect(codeOf(() => parseSunParams(params))).toBe("bad_format");
  });
});

describe("deriveTagKey", () => {
  it("gives each tag and each key slot its own key", () => {
    const uid = randomUid();
    const keys = [deriveTagKey(masterKey, uid, 0), deriveTagKey(masterKey, uid, 2), deriveTagKey(masterKey, randomUid(), 2)];
    expect(new Set(keys.map((k) => k.toString("hex"))).size).toBe(3);
  });
});
