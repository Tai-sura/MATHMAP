import { MathMapScene3D } from './mathMapScene3d.js';
import { drawReelHud2D } from './reelHud2d.js';

const W = 1080;
const H = 1920;
const FPS = 30;
const TOTAL_FRAMES = 1140; // 38.000 s
const TOTAL_DUR = TOTAL_FRAMES / FPS;

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;
const easeInOutCubic = (t) => {
  const u = clamp01(t);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
};

const outCanvas = document.getElementById('stage-canvas');
const outCtx = outCanvas.getContext('2d');

const glCanvas = document.createElement('canvas');
glCanvas.width = W;
glCanvas.height = H;
const scene3d = new MathMapScene3D(glCanvas, { width: W, height: H, bloomStrength: 1.28 });

function renderThumbnailCanvas(mode, params, camPos, camTarget) {
  const snapC = document.createElement('canvas');
  snapC.width = 640;
  snapC.height = 400;
  const sCtx = snapC.getContext('2d');

  scene3d.resize(640, 400);
  scene3d.camera.aspect = 640 / 400;
  scene3d.camera.fov = 44;
  scene3d.camera.updateProjectionMatrix();
  scene3d.camera.position.set(...camPos);
  scene3d.camera.lookAt(...camTarget);
  scene3d.renderMode(mode, params, 2.0);
  sCtx.drawImage(glCanvas, 0, 0, 640, 400);
  return snapC;
}

const bentoSnaps = {};
function buildBentoSnapshots() {
  bentoSnaps.cosmos = renderThumbnailCanvas('cosmos', { bridgeProg: 1.0 }, [0, 0.6, 13.5], [0, 0.4, 0]);
  bentoSnaps.transform = renderThumbnailCanvas('coordShift', { sub: 'transform', showTrap: true, showTrue: true, shiftU: 1.0 }, [0, 2.0, 12.2], [0, 1.8, 0]);
  bentoSnaps.log = renderThumbnailCanvas('coordShift', { sub: 'log', morphU: 1.0 }, [0.5, 2.4, 12.0], [0.5, 2.4, 0]);
  bentoSnaps.circle = renderThumbnailCanvas('locusCircle', { sub: 'circle', tanU: 1.0, showRedTrap: false }, [0, 1.0, 11.8], [0, 0.8, 0]);
  bentoSnaps.centres = renderThumbnailCanvas('fourCentres', { obtuseU: 1.0, showO: true, showI: true, showG: true, showH: true, showEuler: true }, [0, 0.2, 11.2], [0, 0.2, 0]);
  bentoSnaps.routeLp = renderThumbnailCanvas('simultaneous', { u1: 1.0, u2: 1.0, showHit: true }, [1.0, 2.0, 11.8], [1.0, 2.0, 0]);

  // Restore main 9:16 stage sizing & FOV
  scene3d.resize(W, H);
  scene3d.camera.aspect = W / H;
  scene3d.camera.fov = 48;
  scene3d.camera.updateProjectionMatrix();
}

const params = new URLSearchParams(window.location.search);
const lockParam = params.get('frame');
const lockFrame = lockParam !== null ? Math.max(0, Math.min(TOTAL_FRAMES - 1, Number(lockParam) || 0)) : null;

