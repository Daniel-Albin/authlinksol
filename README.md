# AuthLink

Tap-to-verify product authentication with NFC tags and Solana.

Each product carries an NXP NTAG 424 DNA tag. On every tap the tag produces a URL containing its
encrypted UID, a read counter and a MAC made with a key that never leaves the tag. AuthLink checks
the MAC, rejects counters it has already seen (so copied URLs don't work) and looks up the
product's record on Solana.

> Work in progress. See [ROADMAP.md](ROADMAP.md) for the plan and status.

## Layout

| Path | What it is |
| --- | --- |
| `packages/sdm` | NTAG 424 DNA SUN message verification, per-tag key diversification and a virtual tag simulator |
| `programs/` | Solana program (Anchor). Being rewritten in phase 3. |

## Develop

Requires Node 22+.

```bash
npm install
npm test          # runs the published NXP / RFC test vectors and the simulator tests
npm run typecheck
```

### Simulate a tap

```ts
import { randomBytes } from "node:crypto";
import { VirtualTag, randomUid, deriveTagKey, verifySunMessage, parseSunParams } from "@authlink/sdm";

const metaReadKey = randomBytes(16); // shared across a manufacturer's tags
const masterKey = randomBytes(16);   // per-tag MAC keys are derived from this
const uid = randomUid();

const tag = new VirtualTag(uid, { metaReadKey, fileReadKey: deriveTagKey(masterKey, uid, 2) });
const url = new URL(tag.tap("https://authlink.example/t/acme"));

const { counter } = verifySunMessage({
  ...parseSunParams({ e: url.searchParams.get("e"), c: url.searchParams.get("c") }),
  metaReadKey,
  fileReadKey: (uid) => deriveTagKey(masterKey, uid, 2),
});
```

## Background

AuthLink started as a Hofstra senior capstone (2024–25).
