# AuthLink roadmap

AuthLink proves a physical product is genuine. Each product carries an NXP NTAG 424 DNA tag that
signs every tap with a secret key and a counter that only goes up. The server checks the
signature and the counter, then shows the product's public record on Solana: who made it, who
owns it now, and whether it's been reported stolen.

## Decisions

| Topic | Decision |
| --- | --- |
| Scope | Full product: multiple manufacturers, accounts, ownership transfer, analytics, fraud signals |
| Backend | TypeScript in Next.js (route handlers + server actions). The old Flask verifier is gone. |
| Frontend | Fresh Next.js app in `app/`. Not ported from the capstone team's dashboard. |
| Tags | Simulated (`VirtualTag`) until real NTAG 424 DNA tags are bought. Same URLs and crypto as real tags. |
| Local DB | Postgres in Docker |
| Chain | Solana devnet, Anchor 1.0 program, built in Docker (`scripts/in-docker.sh`) |
| Solana JS | `@solana/kit` everywhere, with a Codama-generated client. Tests run the compiled program in LiteSVM. |

## Phases

- [x] **1. Clean up.** Removed the committed Python venv, broken tests, duplicate lockfiles and the Flask backend. Set up an npm workspace.
- [x] **2. Tag crypto (`packages/sdm`).** SUN message decryption and MAC check per NXP AN12196, AN10922 per-tag key diversification and a virtual tag simulator. Tested against the RFC 4493, AN12196 and AN10922 published values.
- [ ] **3. Solana program (`programs/authlink`).**
  - [x] Config with an admin and a verifier key. Only the upgrade authority can initialize, so the deploy can't be front-run.
  - [x] Manufacturer accounts the admin creates, suspends and reinstates
  - [x] Tag accounts (PDA from the UID) that only an active manufacturer can create; a UID can be registered once, ever
  - [x] First claim needs the verifier to co-sign after checking a fresh tap, and a counter newer than the last claim. Later transfers need the current owner.
  - [x] Status: active / stolen (owner, or manufacturer before sale) / revoked (manufacturer, permanent), with events for every change
  - [x] Typed client generated from the IDL (Codama, `@solana/kit`) and 28 LiteSVM tests, including a tap-to-claim test through `@authlink/sdm`
  - [ ] Deploy to devnet. Initialize once the web app's verifier key exists (phase 4).
- [x] **4. Web app foundation (`app/`).** Next.js 16 (App Router, Cache Components), Postgres in Docker + Drizzle migrations, Better Auth email/password sign-in with admin and organization plugins (each manufacturer is an organization). Secrets validated from env. A vault seals keys at rest with AES-256-GCM, with each value bound to its row so it can't be swapped. Schema for manufacturers, products, tags, scans and buyer wallets.
- [x] **5. Verify flow.**
  - `/t/[manufacturer]?e=…&c=…` is a route handler. It verifies once, records the scan, and redirects to `/scan/[id]`, so refreshing or sharing the result can't replay the tap.
  - Replay protection is one conditional UPDATE (`last_counter < new`), so racing requests can't both pass (tested with 8 concurrent copies of one URL).
  - Scans are logged with result, counter, country/city from Vercel's headers, and a salted IP hash (never the IP itself).
  - The result page shows a verdict (genuine / copied link / not recognized / revoked / stolen / not verified), the product, the Solana record, and tag history. Its seal is a guilloché rosette generated from the tag's UID, so every tag gets its own.
  - `npm run demo -w @authlink/app` seeds a demo manufacturer and prints fresh tap URLs from virtual tags.
  - The Solana record shows "not published yet" until tags are registered on-chain (phase 6).
- [ ] **6. Manufacturer dashboard.**
  - [x] Brand setup on first sign-in (organization + owner + manufacturer keys in one transaction), its permanent tag address
  - [x] Products: list, add, details; tags added in batches with continuing serials
  - [x] Tags: list and detail with every tap, Test a tap (the real check on the virtual tag), Report stolen / clear, Revoke (inline confirm, permanent)
  - [x] Overview: a sentence for the week (genuine taps, copied links caught, failed checks) and recent taps
  - [x] Every read and action scoped to the signed-in user's brand (tested)
  - [x] Publish brand and tags on Solana from the dashboard (AuthLink pays; tested against the program in LiteSVM; live once devnet is deployed)
- [ ] **7. Ownership and resale.**
  - [x] A genuine tap leaves a signed, 10-minute, httpOnly cookie in that browser: proof it holds the product
  - [x] Claim from the result page: sign in with email, AuthLink creates a wallet for you (key sealed in the vault), the verifier co-signs `claim_tag` with the tap's counter, and you're the owner on Solana
  - [x] "You" as the owner on your own result page; sign-in returns you to the product
  - [ ] Your own wallet instead of the AuthLink-held one (wallet signs in the browser)
  - [x] Owners: "Your products" lists what you own; transfer to another account by email; report stolen and clear it (all on Solana, tested in LiteSVM)
  - [x] Brands' stolen and revoke actions sign on Solana once a tag is published; after a sale, theft is the owner's to report
- [ ] **8. Fraud signals.**
  - [x] "Needs attention this week" on the overview: copied links, failed checks and taps on stolen or revoked tags, grouped by tag with the countries they came from
  - Skipped on purpose: impossible-travel alerts. With signed taps a clone can't pass at all and copies are already caught by the counter, so "tapped in two countries" would mostly flag innocent cases.
  - [ ] Email the brand when something needs attention
- [ ] **9. Ship.** Deploy (Vercel + hosted Postgres + devnet), CI, architecture diagram, demo seed data, update the portfolio entry.

## Custody

- **Manufacturers:** sign in with email and password. AuthLink holds a Solana key for each manufacturer, encrypted at rest, and pays their fees.
- **Buyers:** either sign in with email (AuthLink holds a key for them, which they can export later) or connect their own Solana wallet.
- **The program doesn't care.** A manufacturer authority or owner is just a public key, so a manufacturer can switch to their own wallet later without changing the program.

## Open questions

- **Where do product details live?** Probably name, images and specs off-chain in Postgres, with a hash on-chain so edits can be detected.
