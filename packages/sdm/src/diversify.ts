/**
 * AES-128 key diversification, NXP AN10922 §2.2.
 *
 * Gives every tag its own key derived from one master key, so pulling the key out of a
 * single tag doesn't let anyone forge the others.
 */
import { aesCbcEncrypt, assertKey, cmacSubkeys, padIso9797, xor } from "./aes.js";
import { UID_LENGTH } from "./sun.js";

const DIV_CONST_AES128 = 0x01;

export function diversifyKey(masterKey: Uint8Array, divInput: Uint8Array): Buffer {
  assertKey(masterKey, "masterKey");
  if (divInput.length < 1 || divInput.length > 31) {
    throw new RangeError(`diversification input must be 1-31 bytes, got ${divInput.length}`);
  }
  const m = Buffer.concat([Buffer.from([DIV_CONST_AES128]), divInput]);
  const { k1, k2 } = cmacSubkeys(masterKey);
  const block = m.length === 32 ? Buffer.from(m) : padIso9797(m, 32);
  block.set(xor(block.subarray(16), m.length === 32 ? k1 : k2), 16);
  return aesCbcEncrypt(masterKey, block).subarray(16);
}

/** AuthLink's "system identifier" for diversification, so our keys never collide with another scheme's. */
export const AUTHLINK_SYSTEM_ID = Buffer.from("AuthLink", "ascii");

/**
 * The per-tag key for one key slot on the tag. AuthLink uses slot 0 (app master, for
 * provisioning) and slot 2 (SDM file read, for the MAC). Slot 1 (SDM meta read) is NOT per-tag:
 * the server needs it to decrypt the UID, so it's shared across a manufacturer's tags.
 */
export function deriveTagKey(masterKey: Uint8Array, uid: Uint8Array, keyNo: number): Buffer {
  if (uid.length !== UID_LENGTH) throw new RangeError(`UID must be ${UID_LENGTH} bytes, got ${uid.length}`);
  if (!Number.isInteger(keyNo) || keyNo < 0 || keyNo > 4) throw new RangeError("keyNo must be 0-4");
  return diversifyKey(masterKey, Buffer.concat([uid, Buffer.from([keyNo]), AUTHLINK_SYSTEM_ID]));
}
