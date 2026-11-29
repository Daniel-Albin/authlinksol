import { address, getAddressEncoder, getProgramDerivedAddress, type Address } from "@solana/kit";
import { AUTHLINK_PROGRAM_ADDRESS } from "./generated";

export * from "./generated";

export const BPF_LOADER_UPGRADEABLE_ADDRESS = address("BPFLoaderUpgradeab1e11111111111111111111111");

/** The account holding the program's upgrade authority, which `initialize` checks. */
export async function findProgramDataAddress(programAddress: Address = AUTHLINK_PROGRAM_ADDRESS): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: BPF_LOADER_UPGRADEABLE_ADDRESS,
    seeds: [getAddressEncoder().encode(programAddress)],
  });
  return pda;
}
