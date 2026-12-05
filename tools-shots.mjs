// STARLIGHT ATLAS II — screenshot tool.
// Renders the four ?shot= scenes in headless Chromium (raw CDP over the
// built-in WebSocket, no npm dependencies) and writes JPEGs to screenshots/.
// Fails when the page logs an error or throws. Usage: node tools-shots.mjs
import { spawn } from 'node:child_process';
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = dirname(fileURLToPath(import.meta.url));
const CHROME = `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`;
const PORT = 8321;
const CDP_PORT = 9333;
const SHOTS = JSON.parse(readFileSync(join(ROOT, 'shots.json'), 'utf8'));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(url, tries = 50) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return true;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error(`never came up: ${url}`);
}

function launch(cmd, args, name, env = {}) {
  const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  child._log = () => out;
  child._name = name;
  return child;
}

async function main() {
  mkdirSync(join(ROOT, 'screenshots'), { recursive: true });
  const server = launch(process.execPath, [join(ROOT, 'serve.ts')], 'serve', { PORT: String(PORT) });
  await waitFor(`http://localhost:${PORT}/game/index.html`);

  const chrome = launch(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-gpu',
    `--remote-debugging-port=${CDP_PORT}`,
    '--user-data-dir=/tmp/starlight2-chrome-profile',
    '--window-size=1280,720', 'about:blank',
  ], 'chrome');
  await waitFor(`http://localhost:${CDP_PORT}/json/version`);

  const targets = await (await fetch(`http://localhost:${CDP_PORT}/json/list`)).json();
  const page = targets.find((t) => t.type === 'page');
  if (!page) throw new Error('no page target from chrome');

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let nextId = 1;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(`exception: ${msg.params.exceptionDetails.text} ${msg.params.exceptionDetails.exception?.description ?? ''}`);
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      errors.push(`console.error: ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });

  let failures = 0;
  for (const scene of SHOTS.scenes) {
    errors.length = 0;
    await send('Page.navigate', { url: `http://localhost:${PORT}/game/index.html?shot=${scene.id}` });
    await sleep(2500);
    const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: SHOTS.quality ?? 85 });
    const bytes = Buffer.from(shot.data, 'base64');
    writeFileSync(join(ROOT, 'screenshots', scene.file), bytes);
    const status = errors.length === 0 ? 'ok' : `ERRORS: ${errors.join(' | ')}`;
    if (errors.length > 0) failures += 1;
    console.log(`${scene.file}: ${bytes.length} bytes — ${status}`);
  }

  ws.close();
  chrome.kill('SIGKILL');
  server.kill('SIGKILL');
  console.log(`shots: ${SHOTS.scenes.length - failures}/${SHOTS.scenes.length} ready, 0 errors expected`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(`tools-shots: ${err.message}`);
  process.exit(1);
});
