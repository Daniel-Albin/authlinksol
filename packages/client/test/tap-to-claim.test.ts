/**
 * The whole path a buyer takes: tap a tag, the server checks the tap, then the server
 * co-signs a claim using the tap's counter.
 */
import { randomBytes } from "node:crypto";
import { deriveTagKey, parseSunParams, randomUid, verifySunMessage, VirtualTag } from "@authlink/sdm";
import { generateKeyPairSigner, isSome } from "@solana/kit";
import { expect, it } from "vitest";
import { getClaimTagInstructionAsync, getTagDecoder } from "../src/index.js";
import { TestEnv } from "./harness.js";

it("lets a buyer claim a product by tapping it", async () => {
  const env = await TestEnv.create();
  await env.initialize();

  // Manufacturer provisions a tag and registers it on-chain.
  const keys = { metaReadKey: randomBytes(16), masterKey: randomBytes(16) };
  const uid = randomUid();
  const tag = new VirtualTag(uid, { metaReadKey: keys.metaReadKey, fileReadKey: deriveTagKey(keys.masterKey, uid, 2) });
  const m = await env.manufacturer();
  const { address: tagAddress } = await env.registerTag(m.authority, uid);

  // A few taps happen in the supply chain before the sale.
  tag.tap("https://authlink.test/t/acme");
  tag.tap("https://authlink.test/t/acme");

  // Buyer taps. The server verifies the tap off-chain...
  const url = new URL(tag.tap("https://authlink.test/t/acme"));
  const tap = verifySunMessage({
    ...parseSunParams({ e: url.searchParams.get("e"), c: url.searchParams.get("c") }),
    metaReadKey: keys.metaReadKey,
    fileReadKey: (u) => deriveTagKey(keys.masterKey, u, 2),
  });
  expect(tap.counter).toBe(3);

  // ...then co-signs the claim with that tap's counter.
  const buyer = await generateKeyPairSigner();
  await env.sendOk(
    env.verifier,
    await getClaimTagInstructionAsync({ verifier: env.verifier, owner: buyer, tag: tagAddress, counter: tap.counter }),
  );

  const onChain = env.account(tagAddress, (d) => getTagDecoder().decode(d))!;
  expect(Buffer.from(onChain.uid).equals(tap.uid)).toBe(true);
  expect(isSome(onChain.owner) && onChain.owner.value).toBe(buyer.address);
  expect(onChain.lastCounter).toBe(3);
});
