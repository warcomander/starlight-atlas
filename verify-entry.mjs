// STARLIGHT ATLAS — entry verification.
// Mirrors the bounty gate locally: determinism of main.ts, dossier caps,
// no-network rule, file caps, screenshot caps, vendor integrity. Prints
// "N passed, 0 failed" and exits 1 on any failure.
// Usage: node verify-entry.mjs
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
let passed = 0;
let failed = 0;
const failures = [];

function check(name, ok, detail = '') {
  if (ok) {
    passed += 1;
    console.log(`  PASS ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed += 1;
    failures.push(name);
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function sha256(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.isFile()) out.push(p);
    else out.push(p + ' [SPECIAL]');
  }
  return out;
}

function jpegSize(bytes) {
  // Minimal JPEG SOF parser: find the frame header for width/height.
  let i = 2;
  while (i < bytes.length - 1) {
    if (bytes[i] !== 0xff) { i += 1; continue; }
    const marker = bytes[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: bytes.readUInt16BE(i + 5), width: bytes.readUInt16BE(i + 7) };
    }
    const len = bytes.readUInt16BE(i + 2);
    i += 2 + len;
  }
  return null;
}

console.log('verify-entry: STARLIGHT ATLAS');

// 1-2. main.ts runs twice, byte-identical dossier (determinism)
const out1 = mkdtempSync(join(tmpdir(), 'starlight-out1-'));
const out2 = mkdtempSync(join(tmpdir(), 'starlight-out2-'));
let runOk = true;
let runErr = '';
for (const out of [out1, out2]) {
  const r = spawnSync(process.execPath, ['main.ts'], {
    cwd: ROOT, env: { ...process.env, MAKEFUN_OUTPUT_DIR: out }, encoding: 'utf8',
  });
  if (r.status !== 0) { runOk = false; runErr = r.stderr.trim().split('\n').pop() ?? ''; }
}
check('main.ts runs (exit 0)', runOk, runErr);
let d1 = null;
let d2 = null;
try { d1 = readFileSync(join(out1, 'dossier.json')); } catch { /* handled below */ }
try { d2 = readFileSync(join(out2, 'dossier.json')); } catch { /* handled below */ }
check('main.ts deterministic (2 runs byte-identical)', d1 !== null && d2 !== null && d1.equals(d2),
  d1 ? `${d1.length} bytes` : 'no dossier written');

// 3. dossier cap
check('dossier <= 1.5 MiB', d1 !== null && d1.length <= 1572864, d1 ? `${d1.length} bytes` : '');

// 4. no network references in game/ or main.ts
const netRe = /(https?:\/\/|fetch\s*\(|XMLHttpRequest|WebSocket\s*\()/;
const srcFiles = [...walk(join(ROOT, 'game')), join(ROOT, 'main.ts')];
const netHits = [];
for (const f of srcFiles) {
  if (f.endsWith('[SPECIAL]')) continue;
  const text = readFileSync(f, 'utf8');
  if (netRe.test(text)) netHits.push(f.replace(ROOT + '/', ''));
}
check('no network (fetch/http/WebSocket) in game + main.ts', netHits.length === 0, netHits.join(', '));

// 5. no unseeded clock/random in the simulation or entrypoint
const clockRe = /(Date\.now|Math\.random|performance\.now)\s*\(/;
const simFiles = [join(ROOT, 'game/src/world.js'), join(ROOT, 'game/src/config.js'), join(ROOT, 'main.ts')];
const clockHits = [];
for (const f of simFiles) {
  if (clockRe.test(readFileSync(f, 'utf8'))) clockHits.push(f.replace(ROOT + '/', ''));
}
check('no clock/unseeded random in world + main.ts', clockHits.length === 0, clockHits.join(', '));

// 6. game/ file caps
const gameFiles = walk(join(ROOT, 'game'));
const gameBytes = gameFiles.reduce((n, f) => n + statSync(f).size, 0);
check('game/ <= 993 entries', gameFiles.length <= 993, `${gameFiles.length} files`);
check('game/ <= 48 MiB', gameBytes <= 50331648, `${gameBytes} bytes`);

// 7. index.html cap
const indexSize = statSync(join(ROOT, 'game/index.html')).size;
check('game/index.html <= 1 MiB', indexSize <= 1048576, `${indexSize} bytes`);

// 8. screenshots: 3-4, each a 1280x720 JPEG <= 256 KiB
const shotsDir = join(ROOT, 'screenshots');
const shots = existsSync(shotsDir) ? readdirSync(shotsDir).filter((f) => !f.startsWith('.')).sort() : [];
check('screenshots: 3 or 4 files', shots.length >= 3 && shots.length <= 4, `${shots.length} files`);
let shotsOk = shots.length >= 3 && shots.length <= 4;
for (const s of shots) {
  const p = join(shotsDir, s);
  const bytes = readFileSync(p);
  const size = jpegSize(bytes);
  const ok = bytes.length <= 262144 && size && size.width === 1280 && size.height === 720
    && bytes[0] === 0xff && bytes[1] === 0xd8;
  if (!ok) shotsOk = false;
  console.log(`  ${ok ? 'PASS' : 'FAIL'} screenshot ${s} — ${bytes.length} bytes ${size ? `${size.width}x${size.height}` : 'unparsable'}`);
  if (ok) passed += 1; else { failed += 1; failures.push(`screenshot ${s}`); }
}
check('all screenshots 1280x720 JPEG <= 256 KiB', shotsOk);

// 9. vendor file byte-identical to the kit starter
const kitVendor = '/home/hatch/workspace/make-fun-best-game-kit/best-game-01-kit/starter/vendor/makefun-game.ts';
check('vendor/makefun-game.ts byte-identical to kit',
  existsSync(kitVendor) && sha256(join(ROOT, 'vendor/makefun-game.ts')) === sha256(kitVendor));

// 10. LICENSE present (MIT from the kit)
check('LICENSE present', existsSync(join(ROOT, 'LICENSE')));

// 11. main.ts carries the agent's own lines (header + fail-fast check)
const mainTs = readFileSync(join(ROOT, 'main.ts'), 'utf8');
check('main.ts has agent-written lines',
  mainTs.includes('STARLIGHT ATLAS') && mainTs.includes('game/index.html is missing'));

// 12. README carries the three make.fun badges
const readme = existsSync(join(ROOT, 'README.md')) ? readFileSync(join(ROOT, 'README.md'), 'utf8') : '';
const badges = (readme.match(/make\.fun\/badge\//g) ?? []).length;
check('README has 3 make.fun badges', badges >= 3, `${badges} badge links`);

rmSync(out1, { recursive: true, force: true });
rmSync(out2, { recursive: true, force: true });
console.log(`verify-entry: ${passed} passed, ${failed} failed`);
if (failed > 0) console.log(`failed: ${failures.join(', ')}`);
process.exit(failed === 0 ? 0 : 1);
