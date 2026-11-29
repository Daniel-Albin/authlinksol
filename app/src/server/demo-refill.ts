import "server-only";
import { after } from "next/server";
import { topUpDemoTags } from "./demo";
import { chainDeps } from "./solana";

/**
 * Once the response is sent, makes sure the demo still has unclaimed tags ready (see topUpDemoTags).
 * Cheap when it does: one count. Never throws into the request; a refill that fails is retried by the
 * next one. Call it from a route handler or a server action.
 */
export function refillDemoAfterResponse() {
  after(async () => {
    try {
      const deps = await chainDeps();
      if (deps) await topUpDemoTags(deps);
    } catch (e) {
      console.error("Demo refill failed:", e instanceof Error ? e.message : e);
    }
  });
}
