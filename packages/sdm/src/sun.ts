/**
 * NTAG 424 DNA "Secure Unique NFC" (SUN) messages, AES mode.
 *
 * On every tap the tag appends two values to its URL:
 *   e = PICCData, AES-128-CBC(K_SDMMetaRead, IV=0) of
 *       PICCDataTag(1) || UID(7) || SDMReadCtr(3, little-endian) || random padding(5)
 *   c = SDMMAC, CMAC(K_SesSDMFileReadMAC, macInput) truncated to its 8 odd-indexed bytes, where
 *       K_SesSDMFileReadMAC = CMAC(K_SDMFileRead, 3CC3 0001 0080 || UID || SDMReadCtr)
 *
 * The counter goes up on every tap, so a copied URL can be rejected by remembering the
 * last counter seen for each UID (that check lives with the database, not here).
 *
 * References: NXP NT4H2421Gx datasheet §9.3, NXP AN12196 §3.
 */
import { randomBytes, timingSafeEqual } from "node:crypto";
import { aesCbcDecrypt, aesCbcEncrypt, assertKey, BLOCK, cmac } from "./aes.js";

export const UID_LENGTH = 7;
export const MAC_LENGTH = 8;
export const MAX_COUNTER = 0xffffff;
/** UID mirrored (bit 7) + counter mirrored (bit 6) + UID length 7 (bits 0-3). */
export const PICC_DATA_TAG = 0xc7;
const SV2_PREFIX = Buffer.from([0x3c, 0xc3, 0x00, 0x01, 0x00, 0x80]);

export type SunErrorCode = "bad_format" | "bad_picc_data" | "bad_mac";

export class SunError extends Error {
  constructor(
    readonly code: SunErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "SunError";
  }
}

export interface PiccData {
  uid: Buffer;
  counter: number;
}

function assertUid(uid: Uint8Array): void {
  if (uid.length !== UID_LENGTH) throw new RangeError(`UID must be ${UID_LENGTH} bytes, got ${uid.length}`);
}

function assertCounter(counter: number): void {
  if (!Number.isInteger(counter) || counter < 0 || counter > MAX_COUNTER) {
    throw new RangeError(`counter must be an integer in [0, ${MAX_COUNTER}], got ${counter}`);
  }
}

function counterLE(counter: number): Buffer {
  const b = Buffer.alloc(3);
  b.writeUIntLE(counter, 0, 3);
  return b;
}

export function decryptPiccData(encrypted: Uint8Array, metaReadKey: Uint8Array): PiccData {
  assertKey(metaReadKey, "metaReadKey");
  if (encrypted.length !== BLOCK) {
    throw new SunError("bad_format", `PICC data must be ${BLOCK} bytes, got ${encrypted.length}`);
  }
  const plain = aesCbcDecrypt(metaReadKey, encrypted);
  if (plain[0] !== PICC_DATA_TAG) {
    throw new SunError("bad_picc_data", "PICC data is not a UID+counter record (wrong key or tampered data)");
  }
  return {
    uid: Buffer.from(plain.subarray(1, 1 + UID_LENGTH)),
    counter: plain.readUIntLE(1 + UID_LENGTH, 3),
  };
}

/** The inverse of decryptPiccData; what a real tag does on each tap. */
export function encryptPiccData(
  uid: Uint8Array,
  counter: number,
  metaReadKey: Uint8Array,
  padding: Uint8Array = randomBytes(5),
): Buffer {
  assertKey(metaReadKey, "metaReadKey");
  assertUid(uid);
  assertCounter(counter);
  if (padding.length !== 5) throw new RangeError("padding must be 5 bytes");
  const plain = Buffer.concat([Buffer.from([PICC_DATA_TAG]), uid, counterLE(counter), padding]);
  return aesCbcEncrypt(metaReadKey, plain);
}

export function deriveSessionMacKey(fileReadKey: Uint8Array, uid: Uint8Array, counter: number): Buffer {
  assertKey(fileReadKey, "fileReadKey");
  assertUid(uid);
  assertCounter(counter);
  return cmac(fileReadKey, Buffer.concat([SV2_PREFIX, uid, counterLE(counter)]));
}

/** NXP's MACt: keep bytes 1, 3, 5, ..., 15 of the full CMAC. */
export function truncateMac(fullMac: Uint8Array): Buffer {
  const out = Buffer.alloc(MAC_LENGTH);
  for (let i = 0; i < MAC_LENGTH; i++) out[i] = fullMac[2 * i + 1]!;
  return out;
}

/**
 * `macInput` is the URL text between SDMMACInputOffset and SDMMACOffset. It is empty when the
 * tag is configured with both offsets equal, which is how AuthLink provisions tags.
 */
export function computeSdmMac(
  fileReadKey: Uint8Array,
  uid: Uint8Array,
  counter: number,
  macInput: Uint8Array = Buffer.alloc(0),
): Buffer {
  return truncateMac(cmac(deriveSessionMacKey(fileReadKey, uid, counter), macInput));
}

export interface VerifySunOptions {
  piccData: Uint8Array;
  sdmMac: Uint8Array;
  metaReadKey: Uint8Array;
  /** A fixed key, or a function that derives the tag's key from its UID (see diversifyKey). */
  fileReadKey: Uint8Array | ((uid: Buffer) => Uint8Array);
  macInput?: Uint8Array;
}

/**
 * Checks that a tap really came from a tag holding these keys. Throws SunError if not.
 * Does NOT check for replays; compare the returned counter with the last one stored.
 */
export function verifySunMessage(opts: VerifySunOptions): PiccData {
  if (opts.sdmMac.length !== MAC_LENGTH) {
    throw new SunError("bad_format", `SDMMAC must be ${MAC_LENGTH} bytes, got ${opts.sdmMac.length}`);
  }
  const picc = decryptPiccData(opts.piccData, opts.metaReadKey);
  const key = typeof opts.fileReadKey === "function" ? opts.fileReadKey(picc.uid) : opts.fileReadKey;
  const expected = computeSdmMac(key, picc.uid, picc.counter, opts.macInput);
  if (!timingSafeEqual(expected, opts.sdmMac)) {
    throw new SunError("bad_mac", "SDMMAC does not match (cloned, edited or wrong-key tag)");
  }
  return picc;
}

const HEX_32 = /^[0-9a-f]{32}$/i;
const HEX_16 = /^[0-9a-f]{16}$/i;

/** Parses the `e` (PICC data) and `c` (SDMMAC) query values a tag appends to its URL. */
export function parseSunParams(params: { e?: string | null; c?: string | null }): {
  piccData: Buffer;
  sdmMac: Buffer;
} {
  const { e, c } = params;
  if (!e || !HEX_32.test(e)) throw new SunError("bad_format", "`e` must be 32 hex characters");
  if (!c || !HEX_16.test(c)) throw new SunError("bad_format", "`c` must be 16 hex characters");
  return { piccData: Buffer.from(e, "hex"), sdmMac: Buffer.from(c, "hex") };
}
