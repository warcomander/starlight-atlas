// STARLIGHT ATLAS II — entry verification.
// Checks the entry the way the grader will: main.ts runs twice and writes
// byte-identical dossiers, the dossier fits its cap, the game fits its
// caps, and no simulation file touches the network or the wall clock.
// Usage: node verify-entry.mjs  (exit 0 only when every check passes)
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync, readdirSync, readFileSync, statSync, mkdirSync, rmSync,
} from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = dirname(fileURLToPath(import.meta.url));
const GAME_DIR = join(ROOT, 'game');
const SHOTS_DIR = join(ROOT, 'screenshots');
const OUT_A = '/tmp/atlas2-verify-a';
const OUT_B = '/tmp/atlas2-verify-b';

let passed = 0;
let failed = 0;
function check(name, ok, detail = '') {
  if (ok) {
    passed += 1;
    console.log(`  PASS ${name}`);
  } else {
    failed += 1;
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

function jpegSize(buf) {
  // Walk JPEG markers to the first SOFn frame header for width/height.
  let i = 2;
  while (i < buf.length - 1) {
    if (buf[i] !== 0xff) { i += 1; continue; }
    const marker = buf[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    const len = buf.readUInt16BE(i + 2);
    i += 2 + len;
  }
  return null;
}

function listFiles(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) listFiles(p, out);
    else if (e.isFile()) out.push(p);
  }
  return out;
}

function runMain(outDir) {
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  execSync(`node --experimental-strip-types main.ts`, {
    cwd: ROOT,
    env: { ...process.env, MAKEFUN_OUTPUT_DIR: outDir },
    stdio: 'pipe',
    timeout: 30000,
  });
  return readFileSync(join(outDir, 'dossier.json'));
}

console.log('verify-entry: STARLIGHT ATLAS II');
check('main.ts exists', existsSync(join(ROOT, 'main.ts')));
check('game/index.html exists', existsSync(join(GAME_DIR, 'index.html')));
const indexBytes = existsSync(join(GAME_DIR, 'index.html')) ? statSync(join(GAME_DIR, 'index.html')).size : 0;
check('index.html < 1 MiB', indexBytes > 0 && indexBytes < 1048576, `${indexBytes} B`);
check('screenshots/ exists', existsSync(SHOTS_DIR) && statSync(SHOTS_DIR).isDirectory());
const shots = existsSync(SHOTS_DIR) ? readdirSync(SHOTS_DIR).filter((f) => f.endsWith('.jpg')).sort() : [];
check('4 screenshots present', shots.length === 4, `${shots.length} found`);
for (const f of shots) {
  const buf = readFileSync(join(SHOTS_DIR, f));
  const dim = jpegSize(buf);
  check(`${f} <= 256 KiB`, buf.length <= 262144, `${buf.length} B`);
  check(`${f} long side <= 1280, short side >= 480`,
    !!dim && Math.max(dim.width, dim.height) <= 1280 && Math.min(dim.width, dim.height) >= 480,
    dim ? `${dim.width}x${dim.height}` : 'unreadable');
}

// game caps
const gameFiles = listFiles(GAME_DIR);
const gameBytes = gameFiles.reduce((n, f) => n + statSync(f).size, 0);
check('game files <= 993', gameFiles.length <= 993, `${gameFiles.length} files`);
check('game bytes <= 48 MiB', gameBytes <= 50331648, `${gameBytes} B`);

// no network / wall clock in the sim or the entrypoint
const banned = ['fetch(', 'XMLHttpRequest', 'Date.now', 'Math.random', 'http://', 'https://'];
let bannedFound = [];
for (const f of [...gameFiles, join(ROOT, 'main.ts')]) {
  const text = readFileSync(f, 'utf8');
  for (const b of banned) {
    if (text.includes(b)) bannedFound.push(`${f.split('/').slice(-2).join('/')}: ${b}`);
  }
}
check('no network/clock in game + main.ts', bannedFound.length === 0, bannedFound.join('; '));

// vendor + license
const vendorSha = existsSync(join(ROOT, 'vendor/makefun-game.ts'))
  ? sha256(readFileSync(join(ROOT, 'vendor/makefun-game.ts')))
  : '';
check('vendor/makefun-game.ts is the kit starter', vendorSha === 'dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129', vendorSha.slice(0, 12));
check('LICENSE exists', existsSync(join(ROOT, 'LICENSE')));

// determinism: main.ts twice, identical dossier
let dossierA = null;
let dossierB = null;
try {
  dossierA = runMain(OUT_A);
  dossierB = runMain(OUT_B);
  check('main.ts runs twice, exit 0', true);
} catch (e) {
  check('main.ts runs twice, exit 0', false, String(e.message).slice(0, 200));
}
if (dossierA && dossierB) {
  check('dossier byte-identical across 2 runs', sha256(dossierA) === sha256(dossierB));
  check('dossier <= 1.5 MiB', dossierA.length <= 1572864, `${dossierA.length} B`);
  console.log(`  dossier sha256 ${sha256(dossierA)} (${dossierA.length} B)`);
}

console.log(`verify-entry: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
