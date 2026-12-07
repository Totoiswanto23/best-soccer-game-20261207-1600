// Harbor Derby — the entry program (Node 22, standard library only). The game is
// this directory's game/ folder: plain static files a desktop browser loads offline
// (game/index.html and its ES modules, no library, no network request). This program
// hands it in: it copies game/ and screenshots/ from beside this file to /output and
// writes /output/dossier.json, the summary the judge reads, with the vendored make.fun
// library.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// NOTE: never delete the output directory itself — the grader owns it. This program
// only ever clears what it is about to replace inside it (game/, screenshots/ and
// dossier.json), so a stale file from an earlier run cannot leak into the entry.
function clearInside(dir, names) {
  for (const name of names) {
    try {
      const target = join(dir, name);
      if (existsSync(target)) rmSync(target, { recursive: true, force: true });
    } catch {
      // A missing entry is already clear.
    }
  }
}

mkdirSync(out, { recursive: true });
clearInside(out, ['game', 'screenshots', 'dossier.json']);
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps: only text_max_bytes shapes the bytes; the others refuse an entry
// the scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993
// files in game/ or 48 MiB of game files in all, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** A quick local pre-flight: the checks buildDossier would refuse on, in plain words. */
function preflight(dir: string): string[] {
  const problems: string[] = [];
  const gameDir = join(dir, 'game');
  let entries = 0;
  let bytes = 0;
  const walk = (path: string) => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const full = join(path, entry.name);
      entries += 1;
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) bytes += statSync(full).size;
      else problems.push(`dossier: game/${full.slice(gameDir.length + 1)} is not a plain file`);
    }
  };
  try {
    walk(gameDir);
  } catch {
    problems.push('dossier: game/ is missing or not a directory');
  }
  if (entries > 993) problems.push(`dossier cap: game/ has ${entries} files and directories (max 993)`);
  if (bytes > 50331648) problems.push(`dossier cap: game/ is ${bytes} bytes (max 50331648)`);
  try {
    const indexBytes = statSync(join(gameDir, 'index.html')).size;
    if (indexBytes > 1048576) problems.push(`dossier cap: game/index.html is ${indexBytes} bytes (max 1048576)`);
  } catch {
    problems.push('dossier: game/index.html is missing');
  }
  const shotsDir = join(dir, 'screenshots');
  try {
    const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
    if (shots.length === 0) problems.push('dossier: screenshots/ holds no image');
    if (shots.length > 4) problems.push(`dossier cap: screenshots/ has ${shots.length} files (max 4)`);
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) problems.push(`dossier: screenshots/${name} has a bad name`);
      if (statSync(join(shotsDir, name)).size > 262144) problems.push(`dossier cap: screenshots/${name} is over 256 KiB`);
    }
  } catch {
    problems.push('dossier: screenshots/ is missing or not a directory');
  }
  return problems;
}

const found = preflight(out);
if (found.length > 0) {
  console.error('main.ts: no dossier.json written: pre-flight found problems:');
  for (const line of found) console.error(`  ${line}`);
  process.exitCode = 1;
} else {
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  }
}
