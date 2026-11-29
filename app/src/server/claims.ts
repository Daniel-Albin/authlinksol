import "server-only";
import type { Address } from "@solana/kit";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { scans, tags } from "./db/schema";
import { claimTag, programError, type ChainDeps } from "./solana/chain";
import { custodialWallet } from "./wallets";

export type ClaimBlock = "not-genuine" | "not-your-tap" | "not-published" | "owned" | "inactive";

/** Why this scan can't be claimed from this browser, or null if it can. */
export async function claimBlock(scanId: string, tokenScanId: string | null) {
  const [row] = await db
    .select({ result: scans.result, counter: scans.counter, tagId: tags.id, onchainAddress: tags.onchainAddress, ownerAddress: tags.ownerAddress, status: tags.status })
    .from(scans)
    .innerJoin(tags, eq(scans.tagId, tags.id))
    .where(eq(scans.id, scanId))
    .limit(1);
  const block: ClaimBlock | null = !row || row.result !== "genuine" || !row.counter
    ? "not-genuine"
    : tokenScanId !== scanId
      ? "not-your-tap"
      : !row.onchainAddress
        ? "not-published"
        : row.ownerAddress
          ? "owned"
          : row.status !== "active"
            ? "inactive"
            : null;
  return { block, row };
}

const messages: Record<ClaimBlock | "taken" | "stale", string> = {
  "not-genuine": "Only a genuine tap can claim a product.",
  "not-your-tap": "Claim from the phone that tapped the tag, within 10 minutes of the tap.",
  "not-published": "This product isn’t on Solana yet, so it can’t be claimed.",
  owned: "This product already has an owner.",
  inactive: "This tag is revoked or reported stolen, so it can’t be claimed.",
  taken: "Someone claimed this product a moment ago.",
  stale: "That tap was already used. Tap the tag again, then claim.",
};

/** Records the signed-in shopper as the product's owner, on Solana and here. */
export async function claimProduct(
  input: { userId: string; scanId: string; tokenScanId: string | null },
  deps: ChainDeps,
): Promise<{ ok: true; owner: Address } | { ok: false; error: string }> {
  const { block, row } = await claimBlock(input.scanId, input.tokenScanId);
  if (block) return { ok: false, error: messages[block] };

  const wallet = await custodialWallet(input.userId);
  try {
    await claimTag(deps, wallet.signer, row!.onchainAddress as Address, row!.counter!);
  } catch (e) {
    const known = programError(e);
    if (known === "TagAlreadyClaimed") return { ok: false, error: messages.taken };
    if (known === "StaleCounter") return { ok: false, error: messages.stale };
    if (known === "TagNotActive") return { ok: false, error: messages.inactive };
    throw e;
  }
  await db.update(tags).set({ ownerAddress: wallet.address }).where(eq(tags.id, row!.tagId));
  return { ok: true, owner: wallet.address };
}
