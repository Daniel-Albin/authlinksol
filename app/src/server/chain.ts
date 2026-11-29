import "server-only";
import { fetchMaybeTag, type Tag } from "@authlink/client";
import { address, createSolanaRpc } from "@solana/kit";
import { env } from "./env";
import { withRetry } from "./solana/transport";

export function rpc() {
  return createSolanaRpc(env().SOLANA_RPC_URL);
}

/** The tag's public record on Solana, or null if there isn't one. */
export async function fetchOnchainTag(tagAddress: string): Promise<Tag | null> {
  const account = await withRetry(() => fetchMaybeTag(rpc(), address(tagAddress)));
  return account.exists ? account.data : null;
}

export function explorerUrl(addr: string): string {
  const rpcUrl = env().SOLANA_RPC_URL;
  const cluster = rpcUrl.includes("devnet") ? "devnet" : rpcUrl.includes("testnet") ? "testnet" : rpcUrl.includes("mainnet") ? null : "custom";
  const url = new URL(`https://explorer.solana.com/address/${addr}`);
  if (cluster === "custom") url.searchParams.set("customUrl", rpcUrl);
  if (cluster) url.searchParams.set("cluster", cluster);
  return url.toString();
}