function evaluateFrame(t) {
  let mode = 'simultaneous';
  let mParams = {};
  let camPos = [1.0, 2.0, 15.5];
  let camTarget = [1.0, 1.8, 0];

  if (t < 2.6) {
    // Act 1A: Simultaneous equations -> point (2,3)
    mode = 'simultaneous';
    mParams = {
      u1: smoothstep(0.15, 1.25, t),
      u2: smoothstep(0.45, 1.55, t),
      showHit: t > 1.55,
    };
    const cu = easeInOutCubic(t / 2.6);
    camPos = [lerp(0.6, 1.6, cu), lerp(2.2, 2.6, cu), lerp(16.8, 15.0, cu)];
    camTarget = [1.0, 2.0, 0];
  } else if (t < 5.0) {
    // Act 1B: 8-Station Cosmos Pull-Back + 3 Tri-Colored Threads
    mode = 'cosmos';
    const cu = easeInOutCubic((t - 2.6) / 2.4);
    mParams = { bridgeProg: lerp(0.35, 1.0, cu) };
    camPos = [lerp(-0.9, 0.6, cu), lerp(0.9, 0.4, cu), lerp(16.8, 21.0, cu)];
    camTarget = [0, 0.4, 0];
  } else if (t < 14.0) {
    // Act 2: Thread 1 - Coordinate Shift (Vertex -> Transform Red/Gold -> Log-Log Morph)
    mode = 'coordShift';
    if (t < 7.8) {
      const u = (t - 5.0) / 2.8;
      mParams = { sub: 'vertex', curveProg: smoothstep(0.0, 0.45, u), showLine: u > 0.45 };
      camPos = [lerp(1.2, 2.2, u), lerp(1.6, 2.0, u), 15.8];
      camTarget = [1.6, 1.2, 0];
    } else if (t < 10.8) {
      const u = (t - 7.8) / 3.0;
      mParams = { sub: 'transform', showTrap: u > 0.08, showTrue: u > 0.22, shiftU: smoothstep(0.22, 0.72, u) };
      camPos = [lerp(-0.4, 0.4, u), 2.1, 16.5];
      camTarget = [0.0, 1.8, 0];
    } else {
      const u = (t - 10.8) / 3.2;
      mParams = { sub: 'log', morphU: easeInOutCubic(smoothstep(0.15, 0.78, u)) };
      camPos = [lerp(0.4, 1.2, u), 2.6, 16.2];
      camTarget = [0.4, 2.2, 0];
    }
  } else if (t < 23.0) {
    // Act 3: Thread 2 - Condition -> Equation (Locus Strobe -> Circle Red 2x^2 Warning -> Tangent Delta=0)
    mode = 'locusCircle';
    if (t < 18.0) {
      const u = (t - 14.0) / 4.0;
      mParams = { sub: 'locus', trailU: smoothstep(0.05, 0.88, u) };
      camPos = [lerp(-0.8, 0.8, u), 1.4, 15.6];
      camTarget = [0, 0.4, 0];
    } else {
      const u = (t - 18.0) / 5.0;
      mParams = {
        sub: 'circle',
        showRedTrap: t >= 18.2 && t < 20.0,
        tanU: easeInOutCubic(smoothstep(0.28, 0.72, u)),
      };
      camPos = [lerp(0.6, -0.6, u), 1.5, 16.2];
      camTarget = [0, 0.6, 0];
    }
  } else if (t < 30.5) {
    // Act 4: Finale - 4 Centres (Right Triangle R1 -> Obtuse Vertex Drag!)
    mode = 'fourCentres';
    const isObtuse = t >= 26.8;
    mParams = {
      showO: t >= 23.2,
      showI: t >= 24.1,
      showG: t >= 25.0,
      showH: t >= 25.8,
      showEuler: t >= 26.3,
      obtuseU: isObtuse ? easeInOutCubic(smoothstep(26.8, 29.4, t)) : 0.0,
    };
    const camU = smoothstep(23.0, 30.5, t);
    camPos = [lerp(0.5, -0.5, camU), lerp(0.8, 0.4, camU), lerp(15.2, 17.5, camU)];
    camTarget = [lerp(0.1, -0.3, camU), 0.2, 0];
  } else {
    // Act 5: Full Cosmos Return + 6-Tile Bento End-Card
    mode = 'cosmos';
    const cu = clamp01((t - 30.5) / 7.5);
    mParams = { bridgeProg: 1.0 };
    camPos = [lerp(-0.6, 0.8, cu), lerp(0.6, 0.4, cu), lerp(18.5, 21.5, cu)];
    camTarget = [0, 0.4, 0];
  }

  scene3d.camera.position.set(...camPos);
  scene3d.camera.lookAt(...camTarget);
  scene3d.renderMode(mode, mParams, t);
  const labels = scene3d.getProjectedLabels();

  outCtx.clearRect(0, 0, W, H);
  outCtx.drawImage(glCanvas, 0, 0, W, H);
  drawReelHud2D(outCtx, t, TOTAL_DUR, { W, H, labels, bentoSnaps });
}

let ready = false;
const buildReady = document.fonts.ready.then(() => {
  buildBentoSnapshots();
  ready = true;
  evaluateFrame(lockFrame !== null ? lockFrame / FPS : 0);
  window.__ready = true;
});

function renderAt(timeSec) {
  const f = lockFrame !== null ? lockFrame : Math.max(0, Math.min(TOTAL_FRAMES - 1, Math.round(timeSec * FPS)));
  evaluateFrame(f / FPS);
}

window.addEventListener('hf-seek', (e) => {
  const t = e.detail?.time ?? 0;
  if (ready) renderAt(t);
  else if (typeof e.detail?.waitUntil === 'function') e.detail.waitUntil(buildReady.then(() => renderAt(t)));
  else buildReady.then(() => renderAt(t));
});

window.__hf = { buildReady };
