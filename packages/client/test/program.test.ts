import { generateKeyPairSigner, isNone, isSome, type KeyPairSigner } from "@solana/kit";
import { beforeEach, describe, expect, it } from "vitest";
import {
  AUTHLINK_ERROR__INVALID_NAME as INVALID_NAME,
  AUTHLINK_ERROR__MANUFACTURER_SUSPENDED as MANUFACTURER_SUSPENDED,
  AUTHLINK_ERROR__NO_CHANGE as NO_CHANGE,
  AUTHLINK_ERROR__SAME_OWNER as SAME_OWNER,
  AUTHLINK_ERROR__STALE_COUNTER as STALE_COUNTER,
  AUTHLINK_ERROR__TAG_ALREADY_CLAIMED as TAG_ALREADY_CLAIMED,
  AUTHLINK_ERROR__TAG_NOT_ACTIVE as TAG_NOT_ACTIVE,
  AUTHLINK_ERROR__TAG_NOT_CLAIMED as TAG_NOT_CLAIMED,
  AUTHLINK_ERROR__TAG_REVOKED as TAG_REVOKED,
  AUTHLINK_ERROR__UNAUTHORIZED as UNAUTHORIZED,
  findProgramDataAddress,
  getClaimTagInstructionAsync,
  getConfigDecoder,
  getCreateManufacturerInstructionAsync,
  getInitializeInstructionAsync,
  getManufacturerDecoder,
  getRegisterTagInstructionAsync,
  getRevokeTagInstruction,
  getSetManufacturerActiveInstructionAsync,
  getSetStolenInstruction,
  getTagDecoder,
  getTransferTagInstruction,
  getUpdateConfigInstructionAsync,
  getUpdateTagMetadataInstruction,
  TagStatus,
} from "../src/index.js";
import { errorOf, randomUid, TestEnv } from "./harness.js";

let env: TestEnv;
beforeEach(async () => {
  env = await TestEnv.create();
});

const tagOf = (addr: Parameters<TestEnv["account"]>[0]) => env.account(addr, (d) => getTagDecoder().decode(d))!;

async function claim(tag: Parameters<TestEnv["account"]>[0], owner: KeyPairSigner, counter: number, verifier = env.verifier) {
  // The verifier pays the fee, so buyers don't need SOL to claim.
  return env.send(verifier, await getClaimTagInstructionAsync({ verifier, owner, tag, counter }));
}

describe("initialize", () => {
  it("lets the upgrade authority create the config", async () => {
    await env.initialize();
    const config = env.account(await env.config(), (d) => getConfigDecoder().decode(d))!;
    expect(config.admin).toBe(env.admin.address);
    expect(config.verifier).toBe(env.verifier.address);
  });

  it("rejects anyone else, so the deploy can't be front-run", async () => {
    const intruder = await env.signer();
    const ix = await getInitializeInstructionAsync({
      admin: intruder,
      programData: await findProgramDataAddress(),
      verifier: intruder.address,
    });
    expect(errorOf(await env.send(intruder, ix))).toBe(UNAUTHORIZED);
  });

  it("can only run once", async () => {
    await env.initialize();
    const ix = await getInitializeInstructionAsync({
      admin: env.admin,
      programData: await findProgramDataAddress(),
      verifier: env.verifier.address,
    });
    expect(errorOf(await env.send(env.admin, ix))).not.toBe("ok");
  });
});

