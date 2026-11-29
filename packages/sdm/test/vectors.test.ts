/**
 * Published test vectors. These are the source of truth: if one fails, the code is wrong.
 */
import { describe, expect, it } from "vitest";
import { cmac, decryptPiccData, diversifyKey, verifySunMessage } from "../src/index.js";
import { cmacSubkeys } from "../src/aes.js";

const hex = (s: string) => Buffer.from(s.replace(/\s/g, ""), "hex");

describe("AES-CMAC (RFC 4493 §4)", () => {
  const key = hex("2b7e151628aed2a6abf7158809cf4f3c");
  const msg = hex(
    "6bc1bee22e409f96e93d7e117393172a ae2d8a571e03ac9c9eb76fac45af8e51" +
      "30c81c46a35ce411e5fbc1191a0a52ef f69f2445df4f9b17ad2b417be66c3710",
  );

  it("generates the subkeys", () => {
    const { k1, k2 } = cmacSubkeys(key);
    expect(k1.toString("hex")).toBe("fbeed618357133667c85e08f7236a8de");
    expect(k2.toString("hex")).toBe("f7ddac306ae266ccf90bc11ee46d513b");
  });

  it.each([
    [0, "bb1d6929e95937287fa37d129b756746"],
    [16, "070a16b46b4d4144f79bdd9dd04a287c"],
    [40, "dfa66747de9ae63030ca32611497c827"],
    [64, "51f0bebf7e3b9d92fc49741779363cfe"],
  ])("MACs a %i-byte message", (len, expected) => {
    expect(cmac(key, msg.subarray(0, len)).toString("hex")).toBe(expected);
  });
});

describe("SUN message (NXP AN12196, default all-zero keys)", () => {
  const zeroKey = Buffer.alloc(16);
  const piccData = hex("EF963FF7828658A599F3041510671E88");
  const sdmMac = hex("94EED9EE65337086");

  it("decrypts the PICC data to UID + counter", () => {
    const { uid, counter } = decryptPiccData(piccData, zeroKey);
    expect(uid.toString("hex").toUpperCase()).toBe("04DE5F1EACC040");
    expect(counter).toBe(61);
  });

  it("accepts the published MAC", () => {
    const res = verifySunMessage({ piccData, sdmMac, metaReadKey: zeroKey, fileReadKey: zeroKey });
    expect(res.counter).toBe(61);
  });
});

describe("Key diversification (NXP AN10922 §2.2.1)", () => {
  it("derives the published AES-128 key", () => {
    const master = hex("00112233445566778899AABBCCDDEEFF");
    const uid = hex("04782E21801D80");
    const aid = hex("3042F5");
    const systemId = hex("4E585020416275"); // "NXP Abu"
    const key = diversifyKey(master, Buffer.concat([uid, aid, systemId]));
    expect(key.toString("hex").toUpperCase()).toBe("A8DD63A3B89D54B37CA802473FDA9175");
  });
});
