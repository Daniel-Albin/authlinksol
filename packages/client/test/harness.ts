/**
 * Runs the compiled program in LiteSVM, an in-process Solana VM, so tests take milliseconds
 * and need no validator. Build the program first: `npm run program:build` from the repo root.
 */
import { randomBytes } from "node:crypto";
import {
  appendTransactionMessageInstructions,
  createTransactionMessage,
  generateKeyPairSigner,
  lamports,
  pipe,
  setTransactionMessageFeePayerSigner,
  signTransactionMessageWithSigners,
  type Address,
  type Instruction,
  type KeyPairSigner,
} from "@solana/kit";
import { FailedTransactionMetadata, LiteSVM, type TransactionMetadata } from "litesvm";
import { deployAuthlink } from "../src/testing";
import {
  findConfigPda,
  findManufacturerPda,
  findProgramDataAddress,
  findTagPda,
  getCreateManufacturerInstructionAsync,
  getInitializeInstructionAsync,
  getRegisterTagInstructionAsync,
} from "../src/index";


type Result = TransactionMetadata | FailedTransactionMetadata;

export class TestEnv {
  private constructor(
    readonly svm: LiteSVM,
    /** The program's upgrade authority, which becomes the admin. */
    readonly admin: KeyPairSigner,
    readonly verifier: KeyPairSigner,
  ) {}

  static async create(): Promise<TestEnv> {
    const svm = new LiteSVM();
    const env = new TestEnv(svm, await generateKeyPairSigner(), await generateKeyPairSigner());
    env.fund(env.admin.address);
    env.fund(env.verifier.address);
    await deployAuthlink(svm, env.admin.address);
    return env;
  }

  fund(who: Address, sol = 10n): void {
    this.svm.airdrop(who, lamports(sol * 1_000_000_000n));
  }

  async signer(): Promise<KeyPairSigner> {
    const s = await generateKeyPairSigner();
    this.fund(s.address);
    return s;
  }

  /** Signs with every signer referenced by the instructions; `payer` pays the fee. */
  async send(payer: KeyPairSigner, ...ixs: Instruction[]): Promise<Result> {
    const message = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(payer, m),
      (m) => this.svm.setTransactionMessageLifetimeUsingLatestBlockhash(m),
      (m) => appendTransactionMessageInstructions(ixs, m),
    );
    const result = this.svm.sendTransaction(await signTransactionMessageWithSigners(message));
    this.svm.expireBlockhash(); // so an identical retry isn't dropped as a duplicate
    return result;
  }

  async sendOk(payer: KeyPairSigner, ...ixs: Instruction[]): Promise<TransactionMetadata> {
    const res = await this.send(payer, ...ixs);
    if (res instanceof FailedTransactionMetadata) {
      throw new Error(`transaction failed: ${res.toString()}\n${res.meta().logs().join("\n")}`);
    }
    return res;
  }

  /** Decoded account data, or null if the account doesn't exist. */
  account<T>(addr: Address, decode: (data: Uint8Array) => T): T | null {
    const acc = this.svm.getAccount(addr);
    return acc.exists ? decode(acc.data) : null;
  }

  // ----- common setup steps -----

  async initialize(): Promise<void> {
    await this.sendOk(
      this.admin,
      await getInitializeInstructionAsync({
        admin: this.admin,
        programData: await findProgramDataAddress(),
        verifier: this.verifier.address,
      }),
    );
  }

  /** A fresh manufacturer authority with an approved Manufacturer account. */
  async manufacturer(name = "Acme Sneakers"): Promise<{ authority: KeyPairSigner; address: Address }> {
    const authority = await this.signer();
    await this.sendOk(
      this.admin,
      await getCreateManufacturerInstructionAsync({ admin: this.admin, authority: authority.address, name }),
    );
    const [address] = await findManufacturerPda({ authority: authority.address });
    return { authority, address };
  }

  async registerTag(authority: KeyPairSigner, uid: Uint8Array = randomUid()): Promise<{ uid: Uint8Array; address: Address }> {
    await this.sendOk(authority, await getRegisterTagInstructionAsync({ authority, uid, metadataHash: new Uint8Array(32).fill(7) }));
    const [address] = await findTagPda({ uid });
    return { uid, address };
  }

  async config(): Promise<Address> {
    return (await findConfigPda())[0];
  }
}

export function randomUid(): Uint8Array {
  return Uint8Array.from([0x04, ...randomBytes(6)]);
}

/** The program's custom error code, the failure as text for other errors, or "ok". */
export function errorOf(res: Result): number | string {
  if (!(res instanceof FailedTransactionMetadata)) return "ok";
  const err = res.err() as unknown as { err?: () => unknown };
  const inner = typeof err.err === "function" ? (err.err() as { code?: number }) : undefined;
  return typeof inner?.code === "number" ? inner.code : res.toString();
}
