import {
  type Blockhash,
  createTransactionMessage,
  generateKeyPairSigner,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
} from "@solana/kit";
import { describe, expect, it } from "vitest";
import { isTransient, rpcTransport, withRetry } from "@/server/solana/transport";

const rateLimited = () => Object.assign(new Error("HTTP error (429): Too Many Requests"), { context: { statusCode: 429 } });
const noPause = async () => {};

describe("withRetry", () => {
  it("rides out rate limits", async () => {
    let calls = 0;
    const value = await withRetry(async () => {
      if (++calls < 3) throw rateLimited();
      return "ok";
    }, noPause);
    expect(value).toBe("ok");
    expect(calls).toBe(3);
  });

  it("gives up on a real error at once", async () => {
    let calls = 0;
    await expect(
      withRetry(async () => {
        calls++;
        throw new Error("custom program error: 0x1772");
      }, noPause),
    ).rejects.toThrow("0x1772");
    expect(calls).toBe(1);
  });

  it("stops after six tries", async () => {
    let calls = 0;
    await expect(withRetry(async () => { calls++; throw rateLimited(); }, noPause)).rejects.toThrow("429");
    expect(calls).toBe(6);
  });

  it("tells busy from broken", () => {
    expect(isTransient(rateLimited())).toBe(true);
    expect(isTransient(new TypeError("fetch failed"))).toBe(true);
    expect(isTransient(new Error("Transaction failed: {\"InstructionError\":[0,{\"Custom\":6002}]}"))).toBe(false);
  });
});

describe("rpcTransport.send", () => {
  it("resends through a rate limit and polls until confirmed", async () => {
    let sends = 0, polls = 0;
    const reply = <T>(fn: () => T) => ({ send: async () => fn() });
    const rpc = {
      sendTransaction: () => reply(() => { if (++sends === 1) throw rateLimited(); return "sig"; }),
      getSignatureStatuses: () => reply(() => {
        polls++;
        if (polls === 1) throw rateLimited();
        return { value: [polls < 3 ? null : { err: null, confirmationStatus: "confirmed" }] };
      }),
    };
    const payer = await generateKeyPairSigner();
    const tx = await pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(payer, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash({ blockhash: "11111111111111111111111111111111" as Blockhash, lastValidBlockHeight: 1n }, m),
      signTransactionMessageWithSigners,
    );
    const transport = rpcTransport("http://unused", rpc as never, noPause);
    await expect(transport.send(tx)).resolves.toBeTypeOf("string");
    expect(sends).toBe(2);
    expect(polls).toBe(3);
  });
});
