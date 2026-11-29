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
| `programs/authlink` | Solana program (Anchor 1.0): manufacturers, tags, claims, transfers, stolen/revoked status |
| `packages/client` | Typed TypeScript client for the program, generated from its IDL with Codama, plus LiteSVM tests |
| `app` | Next.js web app: verify pages, manufacturer dashboard, auth, Postgres (Drizzle) |
| `scripts/in-docker.sh` | Runs `anchor` / `solana` inside the official Anchor Docker image |

## Develop

Requires Node 22+ and Docker (the program builds inside the official Anchor image, so no local Rust or Solana install is needed).

```bash
npm install
npm run program:build   # compile the program in Docker, then regenerate the TypeScript client
npm test                # tag crypto vectors + program tests (LiteSVM, runs in-process)
npm run typecheck
```

### Run the web app

```bash
docker compose up -d                 # local Postgres
npm run setup:env -w @authlink/app   # writes app/.env.local with random dev secrets
npm run db:migrate -w @authlink/app
npm run dev                          # http://localhost:3001
npm run demo -w @authlink/app        # seed demo data and print tap URLs to open
```

The first program build takes a couple of minutes on Apple Silicon (the image is x86 and runs under emulation); later builds are cached.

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
