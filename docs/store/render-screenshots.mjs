#!/usr/bin/env node
/**
 * Re-renders the store screenshots from the local dev server.
 *
 *   1. npm run dev          # in one terminal (http://localhost:5173)
 *   2. node docs/store/render-screenshots.mjs [chromePath]
 *
 * The screens are captured at each device's CSS size × DPR so the PNGs match
 * App Store / Play Store requirements:
 *   iPhone 6.9"  430×932  @3x  → 1290×2796
 *   iPad 12.9"  1024×1366 @2x  → 2048×2732
 *   Play phone   360×640  @3x  → 1080×1920
 */
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, 'screenshots');
const PROFILE = resolve(HERE, '../../.tmp/chrome-store-render');
const CHROME =
  process.argv[2] ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BASE = process.env.KINGDOMS_URL ?? 'http://localhost:5173';
const PORT = 9230;
const TARGETS = [
  { name: 'ios-6.9', width: 430, height: 932, dpr: 3 },
  { name: 'ipad-12.9', width: 1024, height: 1366, dpr: 2 },
  { name: 'play-phone', width: 360, height: 640, dpr: 3 },
];

const sleep = (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms));

mkdirSync(OUT, { recursive: true });
rmSync(PROFILE, { recursive: true, force: true });

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-first-run',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${PROFILE}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
);
const cleanup = () => {
  try {
    chrome.kill('SIGTERM');
  } catch {
    /* already gone */
  }
  try {
    rmSync(PROFILE, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    /* Chrome may still hold the profile; it is inside gitignored .tmp/ */
  }
};
process.on('exit', cleanup);
process.on('SIGINT', () => {
  cleanup();
  process.exit(130);
});

async function waitForPage() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((entry) => entry.type === 'page');
      if (page) return page;
    } catch {
      /* not up yet */
    }
    await sleep(200);
  }
  throw new Error('Headless Chrome did not start');
}

const page = await waitForPage();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolvePromise, reject) => {
  ws.addEventListener('open', resolvePromise);
  ws.addEventListener('error', reject);
});

let nextId = 1;
const pending = new Map();
ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    pending.get(message.id)(message.result);
    pending.delete(message.id);
  }
});
const send = (method, params = {}) =>
  new Promise((resolvePromise) => {
    const id = nextId;
    nextId += 1;
    pending.set(id, resolvePromise);
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) =>
  (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.value;
const screenshot = async (file) => {
  const result = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(file, Buffer.from(result.data, 'base64'));
  console.log('saved', file);
};

await send('Runtime.enable');
await send('Page.enable');

for (const target of TARGETS) {
  await send('Emulation.setDeviceMetricsOverride', {
    width: target.width,
    height: target.height,
    deviceScaleFactor: target.dpr,
    mobile: true,
  });

  await send('Page.navigate', { url: `${BASE}/` });
  await sleep(1500);
  await screenshot(`${OUT}/${target.name}-1-menu.png`);

  await send('Page.navigate', { url: `${BASE}/?menu=0` });
  await sleep(1500);
  await screenshot(`${OUT}/${target.name}-2-game.png`);

  await send('Page.navigate', { url: `${BASE}/` });
  await sleep(1200);
  await evaluate(
    `[...document.querySelectorAll('.menu-actions .menu-btn')].find((button) => button.textContent.includes('How to play'))?.click()`,
  );
  await sleep(700);
  await screenshot(`${OUT}/${target.name}-3-rules.png`);
}

console.log('Done. Store screenshots written to', OUT);
ws.close();
cleanup();
