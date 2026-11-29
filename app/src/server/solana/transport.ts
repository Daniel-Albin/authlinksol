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

/** Plain HTTP RPC, confirming by polling (no websocket needed). */
export function rpcTransport(url: string): ChainTransport {
  const rpc = createSolanaRpc(url);
  return {
    async latestBlockhash() {
      return (await rpc.getLatestBlockhash({ commitment: "confirmed" }).send()).value;
    },
    async send(tx) {
      const signature = getSignatureFromTransaction(tx);
      await rpc.sendTransaction(getBase64EncodedWireTransaction(tx), { encoding: "base64", preflightCommitment: "confirmed" }).send();
      for (let i = 0; i < 60; i++) {
        const [status] = (await rpc.getSignatureStatuses([signature]).send()).value;
        if (status?.err) throw new Error(`Transaction ${signature} failed: ${JSON.stringify(status.err)}`);
        if (status?.confirmationStatus === "confirmed" || status?.confirmationStatus === "finalized") return signature;
        await sleep(1000);
      }
      throw new Error(`Transaction ${signature} was not confirmed within 60 seconds`);
    },
    async accountData(address) {
      const { value } = await rpc.getAccountInfo(address, { encoding: "base64", commitment: "confirmed" }).send();
      return value ? Buffer.from(value.data[0], "base64") : null;
    },
    async balance(address) {
      return (await rpc.getBalance(address, { commitment: "confirmed" }).send()).value;
    },
  };
}
