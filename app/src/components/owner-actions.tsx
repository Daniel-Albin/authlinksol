"use client";
import { useActionState } from "react";
import { stolenAction, transferAction } from "@/app/owned/actions";
import { inputClass, SubmitButton } from "./dashboard-client";

export function StolenButton({ tagId, stolen }: { tagId: string; stolen: boolean }) {
  const [state, action] = useActionState(stolenAction, undefined);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="tagId" value={tagId} />
      <input type="hidden" name="stolen" value={String(!stolen)} />
      <div>
        <SubmitButton variant="secondary" pending="Saving on Solana…">
          {stolen ? "It’s back with me" : "Report stolen"}
        </SubmitButton>
      </div>
      {state?.error && <p className="text-sm text-danger">{state.error}</p>}
    </form>
  );
}

export function TransferForm({ tagId }: { tagId: string }) {
  const [state, action] = useActionState(transferAction, undefined);
  return (
    <form action={action} noValidate className="grid gap-3 sm:grid-cols-[minmax(0,18rem)_auto] sm:items-start">
      <input type="hidden" name="tagId" value={tagId} />
      <div className="grid gap-2">
        <label htmlFor={`email-${tagId}`} className="text-sm font-medium text-ink-soft">
          New owner&rsquo;s email
        </label>
        <input id={`email-${tagId}`} name="email" type="email" autoComplete="off" inputMode="email" className={inputClass} aria-invalid={!!state?.error} />
      </div>
      <div className="sm:pt-7">
        <SubmitButton pending="Transferring on Solana…">Transfer</SubmitButton>
      </div>
      {state?.error && <p className="text-sm text-danger sm:col-span-2">{state.error}</p>}
    </form>
  );
}
