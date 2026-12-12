// PRISM TIDE — The Chromatic Labyrinth: make.fun entry program (Node 22,
// standard library only, nothing to install).
//
// The playable game is the static site under game/ (index.html plus plain ES
// modules, no build step, no network). This program hands it in: it copies
// game/ and screenshots/ next to itself into the output directory and writes
// dossier.json there with the vendored make.fun library, under the same caps
// the bounty scorer applies, so a refusal here is a refusal there.
//
// Local run:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it:    node serve.ts   (then open the printed local address)

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this bounty: dossier text budget, at most four
// screenshots of 256 KiB each, and the game/ tree limits.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyIntoOutput(name: string): void {
  const source = join(here, name);
  if (!existsSync(source)) {
    throw new Error(`main.ts: ${name}/ is missing beside main.ts, so there is nothing to hand in`);
  }
  cpSync(source, join(outputDir, name), { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
copyIntoOutput('game');
copyIntoOutput('screenshots');

try {
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`PRISM TIDE handed in: game/ + screenshots/ copied, dossier.json written (${dossier.length} bytes)`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: buildDossier refused this entry (${err.limit ?? 'rule'}): ${err.message}`);
    console.error('Fix the named file, then run again locally before submitting.');
    process.exitCode = 1;
  } else {
    throw err;
  }
}
