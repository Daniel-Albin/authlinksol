"use client";
import { useActionState } from "react";
import { claimAction } from "@/app/scan/actions";
import { SubmitButton } from "./dashboard-client";

export function ClaimButton({ scanId }: { scanId: string }) {
  const [state, action] = useActionState(claimAction, undefined);
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="scanId" value={scanId} />
      <div>
        <SubmitButton pending="Claiming on Solana…">Claim this product</SubmitButton>
      </div>
      {state?.error && <p className="text-[15px] text-danger">{state.error}</p>}
    </form>
  );
}
