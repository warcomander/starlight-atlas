// STARLIGHT ATLAS II — Chart the Void Sector.
// Entrypoint for the make.fun grader (program/v1): copy the game and its
// screenshots into the output directory and write the dossier the judge reads.
//
// What this program does, in order:
//   1. Finds its own repository (the directory holding this file) and refuses
//      to run when game/index.html is missing — a fail-fast check, so a bad
//      snapshot fails here instead of handing the grader an empty dossier.
//   2. Copies game/ and screenshots/ into the output directory, file by file,
//      refusing symlinks (the gate only accepts plain files).
//   3. Writes /output/dossier.json with buildDossier from the kit's
//      vendor/makefun-game.ts, byte for byte what the scorer recomputes.
//
// Deterministic by construction: no wall clock, no unseeded random, no
// network, no environment read except MAKEFUN_OUTPUT_DIR (which only names
// the output directory outside the grader). Two runs write identical bytes.
import { buildDossier } from './vendor/makefun-game.ts';
import {
  chmodSync, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const GAME_DIR = join(REPO_ROOT, 'game');
const SHOTS_DIR = join(REPO_ROOT, 'screenshots');

function fail(message: string): never {
  throw new Error(`main.ts: ${message}`);
}

/** Copy a directory tree of plain files only; symlinks are refused. */
function copyTree(src: string, dest: string): void {
  for (const entry of readdirSync(src, { withFileTypes: true })) {
    const from = join(src, entry.name);
    const to = join(dest, entry.name);
    const st = lstatSync(from);
    if (st.isSymbolicLink()) fail(`refusing symlink ${from}`);
    if (entry.isDirectory()) {
      mkdirSync(to, { recursive: true });
      copyTree(from, to);
    } else if (entry.isFile()) {
      cpSync(from, to);
    } else {
      fail(`refusing special file ${from}`);
    }
  }
}

/** Set every file under `dir` (not `dir` itself) to 0644 and every directory to 0755. */
function normalizeModes(dir: string): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) {
      normalizeModes(p);
      chmodSync(p, 0o755);
    } else if (entry.isFile()) {
      chmodSync(p, 0o644);
    } else {
      fail(`refusing special file ${p}`);
    }
  }
}

function main(): void {
  // Fail fast: the game page is the one file the entry cannot do without.
  const indexHtml = join(GAME_DIR, 'index.html');
  if (!existsSync(indexHtml) || !statSync(indexHtml).isFile()) {
    fail('game/index.html is missing: the entry is not a playable game');
  }
  if (!existsSync(SHOTS_DIR) || !statSync(SHOTS_DIR).isDirectory()) {
    fail('screenshots/ is missing: the entry needs 3 or 4 captures of its game');
  }

  // The grader runs this program as an unprivileged user with /output a
  // root-owned mount point: /output itself can never be removed, renamed or
  // chmodded (that fails EACCES/EPERM and exits 1). It starts empty, so
  // clearing means removing only the entries inside it — never the directory.
  mkdirSync(OUTPUT_DIR, { recursive: true });
  for (const entry of readdirSync(OUTPUT_DIR)) {
    rmSync(join(OUTPUT_DIR, entry), { recursive: true, force: true });
  }
  mkdirSync(join(OUTPUT_DIR, 'game'), { recursive: true });
  mkdirSync(join(OUTPUT_DIR, 'screenshots'), { recursive: true });
  copyTree(GAME_DIR, join(OUTPUT_DIR, 'game'));
  copyTree(SHOTS_DIR, join(OUTPUT_DIR, 'screenshots'));
  // Files copied out of the read-only repo keep mode 0444 and directories
  // 0555; the grader requires files readable by any user (0644) and
  // directories readable and enterable (0755), so normalize both.
  normalizeModes(OUTPUT_DIR);

  // The dossier is what the judge reads: the game's sources plus the
  // screenshots, capped exactly where the bounty caps them.
  const dossier = buildDossier(resolve(OUTPUT_DIR), {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossier);
  // A fresh write takes the process umask (0660 under umask 027): the grader
  // reads /output as another user, so pin the dossier to 0644 explicitly.
  chmodSync(join(OUTPUT_DIR, 'dossier.json'), 0o644);
  console.log(`wrote ${join(OUTPUT_DIR, 'dossier.json')} (${dossier.length} bytes)`);
}

main();
