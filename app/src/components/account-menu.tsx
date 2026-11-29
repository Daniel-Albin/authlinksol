"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SignOut } from "./dashboard-client";

/** The signed-in person's menu: who they are, where their brand lives, and sign out. */
export function AccountMenu({ name, email, hasBrand }: { name: string; email: string; hasBrand: boolean }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-label="Account"
        onClick={() => setOpen((o) => !o)}
        className="grid size-9 place-items-center rounded-full bg-surface-2 text-sm font-medium text-ink transition-colors hover:bg-[#232b3d]"
      >
        {(name || email).trim().charAt(0).toUpperCase()}
      </button>
      {open && (
        <div className="absolute right-0 z-20 mt-2 w-64 rounded-xl border border-line bg-surface p-2 shadow-[0_12px_32px_-8px_rgb(0_0_0/0.6)]">
          <div className="px-3 py-2">
            <p className="truncate text-[15px]">{name}</p>
            <p className="truncate text-sm text-muted">{email}</p>
          </div>
          <div className="my-1 border-t border-line" />
          <Link href="/owned" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 text-[15px] text-ink-soft hover:bg-surface-2 hover:text-ink">
            Your products
          </Link>
          <Link href="/dashboard" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 text-[15px] text-ink-soft hover:bg-surface-2 hover:text-ink">
            {hasBrand ? "Brand dashboard" : "Set up a brand"}
          </Link>
          <div className="px-3 py-2">
            <SignOut />
          </div>
        </div>
      )}
    </div>
  );
}
