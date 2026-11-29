// Regenerates the typed client from the program's IDL. Run after `anchor build`:
//   npm run program:build   (from the repo root; builds in Docker, then runs this)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { rootNodeFromAnchor } from "@codama/nodes-from-anchor";
import { renderVisitor } from "@codama/renderers-js";
import { createFromRoot } from "codama";

const pkg = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const idl = JSON.parse(readFileSync(resolve(pkg, "../../target/idl/authlink.json"), "utf8"));

// Keep a copy of the IDL in git: the web app needs it, and CI/Vercel can't run the Docker build.
mkdirSync(resolve(pkg, "idl"), { recursive: true });
writeFileSync(resolve(pkg, "idl/authlink.json"), JSON.stringify(idl, null, 2) + "\n");

await createFromRoot(rootNodeFromAnchor(idl)).accept(renderVisitor(pkg));
console.log("Generated packages/client/src/generated from target/idl/authlink.json");
