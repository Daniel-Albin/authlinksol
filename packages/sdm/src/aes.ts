import { createCipheriv, createDecipheriv } from "node:crypto";

export const BLOCK = 16;
const ZERO_BLOCK = Buffer.alloc(BLOCK);
const ZERO_IV = Buffer.alloc(BLOCK);

export function assertKey(key: Uint8Array, name = "key"): void {
  if (key.length !== BLOCK) {
    throw new RangeError(`${name} must be 16 bytes (AES-128), got ${key.length}`);
  }
}

/** Single-block AES-128 encryption (ECB, no padding). */
export function aesEncryptBlock(key: Uint8Array, block: Uint8Array): Buffer {
  const c = createCipheriv("aes-128-ecb", key, null);
  c.setAutoPadding(false);
  return Buffer.concat([c.update(block), c.final()]);
}

/** AES-128-CBC with a zero IV and no padding, as NTAG 424 DNA uses for SDM. */
export function aesCbcEncrypt(key: Uint8Array, data: Uint8Array): Buffer {
  const c = createCipheriv("aes-128-cbc", key, ZERO_IV);
  c.setAutoPadding(false);
  return Buffer.concat([c.update(data), c.final()]);
}

export function aesCbcDecrypt(key: Uint8Array, data: Uint8Array): Buffer {
  const d = createDecipheriv("aes-128-cbc", key, ZERO_IV);
  d.setAutoPadding(false);
  return Buffer.concat([d.update(data), d.final()]);
}

function shiftLeft1(input: Uint8Array): Buffer {
  const out = Buffer.alloc(BLOCK);
  let carry = 0;
  for (let i = BLOCK - 1; i >= 0; i--) {
    const b = input[i]!;
    out[i] = ((b << 1) | carry) & 0xff;
    carry = b >> 7;
  }
  return out;
}

/** RFC 4493 subkey generation. */
export function cmacSubkeys(key: Uint8Array): { k1: Buffer; k2: Buffer } {
  const l = aesEncryptBlock(key, ZERO_BLOCK);
  const k1 = shiftLeft1(l);
  if (l[0]! & 0x80) k1[BLOCK - 1]! ^= 0x87;
  const k2 = shiftLeft1(k1);
  if (k1[0]! & 0x80) k2[BLOCK - 1]! ^= 0x87;
  return { k1, k2 };
}

export function xor(a: Uint8Array, b: Uint8Array): Buffer {
  const out = Buffer.alloc(a.length);
  for (let i = 0; i < a.length; i++) out[i] = a[i]! ^ b[i]!;
  return out;
}

/** Pads with 0x80 followed by zeros up to `length` bytes (ISO/IEC 9797-1 method 2). */
export function padIso9797(data: Uint8Array, length: number): Buffer {
  const out = Buffer.alloc(length);
  out.set(data);
  out[data.length] = 0x80;
  return out;
}

/** AES-CMAC (RFC 4493). Returns the full 16-byte tag. */
export function cmac(key: Uint8Array, message: Uint8Array): Buffer {
  assertKey(key);
  const { k1, k2 } = cmacSubkeys(key);
  const blocks = Math.max(1, Math.ceil(message.length / BLOCK));
  const complete = message.length > 0 && message.length % BLOCK === 0;

  const lastStart = (blocks - 1) * BLOCK;
  const last = complete
    ? xor(message.subarray(lastStart, lastStart + BLOCK), k1)
    : xor(padIso9797(message.subarray(lastStart), BLOCK), k2);

  let x: Buffer = ZERO_BLOCK;
  for (let i = 0; i < blocks - 1; i++) {
    x = aesEncryptBlock(key, xor(x, message.subarray(i * BLOCK, (i + 1) * BLOCK)));
  }
  return aesEncryptBlock(key, xor(x, last));
}
