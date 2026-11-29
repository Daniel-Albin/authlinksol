import { createHash } from "node:crypto";

export type SealTone = "genuine" | "caution" | "danger";

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/**
 * One guilloché rosette (a hypotrochoid, the curve banknote engravers use). The shape comes
 * from three bytes of the seed, so every tag gets its own seal.
 */
function rosette(seed: Uint8Array, at: number, radius: number): string {
  const R = 60 + (seed[at]! % 37);
  let r = 7 + (seed[at + 1]! % 17);
  while (gcd(R, r) !== 1) r += 1; // co-prime: R petals, closes after r turns
  const d = r * (0.55 + (seed[at + 2]! / 255) * 0.9);
  const k = (R - r) / r;
  const scale = radius / (R - r + d);
  const steps = R * 14;
  let path = "";
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * 2 * Math.PI * r;
    const x = ((R - r) * Math.cos(t) + d * Math.cos(k * t)) * scale;
    const y = ((R - r) * Math.sin(t) - d * Math.sin(k * t)) * scale;
    path += `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return path;
}

const glyphs: Record<SealTone, React.ReactNode> = {
  genuine: <path d="M-13 1 -3.5 10.5 14 -9" />,
  caution: (
    <>
      <path d="M0 -15V3" />
      <circle cy="12.5" r="1" />
    </>
  ),
  danger: <path d="M-11 -11 11 11M11 -11-11 11" />,
};

export function Seal({ seed, tone, className }: { seed: string; tone: SealTone; className?: string }) {
  const h = createHash("sha256").update(seed).digest();
  return (
    <svg viewBox="-110 -110 220 220" aria-hidden="true" className={className} style={{ color: `var(--${tone})` }}>
      <g fill="none" stroke="currentColor">
        <circle r="107" strokeWidth="0.6" />
        <circle r="102" strokeWidth="2.4" />
        <path d={rosette(h, 0, 97)} strokeWidth="0.45" />
        <path d={rosette(h, 3, 90)} strokeWidth="0.45" opacity="0.5" />
        <path d={rosette(h, 6, 60)} strokeWidth="0.5" />
      </g>
      <circle r="37" fill="currentColor" />
      <circle r="32" fill="none" stroke="var(--paper)" strokeWidth="0.8" />
      <g fill="none" stroke="var(--paper)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
        {glyphs[tone]}
      </g>
    </svg>
  );
}
