import {
  createSolanaRpc,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  type Address,
  type Blockhash,
  type Signature,
  type Transaction,
} from "@solana/kit";

/** What the app needs from a Solana cluster. Real RPC in production; LiteSVM in tests. */
export interface ChainTransport {
  latestBlockhash(): Promise<{ blockhash: Blockhash; lastValidBlockHeight: bigint }>;
  /** Sends and waits until the cluster confirms it. Throws if it fails. */
  send(tx: Transaction): Promise<Signature>;
  accountData(address: Address): Promise<Uint8Array | null>;
  balance(address: Address): Promise<bigint>;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A rate limit (HTTP 429) or a dropped connection: worth another try. A program error is not. */
export function isTransient(e: unknown): boolean {
  const text = `${(e as { message?: string })?.message ?? e} ${JSON.stringify((e as { context?: unknown })?.context ?? "")}`;
  return /\b429\b|Too Many Requests|fetch failed|ECONNRESET|ETIMEDOUT|socket hang up|503|502/i.test(text);
}

/** Runs `fn`, waiting 0.5, 1, 2, 4 and 8 seconds between tries while the cluster is only busy. */
export async function withRetry<T>(fn: () => Promise<T>, pause = (ms: number) => sleep(ms)): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (attempt >= 5 || !isTransient(e)) throw e;
      await pause(500 * 2 ** attempt);
    }
  }
}

type Rpc = ReturnType<typeof createSolanaRpc>;

/**
 * Plain HTTP RPC, confirming by polling (no websocket needed). Rides out the public devnet RPC's rate
 * limits: every call retries while the cluster is only busy, and resending a signed transaction is
 * safe because the cluster drops duplicates.
 */
export function rpcTransport(url: string, rpc: Rpc = createSolanaRpc(url), pause?: (ms: number) => Promise<void>): ChainTransport {
  const call = <T>(fn: () => Promise<T>) => withRetry(fn, pause);
  return {
    async latestBlockhash() {
      return (await call(() => rpc.getLatestBlockhash({ commitment: "confirmed" }).send())).value;
    },
    async send(tx) {
      const signature = getSignatureFromTransaction(tx);
      const wire = getBase64EncodedWireTransaction(tx);
      await call(() => rpc.sendTransaction(wire, { encoding: "base64", preflightCommitment: "confirmed" }).send());
      const deadline = Date.now() + 90_000;
      while (Date.now() < deadline) {
        const [status] = (await call(() => rpc.getSignatureStatuses([signature]).send())).value;
        if (status?.err) throw new Error(`Transaction ${signature} failed: ${JSON.stringify(status.err)}`);
        if (status?.confirmationStatus === "confirmed" || status?.confirmationStatus === "finalized") return signature;
        await (pause ?? sleep)(1000);
      }
      throw new Error(`Transaction ${signature} was not confirmed within 90 seconds`);
    },
    async accountData(address) {
      const { value } = await call(() => rpc.getAccountInfo(address, { encoding: "base64", commitment: "confirmed" }).send());
      return value ? Buffer.from(value.data[0], "base64") : null;
    },
    async balance(address) {
      return (await call(() => rpc.getBalance(address, { commitment: "confirmed" }).send())).value;
    },
  };
}
