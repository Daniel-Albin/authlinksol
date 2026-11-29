/**
 * Test-only helpers (imported as "@authlink/client/testing"): runs the compiled program in
 * LiteSVM, deployed as upgradeable with a chosen upgrade authority, so `initialize` works.
 * Build the program first: `npm run program:build` from the repo root.
 */
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { getAddressEncoder, lamports, type Address } from "@solana/kit";
import type { LiteSVM } from "litesvm";
import { AUTHLINK_PROGRAM_ADDRESS, BPF_LOADER_UPGRADEABLE_ADDRESS, findProgramDataAddress } from "./index";

export const PROGRAM_SO = fileURLToPath(new URL("../../../target/deploy/authlink.so", import.meta.url));

/** Writes the program the way `solana program deploy` would, with `upgradeAuthority` able to upgrade it. */
export async function deployAuthlink(svm: LiteSVM, upgradeAuthority: Address): Promise<void> {
  if (!existsSync(PROGRAM_SO)) throw new Error(`${PROGRAM_SO} is missing. Run \`npm run program:build\` first.`);
  const enc = getAddressEncoder();
  const elf = readFileSync(PROGRAM_SO);
  const programData = await findProgramDataAddress();

  const set = (address: Address, data: Uint8Array, executable: boolean) =>
    svm.setAccount({
      address,
      data,
      executable,
      lamports: lamports(svm.minimumBalanceForRentExemption(BigInt(data.length))),
      programAddress: BPF_LOADER_UPGRADEABLE_ADDRESS,
      space: BigInt(data.length),
    });

  // UpgradeableLoaderState::ProgramData { slot: 0, upgrade_authority: Some(..) } followed by the ELF
  const pd = new Uint8Array(45 + elf.length);
  new DataView(pd.buffer).setUint32(0, 3, true);
  pd[12] = 1;
  pd.set(enc.encode(upgradeAuthority), 13);
  pd.set(elf, 45);
  set(programData, pd, false);

  // UpgradeableLoaderState::Program { programdata_address }
  const prog = new Uint8Array(36);
  new DataView(prog.buffer).setUint32(0, 2, true);
  prog.set(enc.encode(programData), 4);
  set(AUTHLINK_PROGRAM_ADDRESS, prog, true);
}
