import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const puppeteer = require('C:\\Users\\surat\\AppData\\Roaming\\npm\\node_modules\\hyperframes\\node_modules\\puppeteer-core');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const chromePath =
  'C:\\Users\\surat\\.cache\\hyperframes\\chrome\\chrome-headless-shell\\win64-158.0.8127.88\\chrome-headless-shell-win64\\chrome-headless-shell.exe';

const qcDir = 'C:\\Users\\surat\\.gemini\\antigravity\\brain\\e683562b-f912-4d3b-a736-08118551b3e3\\scratch\\mathmap_app_qc';
fs.mkdirSync(qcDir, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.ttf': 'font/ttf',
  '.png': 'image/png',
};

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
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
const baseUrl = `http://127.0.0.1:${port}/index.html`;

let browser;
try {
  browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'],
  });
  const page = await browser.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  const failedLocal = [];
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const reqUrl = req.url();
    if (reqUrl.startsWith(`http://127.0.0.1:${port}/`) || reqUrl.startsWith('data:')) {
      req.continue();
    } else {
      req.abort();
    }
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      if (!txt.includes('fonts.googleapis') && !txt.includes('net::ERR_FAILED')) consoleErrors.push(txt);
    }
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('response', (res) => {
    if (res.url().startsWith(`http://127.0.0.1:${port}/`) && res.status() >= 400) {
      failedLocal.push(`${res.status()} ${res.url()}`);
    }
  });

  await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
  await page.goto(baseUrl, { waitUntil: 'networkidle0', timeout: 45000 });
  await page.waitForFunction(() => window.__interactiveReady === true, { timeout: 45000 });
  await new Promise((r) => setTimeout(r, 350));

  // WebGL pixel check
  const glCheck = await page.evaluate(() => {
    const c = document.getElementById('canvas3d');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    const px = new Uint8Array(4);
    gl.readPixels(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return { w: c.width, h: c.height, rgba: Array.from(px) };
  });
  assert(glCheck.w > 400 && glCheck.h > 400, 'WebGL canvas size check');

  // 1. Default collapsed HUD/Drawer + Cosmos full-width Map check & capture
  const initFlags = await page.evaluate(() => ({
    hudHidden: document.getElementById('hudFormula').classList.contains('hidden'),
    drawerHidden: document.getElementById('sideDrawer').classList.contains('hidden'),
    vpH: document.getElementById('viewport').clientHeight,
  }));
  assert.equal(initFlags.hudHidden, true, 'HUD formula card must be collapsed by default');
  assert.equal(initFlags.drawerHidden, true, 'Side drawer must be closed by default');
  assert(initFlags.vpH >= 420, `Desktop viewport height should be >=420px, got ${initFlags.vpH}`);
  await page.screenshot({ path: path.join(qcDir, 'app_01_cosmos.png') });

  // Toggle HUD formula card open & closed, then test Row 1 dock 1-8 & Overview
  await page.click('#btnToggleHud');
  assert.equal(await page.evaluate(() => document.getElementById('hudFormula').classList.contains('hidden')), false, 'HUD should open on click');
  await page.click('#btnToggleHud');
  assert.equal(await page.evaluate(() => document.getElementById('hudFormula').classList.contains('hidden')), true, 'HUD should collapse again on click');

  // Verify Dock Row 1 order: 1 = 直線方程 (s1), 2 = 聯立方程 (prologue), + Point -> Line -> 2 Lines progression
  const dockIds = await page.evaluate(() => Array.from(document.querySelectorAll('[data-stid-dock]')).map((b) => b.dataset.stidDock));
  assert.deepEqual(dockIds.slice(0, 2), ['s1', 'prologue'], `Expected s1 first then prologue, got ${JSON.stringify(dockIds.slice(0, 2))}`);

  await page.click('[data-stid-dock="s1"]');
  await new Promise((r) => setTimeout(r, 250));
  assert.equal(await page.evaluate(() => window.__mathMapDebug.getState().lineStage), 0, 'Station 1 must open at Stage 0 (1 Point)');
  await page.screenshot({ path: path.join(qcDir, 'app_01c_s1_point.png') });

  await page.click('[data-snap-id="s1_stage1"]');
  await new Promise((r) => setTimeout(r, 220));
  let st1 = await page.evaluate(() => window.__mathMapDebug.getState());
  assert.equal(st1.lineStage, 1, 'Stage 1 (Point + Point -> Line) expected');
  assert(Math.abs(st1.solved.m1 - 2) < 0.01, `Expected m1=2 from (0,-1)->(2,3), got ${st1.solved.m1}`);
  await page.screenshot({ path: path.join(qcDir, 'app_01d_s1_line.png') });

  await page.click('[data-snap-id="s1_stage2_perp"]');
  await new Promise((r) => setTimeout(r, 220));
  st1 = await page.evaluate(() => window.__mathMapDebug.getState());
  assert.equal(st1.lineStage, 2, 'Stage 2 (1->2 Lines) expected');
  assert.equal(st1.solved.isPerp, true, 'Expected perpendicular lines in stage 2');
  await page.screenshot({ path: path.join(qcDir, 'app_01e_s1_twolines.png') });

  // Test handoff from Station 1 -> Station 2 Simultaneous Equations
  await page.click('#btnHandoffStn2');
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(await page.evaluate(() => window.__mathMapDebug.getState().stationId), 'prologue', 'Handoff should open Station 2 (prologue)');

  await page.click('[data-dock-overview="cosmos"]');
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(await page.evaluate(() => window.__mathMapDebug.getState().viewMode), 'cosmos', 'Overview button should return to cosmos');

  // 2. Prologue exact intersection + parallel snap check
  await page.evaluate(() => window.__mathMapDebug.setState({ viewMode: 'station', stationId: 'prologue', simM1: 2, simC1: -1, simM2: -1, simC2: 5 }));
  let st = await page.evaluate(() => window.__mathMapDebug.getState());
  assert(Math.abs(st.solved.hit[0] - 2.0) < 0.01 && Math.abs(st.solved.hit[1] - 3.0) < 0.01, 'Prologue (2,3) mismatch');
  await page.evaluate(() => window.__mathMapDebug.applySnap('sim_parallel'));
  st = await page.evaluate(() => window.__mathMapDebug.getState());
  assert.equal(st.solved.kind, 'parallel', 'Parallel state expected');

  // 3. Station 2 (R2) vertex & roots check
  await page.evaluate(() => window.__mathMapDebug.setState({ viewMode: 'station', stationId: 's2', qa: 1, qh: 2, qk: -1, qLineD: -1 }));
  st = await page.evaluate(() => window.__mathMapDebug.getState());
  assert.equal(st.solved.pts.length, 2, 'R2 should have 2 intersection roots');

  // 4. Station 4 (R3) Log-Log Morph capture
  await page.evaluate(() => window.__mathMapDebug.setState({ viewMode: 'station', stationId: 's4', logMorph: 1, logN: 2, logK: 2, logBase: 2 }));
  await new Promise((r) => setTimeout(r, 250));
  st = await page.evaluate(() => window.__mathMapDebug.getState());
  assert(Math.abs(st.solved.logK - 1.0) < 0.01, 'Log base 2 intercept should be 1.0');
  await page.screenshot({ path: path.join(qcDir, 'app_02_log_morph.png') });

  // 5. Station 3 Transform Red Trap capture
  await page.evaluate(() => window.__mathMapDebug.setState({ viewMode: 'station', stationId: 's3', trH: 2, trB: 1, trA: 1, trK: 0, showTrap: true }));
  await new Promise((r) => setTimeout(r, 250));
  await page.screenshot({ path: path.join(qcDir, 'app_03_transform_trap.png') });

  // 6. Station 6 Tangency Delta=0 capture
  await page.evaluate(() => {
    window.__mathMapDebug.setState({ viewMode: 'station', stationId: 's6', showTrap: false });
    window.__mathMapDebug.applySnap('s6_tan');
  });
  await new Promise((r) => setTimeout(r, 250));
  st = await page.evaluate(() => window.__mathMapDebug.getState());
  assert(Math.abs(st.solved.disc) < 0.08, `Circle tangent discriminant should be near 0, got ${st.solved.disc}`);
  await page.screenshot({ path: path.join(qcDir, 'app_04_circle_tan.png') });

  // 7. Station 7 (R1 Right Triangle & Obtuse Four Centres) capture
  await page.evaluate(() => window.__mathMapDebug.setState({ viewMode: 'centres', stationId: 's7', triCx: 0, triCy: 8 }));
  st = await page.evaluate(() => window.__mathMapDebug.getState());
  assert(Math.abs(st.solved.fc.O[0] - 3) < 0.01 && Math.abs(st.solved.fc.O[1] - 4) < 0.01, 'R1 Circumcentre O(3,4) mismatch');
  await page.evaluate(() => window.__mathMapDebug.applySnap('s7_obtuse'));
  await new Promise((r) => setTimeout(r, 250));
  st = await page.evaluate(() => window.__mathMapDebug.getState());
  assert.equal(st.solved.fc.kind, 'obtuse', 'Obtuse classification expected');
  await page.screenshot({ path: path.join(qcDir, 'app_05_centres_obtuse.png') });

  // 8. EN (EMI) persistence + Slide-over Quiz drawer wrong choice triggers trap + capture
  await page.click('#btnLangToggle');
  await page.click('#btnQuizShort');
  await new Promise((r) => setTimeout(r, 250));
  await page.click('.quiz-opt'); // option 0 = wrong trap
  await new Promise((r) => setTimeout(r, 250));
  st = await page.evaluate(() => window.__mathMapDebug.getState());
  assert.equal(st.showTrap, true, 'Wrong quiz option should activate trap highlight');
  await page.screenshot({ path: path.join(qcDir, 'app_06_en_quiz.png') });
  await page.click('#btnCloseDrawer');

  await page.reload({ waitUntil: 'networkidle0' });
  await page.waitForFunction(() => window.__interactiveReady === true);
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'en', 'EN lang should persist in localStorage');

  // Switch back to ZH + Mobile 390x844 overflow check
  await page.click('#btnLangToggle');
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
  await new Promise((r) => setTimeout(r, 350));
  const mobMetrics = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
  }));
  assert(mobMetrics.scrollW <= mobMetrics.innerW, `Mobile horizontal overflow: ${JSON.stringify(mobMetrics)}`);
  await page.screenshot({ path: path.join(qcDir, 'qc_mobile_390.png') });

  assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join('; ')}`);
  assert.equal(pageErrors.length, 0, `Page errors: ${pageErrors.join('; ')}`);
  assert.equal(failedLocal.length, 0, `Failed local requests: ${failedLocal.join('; ')}`);

  console.log('ALL MATHMAP APP QA ASSERTIONS PASSED:', { glCheck, mobMetrics });
} finally {
  if (browser) await browser.close();
  server.close();
}
