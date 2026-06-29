import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL(".", import.meta.url)), "..");
const dist = resolve(root, "dist");

/** Root GLBs referenced by app.js — also live in public/ for Vite copy. */
const ROOT_ASSETS = [
  "model-light.glb",
  "player_worker_orange_vest.glb",
];

mkdirSync(dist, { recursive: true });

let copied = 0;
for (const name of ROOT_ASSETS) {
  const fromPublic = resolve(root, "public", name);
  const fromRoot = resolve(root, name);
  const src = existsSync(fromPublic) ? fromPublic : fromRoot;
  const dest = resolve(dist, name);
  if (!existsSync(src)) {
    console.warn(`[deploy] missing ${name} — skip`);
    continue;
  }
  copyFileSync(src, dest);
  copied += 1;
  console.log(`[netlify] copied ${name} -> dist/`);
}

if (copied === 0) {
  console.error("[netlify] No model/player GLB copied. Add model-light.glb and player_worker_orange_vest.glb to repo root.");
  process.exit(1);
}

console.log(`[netlify] ${copied} root asset(s) ready in dist/`);
