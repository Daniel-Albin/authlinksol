import { getSignatureFromTransaction, lamports, type Address, type Transaction } from "@solana/kit";
import { FailedTransactionMetadata, LiteSVM } from "litesvm";
import type { ChainTransport } from "@/server/solana/transport";

/** The ChainTransport over an in-process LiteSVM, for tests. */
export function liteSvmTransport(svm: LiteSVM): ChainTransport {
  return {
    async latestBlockhash() {
      return { blockhash: svm.latestBlockhash(), lastValidBlockHeight: 1_000_000n };
    },
    async send(tx: Transaction) {
      const res = svm.sendTransaction(tx);
      svm.expireBlockhash();
      if (res instanceof FailedTransactionMetadata) throw new Error(`${res.toString()}\n${res.meta().logs().join("\n")}`);
      return getSignatureFromTransaction(tx);
    },
    async accountData(address: Address) {
      const acc = svm.getAccount(address);
      return acc.exists ? Uint8Array.from(acc.data) : null;
    },
    async balance(address: Address) {
      return svm.getBalance(address) ?? lamports(0n);
    },
  };
}
