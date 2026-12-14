import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const puppeteer = require('C:\\Users\\surat\\AppData\\Roaming\\npm\\node_modules\\hyperframes\\node_modules\\puppeteer-core');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const chromePath =
  'C:\\Users\\surat\\.cache\\hyperframes\\chrome\\chrome-headless-shell\\win64-158.0.8127.88\\chrome-headless-shell-win64\\chrome-headless-shell.exe';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.ttf': 'font/ttf',
  '.png': 'image/png',
};

const isSmoke = process.argv.includes('--smoke');
const FPS = 30;
const TOTAL_FRAMES = 1140; // 38.000s
const SMOKE_FRAMES = [125, 270, 390, 655, 880, 1080];
const smokeDir = 'C:\\Users\\surat\\.gemini\\antigravity\\brain\\e683562b-f912-4d3b-a736-08118551b3e3\\scratch\\mathmap_qc';

const outVideo = path.join(rootDir, 'renders', 'dse_mathmap_38s_reel.mp4');
const outCover = path.join(rootDir, 'renders', 'dse_mathmap_ig_cover.png');
const outOverview = path.join(rootDir, 'renders', 'dse_mathmap_overview_card.png');
const audioWav = path.join(rootDir, 'assets', 'mathmap_reel_sfx.wav');

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  const rel = urlPath === '/' ? 'reel.html' : urlPath.replace(/^\/+/, '');
  const fullPath = path.resolve(rootDir, rel);
  if (!fullPath.startsWith(rootDir) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(fullPath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(fullPath).pipe(res);
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}/reel.html`;

let browser;
let ff;
try {
  browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'],
  });
  const page = await browser.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.error('PAGE_ERROR:', msg.text());
  });
  page.on('pageerror', (err) => console.error('PAGE_EXCEPTION:', err.message));

  await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
  fs.mkdirSync(path.join(rootDir, 'renders'), { recursive: true });

  await page.goto(baseUrl, { waitUntil: 'networkidle0', timeout: 60000 });
  await page.waitForFunction(() => window.__ready === true, { timeout: 60000 });

  if (isSmoke) {
    fs.mkdirSync(smokeDir, { recursive: true });
    for (let i = 0; i < SMOKE_FRAMES.length; i++) {
      const f = SMOKE_FRAMES[i];
      await page.evaluate((tSec) => {
        window.dispatchEvent(new CustomEvent('hf-seek', { detail: { time: tSec } }));
      }, f / FPS);
      const outPng = path.join(smokeDir, `reel_smoke_${String(i).padStart(2, '0')}_f${String(f).padStart(4, '0')}.png`);
      await page.screenshot({ path: outPng, type: 'png' });
      console.log(`MathMap smoke ${i + 1}/6: f=${f} (${(f / FPS).toFixed(2)}s) -> ${outPng}`);
    }
    await page.evaluate((tSec) => window.dispatchEvent(new CustomEvent('hf-seek', { detail: { time: tSec } })), 125 / FPS);
    await page.screenshot({ path: outCover, type: 'png' });
    await page.evaluate((tSec) => window.dispatchEvent(new CustomEvent('hf-seek', { detail: { time: tSec } })), 1080 / FPS);
    await page.screenshot({ path: outOverview, type: 'png' });
    console.log('Saved IG Cover & Bento Overview PNGs.');
  } else {
    ff = spawn(
      'ffmpeg',
      [
        '-y',
        '-f', 'image2pipe',
        '-vcodec', 'png',
        '-framerate', String(FPS),
        '-i', '-',
        '-i', audioWav,
        '-map', '0:v:0',
        '-map', '1:a:0',
        '-c:v', 'libx264',
        '-pix_fmt', 'yuv420p',
        '-crf', '17',
        '-preset', 'fast',
        '-c:a', 'aac',
        '-b:a', '192k',
        '-ar', '48000',
        '-movflags', '+faststart',
        '-shortest',
        outVideo,
      ],
      { stdio: ['pipe', 'ignore', 'pipe'] }
    );

    let ffStderr = '';
    ff.stderr.on('data', (c) => { ffStderr += c.toString(); });
    const ffDone = new Promise((resolve, reject) => {
      ff.on('error', reject);
      ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error(ffStderr.slice(-1000)))));
    });

    const t0 = Date.now();
    for (let f = 0; f < TOTAL_FRAMES; f++) {
      await page.evaluate((tSec) => {
        window.dispatchEvent(new CustomEvent('hf-seek', { detail: { time: tSec } }));
      }, f / FPS);

      const png = await page.screenshot({ type: 'png' });
      if (f === 125) fs.writeFileSync(outCover, png);
      if (f === 1080) fs.writeFileSync(outOverview, png);
      if (!ff.stdin.write(Buffer.from(png))) {
        await new Promise((r) => ff.stdin.once('drain', r));
      }
      if ((f + 1) % 100 === 0 || f === TOTAL_FRAMES - 1) {
        const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
        console.log(`Rendered ${f + 1}/${TOTAL_FRAMES} frames (${elapsed}s)`);
      }
    }

    ff.stdin.end();
    await ffDone;
    console.log(`Saved 38s MathMap Reel MP4: ${outVideo}`);
  }
} finally {
  if (browser) await browser.close();
  server.close();
}
