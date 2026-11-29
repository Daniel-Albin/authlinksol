import { randomBytes } from "node:crypto";
import { computeSdmMac, encryptPiccData, MAX_COUNTER, UID_LENGTH } from "./sun.js";

export interface VirtualTagKeys {
  metaReadKey: Uint8Array;
  fileReadKey: Uint8Array;
}

/** A random 7-byte UID with NXP's manufacturer byte (0x04) first, like a real tag. */
export function randomUid(): Buffer {
  return Buffer.concat([Buffer.from([0x04]), randomBytes(UID_LENGTH - 1)]);
}

/**
 * Behaves like a provisioned NTAG 424 DNA: each tap bumps the read counter and returns the
 * tag's URL with a fresh `e` (encrypted UID + counter) and `c` (MAC) appended.
 */
export class VirtualTag {
  constructor(
    readonly uid: Buffer,
    private readonly keys: VirtualTagKeys,
    private counter = 0,
  ) {
    if (uid.length !== UID_LENGTH) throw new RangeError(`UID must be ${UID_LENGTH} bytes`);
  }

  get readCounter(): number {
    return this.counter;
  }

  tap(baseUrl: string | URL): string {
    if (this.counter >= MAX_COUNTER) throw new Error("tag read counter is exhausted");
    this.counter += 1;
    const url = new URL(baseUrl);
    url.searchParams.set("e", encryptPiccData(this.uid, this.counter, this.keys.metaReadKey).toString("hex").toUpperCase());
    url.searchParams.set("c", computeSdmMac(this.keys.fileReadKey, this.uid, this.counter).toString("hex").toUpperCase());
    return url.toString();
  }
}
