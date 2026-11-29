import { createHash } from "node:crypto";
import {
  findManufacturerPda,
  findProgramDataAddress,
  findTagPda,
  getCreateManufacturerInstructionAsync,
  getInitializeInstructionAsync,
  getRegisterTagInstructionAsync,
  findConfigPda,
  getClaimTagInstructionAsync,
  getRevokeTagInstruction,
  getSetStolenInstruction,
  getTransferTagInstruction,
} from "@authlink/client";
import { getTransferSolInstruction } from "@solana-program/system";
import {
  appendTransactionMessageInstructions,
  createKeyPairSignerFromBytes,
  createTransactionMessage,
  lamports,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type Address,
  type Instruction,
  type KeyPairSigner,
  type Signature,
} from "@solana/kit";
import type { ChainTransport } from "./transport";

/**
 * AuthLink's writes to Solana. Pure of the database and env: callers pass the transport and
 * keys, so the same code runs against devnet and against LiteSVM in tests.
 */
export interface ChainDeps {
  transport: ChainTransport;
  /** Upgrade authority and program admin; pays every fee. */
  admin: KeyPairSigner;
  verifier: KeyPairSigner;
}

/** Parses a Solana CLI keypair file's contents (a JSON array of 64 numbers). */
export async function signerFromSecret(json: string): Promise<KeyPairSigner> {
  const bytes = Uint8Array.from(JSON.parse(json) as number[]);
  if (bytes.length !== 64) throw new Error("expected a 64-byte secret key as a JSON array");
  return createKeyPairSignerFromBytes(bytes);
}

export async function sendInstructions(deps: ChainDeps, ixs: Instruction[]): Promise<Signature> {
  const lifetime = await deps.transport.latestBlockhash();
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(deps.admin, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(lifetime, m),
    (m) => appendTransactionMessageInstructions(ixs, m),
  );
  return deps.transport.send(await signTransactionMessageWithSigners(message));
}

/** One-time setup after deploy. Safe to call again. */
export async function ensureConfig(deps: ChainDeps): Promise<Address> {
  const [config] = await findConfigPda();
  if (!(await deps.transport.accountData(config))) {
    await sendInstructions(deps, [
      await getInitializeInstructionAsync({ admin: deps.admin, programData: await findProgramDataAddress(), verifier: deps.verifier.address }),
    ]);
  }
  return config;
}

/** The manufacturer's on-chain account, created by the admin if it doesn't exist yet. */
export async function ensureManufacturer(deps: ChainDeps, authority: Address, name: string): Promise<{ address: Address; signature: Signature | null }> {
  const [address] = await findManufacturerPda({ authority });
  if (await deps.transport.accountData(address)) return { address, signature: null };
  const signature = await sendInstructions(deps, [await getCreateManufacturerInstructionAsync({ admin: deps.admin, authority, name: name.slice(0, 64) })]);
  return { address, signature };
}

const MIN_AUTHORITY_BALANCE = 10_000_000n; // 0.01 SOL: rent for a handful of tag accounts
const AUTHORITY_TOP_UP = 50_000_000n; // 0.05 SOL

/** The brand's authority pays rent for its tags; the admin keeps it topped up. */
async function topUp(deps: ChainDeps, authority: Address): Promise<Instruction[]> {
  if ((await deps.transport.balance(authority)) >= MIN_AUTHORITY_BALANCE) return [];
  return [getTransferSolInstruction({ source: deps.admin, destination: authority, amount: lamports(AUTHORITY_TOP_UP) })];
}

export async function ensureTag(
  deps: ChainDeps,
  authority: KeyPairSigner,
  uid: Uint8Array,
  metadataHash: Uint8Array,
): Promise<{ address: Address; signature: Signature | null }> {
  const [address] = await findTagPda({ uid });
  if (await deps.transport.accountData(address)) return { address, signature: null };
  const signature = await sendInstructions(deps, [
    ...(await topUp(deps, authority.address)),
    await getRegisterTagInstructionAsync({ authority, uid, metadataHash }),
  ]);
  return { address, signature };
}

/** The product details a tag points to, hashed so later edits off-chain are detectable. */
export function productMetadataHash(p: { name: string; sku: string | null; description: string | null }): Uint8Array {
  return createHash("sha256").update(JSON.stringify({ name: p.name, sku: p.sku ?? null, description: p.description ?? null })).digest();
}

/** The buyer becomes the owner. The verifier co-signs: AuthLink checked the fresh tap behind `counter`. */
export async function claimTag(deps: ChainDeps, owner: KeyPairSigner, tag: Address, counter: number): Promise<Signature> {
  return sendInstructions(deps, [await getClaimTagInstructionAsync({ verifier: deps.verifier, owner, tag, counter })]);
}

/** Recognises the program's own errors in whatever a transport threw (names in logs, codes from RPC). */
export function programError(e: unknown): "TagAlreadyClaimed" | "StaleCounter" | "TagNotActive" | null {
  const text = e instanceof Error ? `${e.message} ${JSON.stringify((e as { context?: unknown }).context ?? "")}` : String(e);
  if (/TagAlreadyClaimed|0x1775\b|6005/.test(text)) return "TagAlreadyClaimed";
  if (/StaleCounter|0x1777\b|6007/.test(text)) return "StaleCounter";
  if (/TagNotActive|0x1773\b|6003/.test(text)) return "TagNotActive";
  return null;
}

/** Resale: the current owner hands the product to `newOwner`. */
export async function transferTag(deps: ChainDeps, owner: KeyPairSigner, tag: Address, newOwner: Address): Promise<Signature> {
  return sendInstructions(deps, [getTransferTagInstruction({ owner, tag, newOwner })]);
}

/** The owner (or, before a sale, the manufacturer's authority) reports it stolen or found. */
export async function setStolen(deps: ChainDeps, signer: KeyPairSigner, tag: Address, manufacturer: Address, stolen: boolean): Promise<Signature> {
  return sendInstructions(deps, [getSetStolenInstruction({ signer, tag, manufacturer, stolen })]);
}

/** Permanent: the manufacturer withdraws the tag. */
export async function revokeTag(deps: ChainDeps, authority: KeyPairSigner, manufacturer: Address, tag: Address): Promise<Signature> {
  return sendInstructions(deps, [getRevokeTagInstruction({ manufacturer, authority, tag })]);
}