describe("with a config", () => {
  beforeEach(async () => {
    await env.initialize();
  });

  describe("update_config", () => {
    it("lets the admin rotate the verifier key", async () => {
      const next = await generateKeyPairSigner();
      await env.sendOk(env.admin, await getUpdateConfigInstructionAsync({ admin: env.admin, newAdmin: null, newVerifier: next.address }));
      expect(env.account(await env.config(), (d) => getConfigDecoder().decode(d))!.verifier).toBe(next.address);
    });

    it("rejects non-admins", async () => {
      const intruder = await env.signer();
      const ix = await getUpdateConfigInstructionAsync({ admin: intruder, newAdmin: intruder.address, newVerifier: null });
      expect(errorOf(await env.send(intruder, ix))).toBe(UNAUTHORIZED);
    });
  });

  describe("manufacturers", () => {
    it("are created active by the admin", async () => {
      const m = await env.manufacturer("Acme Sneakers");
      const data = env.account(m.address, (d) => getManufacturerDecoder().decode(d))!;
      expect(data).toMatchObject({ authority: m.authority.address, name: "Acme Sneakers", active: true, tagCount: 0n });
    });

    it("can't be created by anyone else", async () => {
      const intruder = await env.signer();
      const ix = await getCreateManufacturerInstructionAsync({ admin: intruder, authority: intruder.address, name: "Fake Co" });
      expect(errorOf(await env.send(intruder, ix))).toBe(UNAUTHORIZED);
    });

    it.each([
      ["empty", ""],
      ["over 64 bytes", "x".repeat(65)],
    ])("reject a name that is %s", async (_, name) => {
      const authority = await generateKeyPairSigner();
      const ix = await getCreateManufacturerInstructionAsync({ admin: env.admin, authority: authority.address, name });
      expect(errorOf(await env.send(env.admin, ix))).toBe(INVALID_NAME);
    });

    it("can't register tags while suspended, and can again once reinstated", async () => {
      const m = await env.manufacturer();
      const setActive = async (active: boolean) =>
        env.send(env.admin, await getSetManufacturerActiveInstructionAsync({ admin: env.admin, manufacturer: m.address, active }));

      expect(errorOf(await setActive(false))).toBe("ok");
      expect(errorOf(await setActive(false))).toBe(NO_CHANGE);
      const ix = await getRegisterTagInstructionAsync({ authority: m.authority, uid: randomUid(), metadataHash: new Uint8Array(32) });
      expect(errorOf(await env.send(m.authority, ix))).toBe(MANUFACTURER_SUSPENDED);

      await setActive(true);
      await env.registerTag(m.authority);
    });
  });

  describe("register_tag", () => {
    it("records the tag as active and unowned", async () => {
      const m = await env.manufacturer();
      const t = await env.registerTag(m.authority);
      const tag = tagOf(t.address);
      expect(Buffer.from(tag.uid).equals(Buffer.from(t.uid))).toBe(true);
      expect(tag.manufacturer).toBe(m.address);
      expect(isNone(tag.owner)).toBe(true);
      expect(tag.status).toBe(TagStatus.Active);
      expect(env.account(m.address, (d) => getManufacturerDecoder().decode(d))!.tagCount).toBe(1n);
    });

    it("can't register the same UID twice, even from another manufacturer", async () => {
      const a = await env.manufacturer("A");
      const b = await env.manufacturer("B");
      const { uid } = await env.registerTag(a.authority);
      const ix = await getRegisterTagInstructionAsync({ authority: b.authority, uid, metadataHash: new Uint8Array(32) });
      expect(errorOf(await env.send(b.authority, ix))).not.toBe("ok");
    });

    it("can't register under another manufacturer's account", async () => {
      const victim = await env.manufacturer("Victim");
      const intruder = await env.signer();
      const ix = await getRegisterTagInstructionAsync({
        manufacturer: victim.address,
        authority: intruder,
        uid: randomUid(),
        metadataHash: new Uint8Array(32),
      });
      expect(errorOf(await env.send(intruder, ix))).not.toBe("ok");
    });
  });

  describe("with a registered tag", () => {
    let m: Awaited<ReturnType<TestEnv["manufacturer"]>>;
    let t: Awaited<ReturnType<TestEnv["registerTag"]>>;
    let buyer: KeyPairSigner;

    beforeEach(async () => {
      m = await env.manufacturer();
      t = await env.registerTag(m.authority);
      buyer = await generateKeyPairSigner(); // no SOL on purpose
    });

    const revoke = () =>
      env.send(m.authority, getRevokeTagInstruction({ manufacturer: m.address, authority: m.authority, tag: t.address }));
    const setStolen = (signer: KeyPairSigner, stolen: boolean) =>
      env.send(signer, getSetStolenInstruction({ signer, tag: t.address, manufacturer: m.address, stolen }));
    const transfer = (owner: KeyPairSigner, newOwner: KeyPairSigner) =>
      env.send(env.verifier, getTransferTagInstruction({ owner, tag: t.address, newOwner: newOwner.address }));

    describe("metadata and revocation", () => {
      it("lets the manufacturer update the metadata hash", async () => {
        const hash = new Uint8Array(32).fill(9);
        await env.sendOk(m.authority, getUpdateTagMetadataInstruction({ manufacturer: m.address, authority: m.authority, tag: t.address, metadataHash: hash }));
        expect(Buffer.from(tagOf(t.address).metadataHash).equals(Buffer.from(hash))).toBe(true);
      });

      it("doesn't let another manufacturer touch the tag", async () => {
        const other = await env.manufacturer("Other");
        const ix = getRevokeTagInstruction({ manufacturer: other.address, authority: other.authority, tag: t.address });
        expect(errorOf(await env.send(other.authority, ix))).toBe(UNAUTHORIZED);
      });

      it("revokes permanently", async () => {
        expect(errorOf(await revoke())).toBe("ok");
        expect(tagOf(t.address).status).toBe(TagStatus.Revoked);
        expect(errorOf(await revoke())).toBe(NO_CHANGE);
        expect(errorOf(await setStolen(m.authority, true))).toBe(TAG_REVOKED);
        expect(errorOf(await claim(t.address, buyer, 1))).toBe(TAG_NOT_ACTIVE);
      });
    });

    describe("claim_tag", () => {
      it("gives the tag to the buyer when the verifier co-signs", async () => {
        expect(errorOf(await claim(t.address, buyer, 5))).toBe("ok");
        const tag = tagOf(t.address);
        expect(isSome(tag.owner) && tag.owner.value).toBe(buyer.address);
        expect(tag.lastCounter).toBe(5);
      });

      it("rejects a co-signer that isn't the configured verifier", async () => {
        const fake = await env.signer();
        expect(errorOf(await claim(t.address, buyer, 1, fake))).toBe(UNAUTHORIZED);
      });

      it("rejects a counter that isn't newer than the last one", async () => {
        expect(errorOf(await claim(t.address, buyer, 0))).toBe(STALE_COUNTER);
      });

      it("only works once", async () => {
        await claim(t.address, buyer, 1);
        expect(errorOf(await claim(t.address, await generateKeyPairSigner(), 2))).toBe(TAG_ALREADY_CLAIMED);
      });

      it("can't claim a tag reported stolen before sale", async () => {
        expect(errorOf(await setStolen(m.authority, true))).toBe("ok");
        expect(errorOf(await claim(t.address, buyer, 1))).toBe(TAG_NOT_ACTIVE);
      });
    });

    describe("transfer_tag", () => {
      it("passes ownership along a chain of owners", async () => {
        const second = await generateKeyPairSigner();
        const third = await generateKeyPairSigner();
        await claim(t.address, buyer, 1);
        expect(errorOf(await transfer(buyer, second))).toBe("ok");
        expect(errorOf(await transfer(buyer, third))).toBe(UNAUTHORIZED);
        expect(errorOf(await transfer(second, third))).toBe("ok");
        const tag = tagOf(t.address);
        expect(isSome(tag.owner) && tag.owner.value).toBe(third.address);
        expect(tag.transferCount).toBe(2);
      });

      it("needs an owner first", async () => {
        expect(errorOf(await transfer(buyer, await generateKeyPairSigner()))).toBe(TAG_NOT_CLAIMED);
      });

      it("rejects transferring to yourself", async () => {
        await claim(t.address, buyer, 1);
        expect(errorOf(await transfer(buyer, buyer))).toBe(SAME_OWNER);
      });

      it("blocks stolen tags", async () => {
        await claim(t.address, buyer, 1);
        env.fund(buyer.address);
        await setStolen(buyer, true);
        expect(errorOf(await transfer(buyer, await generateKeyPairSigner()))).toBe(TAG_NOT_ACTIVE);
      });
    });

    describe("set_stolen", () => {
      it("is the manufacturer's call before sale", async () => {
        const stranger = await env.signer();
        expect(errorOf(await setStolen(stranger, true))).toBe(UNAUTHORIZED);
        expect(errorOf(await setStolen(m.authority, true))).toBe("ok");
        expect(tagOf(t.address).status).toBe(TagStatus.Stolen);
      });

      it("is the owner's call after sale", async () => {
        await claim(t.address, buyer, 1);
        env.fund(buyer.address);
        expect(errorOf(await setStolen(m.authority, true))).toBe(UNAUTHORIZED);
        expect(errorOf(await setStolen(buyer, true))).toBe("ok");
        expect(errorOf(await setStolen(buyer, true))).toBe(NO_CHANGE);
        expect(errorOf(await setStolen(buyer, false))).toBe("ok");
        expect(tagOf(t.address).status).toBe(TagStatus.Active);
      });
    });
  });
});
