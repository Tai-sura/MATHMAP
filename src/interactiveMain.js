import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { UI_TEXT, STATIONS, ROUTES, EXAM_MODES, PIN_INFO, GLOSSARY, QUIZ_BANK } from './mathMapData.js';
import { PAST_PAPER_SLOTS } from './pastPapers.js';
import { solveStation } from './mathMapSolver.js';
import { InteractiveMathMap3D } from './interactiveScene3d.js';
import { LOCUS_DECISION_TABLE, ORDER_CHALLENGE_CARDS, evalTransformOrder, CENTRE_MATCH_DATA, STORY_BEATS } from './storyGuideData.js';

const STORAGE_LANG_KEY = 'dse-mathmap-lang';
const STORAGE_STAMPS_KEY = 'dse-mathmap-stamps';
const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi'];

function readLang() {
  try {
    const v = localStorage.getItem(STORAGE_LANG_KEY);
    return v === 'en' || v === 'zh' ? v : 'zh';
  } catch {
    return 'zh';
  }
}

function loadStamps() {
  try {
    const raw = localStorage.getItem(STORAGE_STAMPS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveStamps(stamps) {
  try {
    localStorage.setItem(STORAGE_STAMPS_KEY, JSON.stringify(stamps));
  } catch {
    // ignore storage errors
  }
}

const DEFAULT_STATE = {
  lang: readLang(),
  viewMode: 'cosmos', // cosmos | evolution | coordBox | centres | exam | station
  stationId: 's1',
  activeLens: 'all',
  activeTab: 'routes',
  drawerOpen: false,
  dimMode: '2d', // 2d | 3d
  showTrap: false,
  showHud: false, // default collapsed per user confirmation
  showChain: false, // default collapsed
  showPins: true,
  showLp: false,
  playing: false,
  slowMo: false,
  scrubPct: 0,
  animT: 0,
  chainIdx: -1,
  selectedPin: null,
  examHighlight: null,
  activeExamId: null,
  // Station 1 (point -> line -> 2 lines) + Station 2-8 params
  lineStage: 0,
  lineProg: 1.0,
  p1x: 0,
  p1y: -1,
  p2x: 2,
  p2y: 3,
  simM1: 2,
  simC1: -1,
  simM2: -1,
  simC2: 5,
  planMode: false,
  l2m: -0.5,
  l2c: 2,
  qa: 1,
  qh: 2,
  qk: -1,
  qLineD: -1,
  gardenMode: false,
  trH: 2,
  trB: 1,
  trA: 1,
  trK: 0,
  showOrderChallenge: false,
  orderSeq: [],
  orderSolved: false,
  logMorph: 1.0,
  logAxisX: 'log',
  logAxisY: 'log',
  logFuncType: 'power',
  logN: 2.0,
  logK: 2,
  logBase: 2,
  locMode: 0,
  locParam: 2.5,
  s5Semi: false,
  s5Branch: 1,
  trailU: 1.0,
  cirR: 5,
  cirC: 1,
  triAx: 0,
  triAy: 0,
  triBx: 6,
  triBy: 0,
  triCx: 0,
  triCy: 8,
  centreFocus: 'all',
  showCentreMatch: false,
  centreMatches: {},
  centreMatchSolved: false,
  storyMode: false,
  storyIdx: 0,
  storySolved: false,
  stamps: loadStamps(),
  quizIndex: 0,
  quizAnswers: {},
  quizSync: true,
  quizHintShown: false,
};

const appState = { ...DEFAULT_STATE };
let solved = solveStation(appState);

const viewport = document.getElementById('viewport');
const canvas3d = document.getElementById('canvas3d');
const overlayLayer = document.getElementById('overlayLayer');

const scene3d = new InteractiveMathMap3D(canvas3d, {
  width: viewport.clientWidth || 1280,
  height: viewport.clientHeight || 560,
  bloomStrength: 0.78,
});

const controls = new OrbitControls(scene3d.camera, canvas3d);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 6;
controls.maxDistance = 38;

let camTween = null;
function computeCameraPose() {
  if (appState.viewMode === 'cosmos' || appState.viewMode === 'exam') {
    const aspect = scene3d.width / Math.max(1, scene3d.height);
    const isNarrow = scene3d.width < 600;
    const zDist = isNarrow
      ? 25.5
      : aspect < 1.35
      ? 14.2 * (1.35 / Math.max(0.85, aspect))
      : 13.8;
    return { pos: [-0.25, isNarrow ? 0.55 : 0.35, zDist], tgt: [-0.25, isNarrow ? 0.55 : 0.35, 0] };
  }
  if (appState.viewMode === 'evolution') {
    return { pos: [7.8, 3.8, 12.6], tgt: [0, 1.2, 0] };
  }
  if (appState.dimMode === '3d') {
    return { pos: [4.6, 3.8, 13.8], tgt: [0, 0.8, 0] };
  }
  return { pos: [0, 0.8, 13.6], tgt: [0, 0.8, 0] };
}

function targetCameraForView(instant = false) {
  const { pos, tgt } = computeCameraPose();
  if (instant) {
    scene3d.camera.position.set(...pos);
    controls.target.set(...tgt);
    controls.update();
    camTween = null;
  } else {
    camTween = {
      t: 0,
      dur: 0.45,
      p0: scene3d.camera.position.clone(),
      p1: new THREE.Vector3(...pos),
      t0: controls.target.clone(),
      t1: new THREE.Vector3(...tgt),
    };
  }
}

function activeStationObj() {
  return STATIONS.find((s) => s.id === appState.stationId) || STATIONS[0];
}

function markStamp(stationId) {
  if (!stationId || stationId === 'cosmos') return;
  if (!appState.stamps[stationId]) {
    appState.stamps = { ...appState.stamps, [stationId]: true };
    saveStamps(appState.stamps);
    refreshDockStamps();
  }
}

function refreshDockStamps() {
  document.querySelectorAll('[data-stid-dock]').forEach((b) => {
    const id = b.dataset.stidDock;
    const existing = b.querySelector('.done-dot');
    if (appState.stamps[id]) {
      if (!existing) {
        const dot = document.createElement('span');
        dot.className = 'done-dot';
        b.appendChild(dot);
      }
    } else if (existing) {
      existing.remove();
    }
  });
}

function selectStation(stationId) {
  appState.stationId = stationId;
  appState.viewMode = stationId === 's7' ? 'centres' : 'station';
  appState.selectedPin = null;
  appState.examHighlight = null;
  appState.activeExamId = null;
  appState.scrubPct = 0;
  appState.planMode = false;
  appState.gardenMode = false;
  if (stationId !== 's3') appState.showOrderChallenge = false;
  if (stationId !== 's7') appState.showCentreMatch = false;
  if (stationId === 's1') {
    appState.lineStage = 0;
    appState.lineProg = 1.0;
    appState.showTrap = false;
  }
  rebuildSliders();
  rebuildDockSnaps();
  targetCameraForView();
  syncSceneAndUI();
}

function applySnap(snapId) {
  appState.playing = false;
  if (snapId === 'sim_default') Object.assign(appState, { planMode: false, simM1: 2, simC1: -1, simM2: -1, simC2: 5, showLp: false });
  else if (snapId === 'sim_plan') Object.assign(appState, { planMode: true, simM1: 1.0, simC1: 0, simM2: 0.6, simC2: 2, showLp: false });
  else if (snapId === 'sim_parallel') Object.assign(appState, { planMode: false, simM1: 1.5, simC1: 2, simM2: 1.5, simC2: -2, showLp: false });
  else if (snapId === 'sim_coincident') Object.assign(appState, { planMode: false, simM1: 1.5, simC1: 1, simM2: 1.5, simC2: 1, showLp: false });
  else if (snapId === 'sim_lp') Object.assign(appState, { planMode: false, simM1: 1.5, simC1: 3, simM2: -1.25, simC2: 4, showLp: true });
  else if (snapId === 's1_stage0') Object.assign(appState, { lineStage: 0, lineProg: 1.0, p1x: 0, p1y: -1, showTrap: false, scrubPct: 15 });
  else if (snapId === 's1_stage1') Object.assign(appState, { lineStage: 1, lineProg: 1.0, p1x: 0, p1y: -1, p2x: 2, p2y: 3, showTrap: false, scrubPct: 50 });
  else if (snapId === 's1_stage2_perp' || snapId === 's1_perp') {
    const dx = (appState.p2x ?? 2) - (appState.p1x ?? 0);
    const dy = (appState.p2y ?? 3) - (appState.p1y ?? -1);
    const curM1 = Math.abs(dx) > 1e-4 ? dy / dx : 2;
    const perpM = Math.abs(curM1) > 0.05 ? Number((-1 / curM1).toFixed(2)) : 0;
    Object.assign(appState, { lineStage: 2, lineProg: 1.0, l2m: perpM, l2c: 2, showTrap: false, scrubPct: 90 });
  } else if (snapId === 's1_stage2_para' || snapId === 's1_para') {
    const dx = (appState.p2x ?? 2) - (appState.p1x ?? 0);
    const dy = (appState.p2y ?? 3) - (appState.p1y ?? -1);
    const curM1 = Math.abs(dx) > 1e-4 ? dy / dx : 2;
    const curC1 = (appState.p1y ?? -1) - curM1 * (appState.p1x ?? 0);
    Object.assign(appState, { lineStage: 2, lineProg: 1.0, l2m: Number(curM1.toFixed(2)), l2c: Number((curC1 + 2.5).toFixed(2)), showTrap: false, scrubPct: 90 });
  } else if (snapId === 's2_r2') Object.assign(appState, { gardenMode: false, qa: 1, qh: 2, qk: -1, qLineD: -1 });
  else if (snapId === 's2_garden') Object.assign(appState, { gardenMode: true, qa: -0.5, qh: 3, qk: 4.5, qLineD: 1 });
  else if (snapId === 's2_tan') Object.assign(appState, { gardenMode: false, qa: 1, qh: 2, qk: -1, qLineD: -3.25 });
  else if (snapId === 's3_left2') Object.assign(appState, { trH: 2, trB: 1, trA: 1, trK: 0, showTrap: true, showOrderChallenge: false });
  else if (snapId === 's3_squeeze') Object.assign(appState, { trH: 0, trB: 2, trA: 1, trK: 0, showTrap: false, showOrderChallenge: false });
  else if (snapId === 's3_reflectX') Object.assign(appState, { trH: 0, trB: 1, trA: -1, trK: 0, showTrap: false, showOrderChallenge: false });
  else if (snapId === 's3_order') Object.assign(appState, { showOrderChallenge: true, showTrap: false });
  else if (snapId === 's4_toggleX') {
    appState.logAxisX = appState.logAxisX === 'log' ? 'lin' : 'log';
    appState.logMorph = appState.logAxisX === 'log' || appState.logAxisY === 'log' ? 1 : 0;
  } else if (snapId === 's4_toggleY') {
    appState.logAxisY = appState.logAxisY === 'log' ? 'lin' : 'log';
    appState.logMorph = appState.logAxisX === 'log' || appState.logAxisY === 'log' ? 1 : 0;
  } else if (snapId === 's4_power' || snapId === 's4_r3' || snapId === 's4_morph1') {
    Object.assign(appState, { logFuncType: 'power', logAxisX: 'log', logAxisY: 'log', logMorph: 1, logN: 2, logK: 2, logBase: 2 });
  } else if (snapId === 's4_exp') {
    Object.assign(appState, { logFuncType: 'exp', logAxisX: 'lin', logAxisY: 'log', logMorph: 1, logN: 3, logK: 2, logBase: 2 });
  } else if (snapId === 's4_morph0') {
    Object.assign(appState, { logAxisX: 'lin', logAxisY: 'lin', logMorph: 0 });
  } else if (snapId === 's5_t1_circle') Object.assign(appState, { locMode: 0, s5Semi: false, locParam: 2.5, trailU: 0.72, showTrap: false });
  else if (snapId === 's5_t1_semi') Object.assign(appState, { locMode: 0, s5Semi: true, locParam: 2.5, trailU: 0.55, showTrap: false });
  else if (snapId === 's5_t2_pair') Object.assign(appState, { locMode: 1, locParam: 2.2, trailU: 0.72, showTrap: false });
  else if (snapId === 's5_t3_mid' || snapId === 's5_twoLines') Object.assign(appState, { locMode: 2, locParam: 2.4, trailU: 0.72, showTrap: snapId === 's5_twoLines' });
  else if (snapId === 's5_t4_bisect' || snapId === 's5_perp') Object.assign(appState, { locMode: 3, trailU: 0.72, showTrap: false });
  else if (snapId === 's5_t5_angle' || snapId === 's5_bisect') Object.assign(appState, { locMode: 4, trailU: 0.75, showTrap: true });
  else if (snapId === 's5_t6_parab') Object.assign(appState, { locMode: 5, locParam: 1.8, trailU: 0.74, showTrap: false });
  else if (snapId === 's6_r4') Object.assign(appState, { cirR: 5, cirC: 1, showTrap: false });
  else if (snapId === 's6_tan') Object.assign(appState, { cirR: 5, cirC: Number((5 * Math.SQRT2).toFixed(2)), showTrap: false });
  else if (snapId === 's6_leadTrap') Object.assign(appState, { cirR: 4, cirC: 1, showTrap: true });
  else if (snapId === 's7_focus_O') Object.assign(appState, { centreFocus: 'O', showCentreMatch: false });
  else if (snapId === 's7_focus_I') Object.assign(appState, { centreFocus: 'I', showCentreMatch: false });
  else if (snapId === 's7_focus_G') Object.assign(appState, { centreFocus: 'G', showCentreMatch: false });
  else if (snapId === 's7_focus_H') Object.assign(appState, { centreFocus: 'H', showCentreMatch: false });
  else if (snapId === 's7_focus_all' || snapId === 's7_r1') Object.assign(appState, { triAx: 0, triAy: 0, triBx: 6, triBy: 0, triCx: 0, triCy: 8, centreFocus: 'all', showTrap: false });
  else if (snapId === 's7_acute') Object.assign(appState, { triAx: 0, triAy: 0, triBx: 6, triBy: 0, triCx: 2.5, triCy: 6.5, centreFocus: 'all', showTrap: false });
  else if (snapId === 's7_obtuse') Object.assign(appState, { triAx: 0, triAy: 0, triBx: 6, triBy: 0, triCx: -2.6, triCy: 5.8, centreFocus: 'all', showTrap: true });
  else if (snapId === 's7_match') Object.assign(appState, { showCentreMatch: true });

  markStamp(appState.stationId);
  rebuildSliders();
  rebuildDockSnaps();
  syncSceneAndUI();
}

function applyScrubPhase(u) {
  const vm = appState.viewMode;
  if (vm === 'cosmos' || vm === 'exam' || vm === 'evolution') {
    const base = computeCameraPose();
    const ang = Math.sin(u * Math.PI * 2) * 0.24;
    const dx = base.pos[0] - base.tgt[0];
    const dz = base.pos[2] - base.tgt[2];
    const dist = Math.hypot(dx, dz);
    scene3d.camera.position.set(
      base.tgt[0] + Math.sin(ang) * dist,
      base.pos[1] + Math.sin(u * Math.PI) * 0.55,
      base.tgt[2] + Math.cos(ang) * dist
    );
    controls.target.set(...base.tgt);
    controls.update();
    return;
  }
  const st = appState.stationId;
  if (st === 's1') {
    const prev = appState.lineStage;
    if (u < 0.33) {
      appState.lineStage = 0;
      appState.lineProg = u / 0.33;
    } else if (u < 0.67) {
      appState.lineStage = 1;
      appState.lineProg = (u - 0.33) / 0.34;
    } else {
      appState.lineStage = 2;
      appState.lineProg = (u - 0.67) / 0.33;
    }
    if (prev !== appState.lineStage) rebuildDockSnaps();
  } else if (st === 's4') appState.logMorph = u;
  else if (st === 's5') appState.trailU = 0.05 + 0.95 * u;
  else if (st === 's6') appState.cirC = 1 + u * (5 * Math.SQRT2 - 1);
  else if (st === 's7') {
    appState.triCx = 2.0 * (1 - u) + -2.8 * u;
    appState.triCy = 7.8 * (1 - u) + 5.8 * u;
  } else if (st === 'prologue') appState.simC1 = -1 + Math.sin(u * Math.PI * 2) * 2.5;
  else if (st === 's2') appState.qLineD = -3.5 + u * 5.0;
  else if (st === 's3') appState.trH = -2 + u * 4;
}

function rebuildSliders() {
  const st = activeStationObj();
  const host = document.getElementById('dynamicSliders');
  host.innerHTML = '';
  for (const sp of st.sliders) {
    const val = appState[sp.key];
    const card = document.createElement('div');
    card.className = 'slider-card';
    card.innerHTML = `
      <div class="slider-head">
        <span>${sp[appState.lang]}</span>
        <strong id="val_${sp.key}">${Number(val).toFixed(sp.step < 0.1 ? 2 : sp.step < 1 ? 2 : 0)}</strong>
      </div>
      <input type="range" min="${sp.min}" max="${sp.max}" step="${sp.step}" value="${val}" data-sl="${sp.key}" />
    `;
    card.querySelector('input').addEventListener('input', (e) => {
      appState.playing = false;
      appState[sp.key] = Number(e.target.value);
      syncSceneAndUI();
    });
    host.appendChild(card);
  }
}

function rebuildDockSnaps() {
  const host = document.getElementById('dockSnaps');
  host.innerHTML = '';
  const vm = appState.viewMode;
  const d = UI_TEXT[appState.lang];

  if (vm === 'cosmos') {
    ROUTES.forEach((r, idx) => {
      const btn = document.createElement('button');
      btn.className = 'dock-pill';
      btn.dataset.dockRoute = r.id;
      const shortName = appState.lang === 'zh' ? r.zh.name.split('（')[0] : r.en.name;
      btn.innerHTML = `<span class="key-badge">${ROMAN[idx] || idx + 1}</span><span>${shortName}</span>`;
      btn.addEventListener('click', () => {
        appState.playing = false;
        Object.assign(appState, r.applyState, { examHighlight: null, activeExamId: null, scrubPct: 0 });
        rebuildSliders();
        rebuildDockSnaps();
        targetCameraForView();
        syncSceneAndUI();
      });
      host.appendChild(btn);
    });
    return;
  }

  if (vm === 'exam') {
    EXAM_MODES.forEach((ex, idx) => {
      const btn = document.createElement('button');
      btn.className = `dock-pill${appState.activeExamId === ex.id ? ' view-active' : ''}`;
      btn.dataset.exid = ex.id;
      btn.innerHTML = `<span class="key-badge">${ROMAN[idx] || idx + 1}</span><span>${ex[appState.lang]}</span>`;
      btn.addEventListener('click', () => {
        appState.activeExamId = ex.id;
        appState.examHighlight = ex.stations;
        rebuildDockSnaps();
        syncSceneAndUI();
      });
      host.appendChild(btn);
    });
    return;
  }

  if (vm === 'evolution') {
    const infoBtn = document.createElement('button');
    infoBtn.className = 'dock-pill view-active';
    infoBtn.innerHTML = `<span class="key-badge">i</span><span>${
      appState.lang === 'zh' ? '一次直線 → 二次拋物線 → 圓方程（拖曳 3D 檢視深度層）' : 'Line → Parabola → Circle (Drag 3D to inspect Z-layers)'
    }</span>`;
    host.appendChild(infoBtn);
    return;
  }

  const st = activeStationObj();
  const curSolved = solveStation(appState);
  st.snaps.forEach((sn, idx) => {
    const isStageOn =
      (appState.stationId === 's1' &&
        ((sn.id === 's1_stage0' && appState.lineStage === 0) ||
          (sn.id === 's1_stage1' && appState.lineStage === 1) ||
          (sn.id === 's1_stage2_perp' && appState.lineStage === 2 && !curSolved.isPara) ||
          (sn.id === 's1_stage2_para' && appState.lineStage === 2 && curSolved.isPara))) ||
      (appState.stationId === 'prologue' && sn.id === 'sim_plan' && appState.planMode) ||
      (appState.stationId === 's2' && sn.id === 's2_garden' && appState.gardenMode) ||
      (appState.stationId === 's3' && sn.id === 's3_order' && appState.showOrderChallenge) ||
      (appState.stationId === 's4' &&
        ((sn.id === 's4_toggleX' && appState.logAxisX === 'log') ||
          (sn.id === 's4_toggleY' && appState.logAxisY === 'log') ||
          (sn.id === 's4_power' && appState.logFuncType === 'power' && appState.logAxisX === 'log' && appState.logAxisY === 'log') ||
          (sn.id === 's4_exp' && appState.logFuncType === 'exp' && appState.logAxisX === 'lin' && appState.logAxisY === 'log'))) ||
      (appState.stationId === 's5' &&
        ((sn.id === 's5_t1_circle' && appState.locMode === 0) ||
          (sn.id === 's5_t2_pair' && appState.locMode === 1) ||
          (sn.id === 's5_t3_mid' && appState.locMode === 2) ||
          (sn.id === 's5_t4_bisect' && appState.locMode === 3) ||
          (sn.id === 's5_t5_angle' && appState.locMode === 4) ||
          (sn.id === 's5_t6_parab' && appState.locMode === 5))) ||
      (appState.stationId === 's7' &&
        ((sn.id === 's7_focus_O' && appState.centreFocus === 'O') ||
          (sn.id === 's7_focus_I' && appState.centreFocus === 'I') ||
          (sn.id === 's7_focus_G' && appState.centreFocus === 'G') ||
          (sn.id === 's7_focus_H' && appState.centreFocus === 'H') ||
          (sn.id === 's7_focus_all' && appState.centreFocus === 'all' && !appState.showCentreMatch) ||
          (sn.id === 's7_match' && appState.showCentreMatch)));
    const btn = document.createElement('button');
    btn.className = `dock-pill${isStageOn ? ' view-active' : ''}`;
    btn.dataset.snapId = sn.id;
    btn.innerHTML = `<span class="key-badge">${ROMAN[idx] || idx + 1}</span><span>${sn[appState.lang]}</span>`;
    btn.addEventListener('click', () => applySnap(sn.id));
    host.appendChild(btn);
  });

  if (appState.stationId === 's1') {
    const linkBtn = document.createElement('button');
    linkBtn.id = 'btnHandoffStn2';
    linkBtn.className = 'dock-pill view-active';
    linkBtn.innerHTML = `<span class="key-badge">→2</span><span>${appState.lang === 'zh' ? '帶此兩線入站 2 聯立' : 'Solve Pair in Stn 2'}</span>`;
    linkBtn.addEventListener('click', () => {
      const s = solveStation(appState);
      appState.simM1 = s.isVertical ? 2 : Number(s.m1.toFixed(2));
      appState.simC1 = s.isVertical ? -1 : Number(s.c1.toFixed(2));
      appState.simM2 = Number((appState.l2m ?? -0.5).toFixed(2));
      appState.simC2 = Number((appState.l2c ?? 2).toFixed(2));
      appState.showLp = false;
      selectStation('prologue');
    });
    host.appendChild(linkBtn);
  } else if (appState.stationId === 's5') {
    const link7 = document.createElement('button');
    link7.id = 'btnHandoffLocus7';
    link7.className = 'dock-pill view-active';
    link7.innerHTML = `<span class="key-badge">→8</span><span>${appState.lang === 'zh' ? '帶去四心：三線鎖外心 O' : 'Handoff to 4 Centres O'}</span>`;
    link7.addEventListener('click', () => {
      appState.centreFocus = 'O';
      selectStation('s7');
    });
    host.appendChild(link7);
    if (appState.locMode === 5) {
      const link2 = document.createElement('button');
      link2.className = 'dock-pill';
      link2.innerHTML = `<span class="key-badge">→3</span><span>${appState.lang === 'zh' ? '用配方睇頂點' : 'Check Vertex in Stn 3'}</span>`;
      link2.addEventListener('click', () => selectStation('s2'));
      host.appendChild(link2);
    }
  } else if (appState.stationId === 's6') {
    const linkSim = document.createElement('button');
    linkSim.id = 'btnHandoffCircle2';
    linkSim.className = 'dock-pill view-active';
    linkSim.innerHTML = `<span class="key-badge">→2</span><span>${appState.lang === 'zh' ? '聯立代入實戰' : 'Subst. in Stn 2'}</span>`;
    linkSim.addEventListener('click', () => {
      appState.simM1 = 1;
      appState.simC1 = Number((appState.cirC ?? 1).toFixed(2));
      selectStation('prologue');
    });
    host.appendChild(linkSim);
  }

  const trapBtn = document.createElement('button');
  trapBtn.id = 'btnQuickTrap';
  trapBtn.className = `dock-pill trap${appState.showTrap ? ' active' : ''}`;
  trapBtn.innerHTML = `<span class="key-badge">!</span><span>${d.quick.trap}</span>`;
  trapBtn.addEventListener('click', () => {
    appState.showTrap = !appState.showTrap;
    trapBtn.classList.toggle('active', appState.showTrap);
    syncSceneAndUI();
  });
  host.appendChild(trapBtn);
}

function buildStaticUI() {
  const d = UI_TEXT[appState.lang];
  document.documentElement.lang = appState.lang === 'zh' ? 'zh-HK' : 'en';
  document.getElementById('brandTitle').textContent = d.brand;
  document.getElementById('btnStoryMode').textContent = d.storyBtn;
  document.getElementById('btnStoryMode').classList.toggle('story-active', appState.storyMode);
  document.getElementById('btnGuideDrawer').textContent = d.guideBtn;
  document.getElementById('btnLangToggle').textContent = d.langBtn;
  document.getElementById('btnQuizShort').textContent = d.quizShortcut;
  document.getElementById('assumptionsBar').textContent = d.assumptions;
  document.getElementById('secLocusTableTitle').textContent = d.locusTableTitle;
  document.getElementById('btnQuizHint').textContent = d.quizHintBtn;
  document.getElementById('storyTryTag').textContent = d.storyTry;
  document.getElementById('btnStorySkip').textContent = d.storySkip;
  document.getElementById('btnStoryPrev').textContent = d.storyPrev;
  document.getElementById('btnStoryNext').textContent = d.storyNext;

  document.getElementById('btnToggleHud').textContent = d.toggleHud;
  document.getElementById('btnToggleChain').textContent = d.toggleChain;
  document.getElementById('hudTitle').textContent = d.hudTitle;
  document.getElementById('chainPopTitle').textContent = d.toggleChain;

  document.querySelectorAll('[data-lens]').forEach((b) => {
    b.textContent = d.lenses[b.dataset.lens];
    b.classList.toggle('active', b.dataset.lens === appState.activeLens);
  });

  // Dock Row 1: 1-8 numbered stations + far-right Overview
  const dockStations = document.getElementById('dockStations');
  dockStations.innerHTML = '';
  STATIONS.forEach((s, idx) => {
    const b = document.createElement('button');
    b.className = 'dock-pill';
    b.dataset.stidDock = s.id;
    b.innerHTML = `<span class="key-badge" style="box-shadow: inset 0 0 0 1px ${s.col}88;">${idx + 1}</span><span>${s[appState.lang].title}</span>`;
    b.addEventListener('click', () => selectStation(s.id));
    dockStations.appendChild(b);
  });

  const ovBtn = document.createElement('button');
  ovBtn.className = 'dock-pill overview';
  ovBtn.dataset.dockOverview = 'cosmos';
  ovBtn.innerHTML = `<span class="key-badge">✦</span><span>${d.overviewBtn}</span>`;
  ovBtn.addEventListener('click', () => setViewMode('cosmos'));
  dockStations.appendChild(ovBtn);

  // Dock Row 2 labels (A-F)
  document.querySelectorAll('[data-dock-view]').forEach((b) => {
    const key = b.dataset.dockView;
    const lblEl = b.querySelector('.lbl');
    if (lblEl && d.dockViews[key]) lblEl.textContent = d.dockViews[key];
  });

  // Row 5 playback labels
  document.getElementById('btnSlowMo').textContent = d.playback.slow;
  document.getElementById('btnReplay').textContent = d.playback.replay;

  // Drawer tabs & panels
  document.getElementById('tabBtnRoutes').textContent = d.tabs.routes;
  document.getElementById('tabBtnDse').textContent = d.tabs.dse;
  document.getElementById('tabBtnQuiz').textContent = d.tabs.quiz;
  document.getElementById('secRoutesTitle').textContent = d.routesTitle;
  document.getElementById('secLpTitle').textContent = d.lpTitle;
  document.getElementById('secLpBody').textContent = d.lpBody;
  document.getElementById('btnLaunchLp').textContent = appState.lang === 'zh' ? '⚡ 跳去站點 2 實時開 LP 可行域' : '⚡ Open LP Region in Station 2';
  document.getElementById('secDseTitle').textContent = d.dseTableTitle;
  document.getElementById('secGlossaryTitle').textContent = d.glossaryTitle;
  document.getElementById('lblQuizSync').textContent = d.quizSyncLbl;
  document.getElementById('btnQuizPrev').textContent = d.quizPrev;
  document.getElementById('btnQuizDemo').textContent = d.quizDemo;
  document.getElementById('btnQuizNext').textContent = d.quizNext;

  // Routes R1-R4 inside Drawer
  const rList = document.getElementById('routesList');
  rList.innerHTML = '';
  ROUTES.forEach((r) => {
    const card = document.createElement('div');
    card.className = 'route-card';
    const loc = r[appState.lang];
    card.innerHTML = `
      <h4>${loc.name}</h4>
      <p>${loc.prob}</p>
      ${loc.paths.map((p) => `<div class="route-path">${p}</div>`).join('')}
      <button class="gold" style="margin-top:4px;">${appState.lang === 'zh' ? '▶ 即時於 3D 實驗室打開此路線' : '▶ Launch Route in 3D Lab'}</button>
    `;
    card.querySelector('button').addEventListener('click', () => {
      Object.assign(appState, r.applyState, { examHighlight: null, drawerOpen: false, activeExamId: null });
      rebuildSliders();
      rebuildDockSnaps();
      targetCameraForView();
      syncSceneAndUI();
    });
    rList.appendChild(card);
  });

  // DSE Matrix Table + Past Papers
  const dTbl = document.getElementById('dseMatrixTable');
  dTbl.innerHTML =
    `<tr><th>${appState.lang === 'zh' ? '站點' : 'Station'}</th><th>${appState.lang === 'zh' ? '卷別/出法' : 'Papers & Types'}</th></tr>` +
    PAST_PAPER_SLOTS.map((pp) => {
      const st = STATIONS.find((s) => s.id === pp.id);
      const t = appState.lang === 'zh' ? pp.typesZh : pp.typesEn;
      return `<tr><td><strong>${st[appState.lang].title}</strong><br/><span style="color:#94a3b8;">${pp.paperTags.join(', ')}</span></td><td>${t}<span class="pp-tag">${pp.verifiedRefs}</span></td></tr>`;
    }).join('');

  // Glossary
  document.getElementById('glossaryTable').innerHTML = GLOSSARY.map((g) => `<tr><td style="color:#fde68a;font-weight:700;">${g.zh}</td><td style="color:#93c5fd;">${g.en}</td></tr>`).join('');

  // Chain Bar
  const cb = document.getElementById('chainBar');
  cb.innerHTML = '';
  d.chain.forEach((label, idx) => {
    const btn = document.createElement('button');
    btn.className = 'chain-step';
    btn.textContent = label;
    btn.addEventListener('click', () => {
      appState.chainIdx = appState.chainIdx === idx ? -1 : idx;
      syncSceneAndUI();
    });
    cb.appendChild(btn);
  });

  renderLocusQuickTable();
  rebuildSliders();
  rebuildDockSnaps();
  refreshDockStamps();
  renderQuiz();
}

function renderLocusQuickTable() {
  const tbl = document.getElementById('locusDecisionTable');
  if (!tbl) return;
  const isZh = appState.lang === 'zh';
  tbl.innerHTML =
    `<tr><th>${isZh ? '題目條件關鍵字' : 'Condition'}</th><th>${isZh ? '軌跡形狀 / 真題' : 'Locus / Exam'}</th></tr>` +
    LOCUS_DECISION_TABLE.map(
      (r) =>
        `<tr data-loc-row="${r.type}"><td><span style="color:${r.col};font-weight:800;">●</span> ${isZh ? r.kwZh : r.kwEn}</td><td><strong>${
          isZh ? r.locusZh : r.locusEn
        }</strong><span class="pp-tag">${r.eq} · ${r.examTag}</span></td></tr>`
    ).join('');
  tbl.querySelectorAll('[data-loc-row]').forEach((row) =>
    row.addEventListener('click', () => {
      appState.stationId = 's5';
      appState.viewMode = 'station';
      appState.locMode = Number(row.dataset.locRow);
      appState.drawerOpen = false;
      rebuildSliders();
      rebuildDockSnaps();
      targetCameraForView();
      syncSceneAndUI();
    })
  );
}

function renderVerifyBanner() {
  const vb = document.getElementById('verifyBanner');
  if (!vb) return;
  const isCosmos = appState.viewMode === 'cosmos' || appState.viewMode === 'exam' || appState.viewMode === 'evolution';
  if (appState.stationId === 's5' && !isCosmos && solved.verifyZh) {
    vb.classList.remove('hidden', 'warn');
    const txt = appState.lang === 'zh' ? solved.verifyZh : solved.verifyEn;
    vb.innerHTML = `<span>${txt}</span><span class="err-pill">${appState.lang === 'zh' ? '誤差' : 'Err'} ${Number(solved.err || 0).toFixed(4)}</span>`;
    return;
  }
  if (appState.storyMode && appState.storySolved && STORY_BEATS[appState.storyIdx]?.goal) {
    const g = STORY_BEATS[appState.storyIdx].goal;
    vb.classList.remove('hidden', 'warn');
    vb.textContent = appState.lang === 'zh' ? g.doneZh : g.doneEn;
    return;
  }
  vb.classList.add('hidden');
}

function renderMiniChallenge() {
  const box = document.getElementById('miniChallengeBox');
  if (!box) return;
  const d = UI_TEXT[appState.lang];
  const isZh = appState.lang === 'zh';
  const isCosmos = appState.viewMode === 'cosmos' || appState.viewMode === 'exam' || appState.viewMode === 'evolution';

  if (appState.stationId === 's3' && appState.showOrderChallenge && !isCosmos) {
    box.classList.remove('hidden');
    const res = evalTransformOrder(appState.orderSeq);
    const seqNames = appState.orderSeq.map((k) => ORDER_CHALLENGE_CARDS.find((c) => c.key === k)?.[appState.lang] || k);
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
        <h4>${d.orderTitle}</h4>
        <button id="btnCloseMiniCh" class="pop-close">✕</button>
      </div>
      <div class="mini-sub">${isZh ? '按順序點選三張變換卡，睇最後係咪砌出 y = 2(x − 2)² + 3：' : 'Tap all 3 cards in order to build y = 2(x − 2)² + 3:'}</div>
      <div class="mini-chips">
        ${ORDER_CHALLENGE_CARDS.map((c) => `<button data-ord-key="${c.key}" class="${appState.orderSeq.includes(c.key) ? 'picked' : ''}" style="border-color:${c.col};">${c[appState.lang]}</button>`).join('')}
        <button id="btnResetOrder">${isZh ? '↺ 清空' : '↺ Reset'}</button>
      </div>
      <div class="mini-seq">${seqNames.length ? seqNames.join(' → ') : isZh ? '未選取任何步驟…' : 'Pick cards in sequence...'}</div>
      <div class="mini-result${appState.orderSeq.length === 3 && !res.isTarget ? ' fail' : ''}">
        ${isZh ? '目前結果' : 'Result'}：<strong>${res.eq}</strong> ${
      appState.orderSeq.length === 3
        ? res.isTarget
          ? isZh
            ? ' ✅ 完美答對！（向上平移必須放最後，先唔會被 2× 拉伸）'
            : ' ✅ Exact match! Up-shift stays last so Stretch 2× only scales prior terms.'
          : isZh
          ? ' ❌ 次序唔啱！因為「向上 3」排咗喺「拉長 2×」前面，變咗 +6！'
          : ' ❌ Wrong order! Up-3 before Stretch 2× turned +3 into +6!'
        : ''
    }
      </div>
    `;
    box.querySelector('#btnCloseMiniCh').addEventListener('click', () => {
      appState.showOrderChallenge = false;
      rebuildDockSnaps();
      syncSceneAndUI();
    });
    box.querySelector('#btnResetOrder').addEventListener('click', () => {
      appState.orderSeq = [];
      appState.orderSolved = false;
      syncSceneAndUI();
    });
    box.querySelectorAll('[data-ord-key]').forEach((b) =>
      b.addEventListener('click', () => {
        const k = b.dataset.ordKey;
        if (appState.orderSeq.includes(k)) return;
        appState.orderSeq = [...appState.orderSeq, k];
        const r = evalTransformOrder(appState.orderSeq);
        appState.orderSolved = r.isTarget;
        appState.trH = -r.H;
        appState.trB = 1;
        appState.trA = r.A;
        appState.trK = r.K;
        if (r.isTarget) markStamp('s3');
        syncSceneAndUI();
      })
    );
    return;
  }

  if (appState.stationId === 's7' && appState.showCentreMatch && !isCosmos) {
    box.classList.remove('hidden');
    const allOk = CENTRE_MATCH_DATA.every((m) => appState.centreMatches[m.id] === m.id);
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
        <h4>${d.matchTitle}</h4>
        <button id="btnCloseMiniCh" class="pop-close">✕</button>
      </div>
      <div class="mini-sub">${isZh ? '將左邊幾何定義配對正確嘅「心」(O / I / G / H)：' : 'Match each geometric property to the right Centre (O / I / G / H):'}</div>
      <div class="match-grid">
        ${CENTRE_MATCH_DATA.map((row) => {
          const picked = appState.centreMatches[row.id];
          return `<div class="match-row">
            <span style="color:#e2e8f0;">${isZh ? row.condZh : row.condEn}</span>
            <div class="match-opts">${['O', 'I', 'G', 'H']
              .map((opt) => `<button data-m-row="${row.id}" data-m-val="${opt}" class="${picked === opt ? (opt === row.id ? 'ok' : 'bad') : ''}">${opt}</button>`)
              .join('')}</div>
          </div>`;
        }).join('')}
      </div>
      ${
        allOk
          ? `<div class="mini-result">${isZh ? '✅ 四心全中！按緊上面 O / I / G / H 逐顆解剖。' : '✅ All 4 Centres matched!'}</div>`
          : ''
      }
    `;
    box.querySelector('#btnCloseMiniCh').addEventListener('click', () => {
      appState.showCentreMatch = false;
      rebuildDockSnaps();
      syncSceneAndUI();
    });
    box.querySelectorAll('[data-m-row]').forEach((b) =>
      b.addEventListener('click', () => {
        const rid = b.dataset.mRow;
        const val = b.dataset.mVal;
        appState.centreMatches = { ...appState.centreMatches, [rid]: val };
        appState.centreFocus = val;
        appState.centreMatchSolved = CENTRE_MATCH_DATA.every((m) => appState.centreMatches[m.id] === m.id);
        if (appState.centreMatchSolved) markStamp('s7');
        syncSceneAndUI();
      })
    );
    return;
  }

  box.classList.add('hidden');
}

function enterStoryBeat(idx) {
  const clamped = Math.max(0, Math.min(STORY_BEATS.length - 1, idx));
  appState.storyMode = true;
  appState.storyIdx = clamped;
  appState.storySolved = false;
  const beat = STORY_BEATS[clamped];
  if (beat.setup) {
    Object.assign(appState, beat.setup, { examHighlight: null, activeExamId: null, drawerOpen: false });
  } else {
    appState.viewMode = beat.viewMode || 'cosmos';
    appState.stationId = 's1';
    appState.planMode = false;
    appState.gardenMode = false;
    appState.showOrderChallenge = false;
    appState.showCentreMatch = false;
  }
  rebuildSliders();
  rebuildDockSnaps();
  targetCameraForView();
  syncSceneAndUI();
}

function checkStoryGoal() {
  if (!appState.storyMode) return;
  const beat = STORY_BEATS[appState.storyIdx];
  if (!beat) return;
  if (!beat.goal) {
    appState.storySolved = true;
    return;
  }
  if (!appState.storySolved && beat.goal.check(appState, solved)) {
    appState.storySolved = true;
    markStamp(beat.stationId);
  }
}

function renderStoryBar() {
  const bar = document.getElementById('storyBar');
  const btnMode = document.getElementById('btnStoryMode');
  if (btnMode) btnMode.classList.toggle('story-active', appState.storyMode);
  if (!bar) return;
  if (!appState.storyMode) {
    bar.classList.add('hidden');
    return;
  }
  bar.classList.remove('hidden');
  const beat = STORY_BEATS[appState.storyIdx] || STORY_BEATS[0];
  const isZh = appState.lang === 'zh';
  document.getElementById('storyStepTag').textContent = `Story ${appState.storyIdx + 1} / ${STORY_BEATS.length}`;
  document.getElementById('storySubText').textContent = isZh ? beat.zh : beat.en;
  document.getElementById('btnStoryPrev').disabled = appState.storyIdx <= 0;
  document.getElementById('btnStoryNext').textContent =
    appState.storyIdx >= STORY_BEATS.length - 1 ? (isZh ? '✅ 完成故事' : '✅ Finish') : UI_TEXT[appState.lang].storyNext;

  const goalRow = document.getElementById('storyGoalRow');
  if (!beat.goal) {
    goalRow.classList.add('hidden');
    document.getElementById('btnStoryNext').disabled = false;
  } else {
    goalRow.classList.remove('hidden');
    goalRow.classList.toggle('done', appState.storySolved);
    document.getElementById('storyTryTag').textContent = appState.storySolved ? 'DONE' : UI_TEXT[appState.lang].storyTry;
    document.getElementById('storyHintText').textContent = appState.storySolved
      ? isZh
        ? beat.goal.doneZh
        : beat.goal.doneEn
      : isZh
      ? beat.goal.hintZh
      : beat.goal.hintEn;
    document.getElementById('btnStorySkip').style.display = appState.storySolved ? 'none' : 'inline-flex';
    document.getElementById('btnStoryNext').disabled = !appState.storySolved;
  }
}

function syncSceneAndUI() {
  solved = solveStation(appState);
  scene3d.rebuild(appState, solved);
  const d = UI_TEXT[appState.lang];
  const st = activeStationObj();
  const isCosmos = appState.viewMode === 'cosmos';
  const isSpecial = isCosmos || appState.viewMode === 'exam' || appState.viewMode === 'evolution';

  // Header Lenses
  document.querySelectorAll('[data-lens]').forEach((b) => b.classList.toggle('active', b.dataset.lens === appState.activeLens));

  // Dock Row 1: 1-8 + Overview
  document.querySelectorAll('[data-stid-dock]').forEach((b) => {
    b.classList.toggle('active', !isCosmos && appState.viewMode !== 'exam' && appState.viewMode !== 'evolution' && b.dataset.stidDock === appState.stationId);
  });
  const ovBtn = document.querySelector('[data-dock-overview]');
  if (ovBtn) ovBtn.classList.toggle('active', isCosmos);

  // Dock Row 2: A-F Views
  document.querySelectorAll('[data-dock-view]').forEach((b) => {
    const key = b.dataset.dockView;
    let on = false;
    if (key === 'dim3d') on = appState.dimMode === '3d' && !isSpecial;
    else if (key === 'dim2d') on = appState.dimMode === '2d' && !isSpecial;
    else if (key === 'pins') on = appState.showPins;
    else on = appState.viewMode === key;
    b.classList.toggle('view-active', on);
  });

  // Dock Row 4: Horizontal Sliders visibility
  const slWrap = document.getElementById('dynamicSliders');
  slWrap.classList.toggle('hidden', isSpecial);
  for (const sp of st.sliders) {
    const el = document.getElementById(`val_${sp.key}`);
    if (el) el.textContent = Number(appState[sp.key]).toFixed(sp.step < 0.1 ? 2 : sp.step < 1 ? 2 : 0);
    const inp = document.querySelector(`[data-sl="${sp.key}"]`);
    if (inp) inp.value = appState[sp.key];
  }

  // Row 5: Playback & Scrubber
  document.getElementById('btnQuickPlay').textContent = appState.playing ? d.playback.pause : d.playback.play;
  document.getElementById('btnSlowMo').classList.toggle('active', appState.slowMo);
  const scr = document.getElementById('scrubberRange');
  scr.value = String(Math.round(appState.scrubPct));
  document.getElementById('scrubberVal').textContent = `${Math.round(appState.scrubPct)}%`;

  // Scale Badge
  document.getElementById('scaleBadgeText').textContent =
    isCosmos || appState.viewMode === 'exam' ? d.scaleBadge.cosmos : appState.dimMode === '3d' || appState.viewMode === 'evolution' ? d.scaleBadge.station3d : d.scaleBadge.station2d;

  // Top-right Collapsible Info Panels
  const hud = document.getElementById('hudFormula');
  hud.classList.toggle('hidden', !appState.showHud);
  document.getElementById('btnToggleHud').classList.toggle('active', appState.showHud);
  const badge = document.getElementById('hudSyllabusBadge');
  badge.textContent = st.form;
  badge.classList.toggle('nf', st.nf);

  if (isCosmos || appState.viewMode === 'exam') {
    document.getElementById('hudEq').textContent =
      appState.lang === 'zh'
        ? '北斗七星指極星圖：站 1 直線由一點出發 → 站 2 聯立交點 → 歸於北極四心'
        : 'Big Dipper + Polaris Map: Stn 1 Line from 1 Point → Stn 2 Simultaneous → Polaris 4 Centres';
    document.getElementById('hudSub').textContent =
      appState.lang === 'zh' ? '點擊星圖中任意恆星站點或底部 1–8，即刻進入專屬互動實驗！' : 'Click any constellation star or bottom 1–8 to dive into its 3D/2D lab!';
    document.getElementById('hudTrap').textContent = d.tipFloat;
  } else if (appState.viewMode === 'evolution') {
    document.getElementById('hudEq').textContent = 'Degree 1 (y=x+1)  →  Degree 2 (y=ax²)  →  Circle (x²+y²=r²)';
    document.getElementById('hudSub').textContent =
      appState.lang === 'zh' ? '由一次直線升至二次拋物線與圓，拖曳 3D 觀察不同次數嘅幾何進化。' : 'Orbit in 3D to compare linear, parabolic, and circular equations.';
    document.getElementById('hudTrap').textContent = st[appState.lang].trap;
  } else {
    document.getElementById('hudEq').textContent = appState.lang === 'zh' ? solved.eqZh : solved.eqEn;
    document.getElementById('hudSub').textContent = appState.lang === 'zh' ? solved.subZh : solved.subEn;
    document.getElementById('hudTrap').textContent = st[appState.lang].trap;
  }

  // Chain Popover
  document.getElementById('chainPopover').classList.toggle('hidden', !appState.showChain);
  document.getElementById('btnToggleChain').classList.toggle('active', appState.showChain);
  document.querySelectorAll('.chain-step').forEach((b, idx) => b.classList.toggle('active', idx === appState.chainIdx));
  const cn = document.getElementById('chainNote');
  if (appState.chainIdx >= 0) {
    cn.textContent = `${d.chain[appState.chainIdx]}：${d.chainDescs[appState.chainIdx]}`;
    cn.classList.remove('hidden');
  } else {
    cn.classList.add('hidden');
  }

  // Pin Popover
  const pop = document.getElementById('pinPopover');
  if (appState.selectedPin && PIN_INFO[appState.selectedPin]) {
    const info = PIN_INFO[appState.selectedPin][appState.lang];
    document.getElementById('pinPopTitle').textContent = d.pinPrefix + info.title;
    document.getElementById('pinPopBody').textContent = info.body;
    pop.classList.remove('hidden');
  } else {
    pop.classList.add('hidden');
  }

  // Side Drawer
  document.getElementById('sideDrawer').classList.toggle('hidden', !appState.drawerOpen);
  document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === appState.activeTab));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('hidden', p.id !== `panel-${appState.activeTab}`));

  // P0/P1/P2 Verify Banner, Mini-Challenge, Story Mode & Completion Stamps
  checkStoryGoal();
  renderVerifyBanner();
  renderMiniChallenge();
  renderStoryBar();
  refreshDockStamps();
}

let lastOverlaySig = '';
function renderOverlay() {
  const proj = scene3d.getProjectedOverlay();
  const sig = `${appState.viewMode}_${appState.stationId}_${appState.activeLens}_${appState.examHighlight?.join(',') || ''}_${appState.lang}_${appState.showPins}_${proj.labels.length}_${proj.pins.length}`;
  if (sig !== lastOverlaySig) {
    lastOverlaySig = sig;
    overlayLayer.innerHTML = '';

    for (const s of proj.stations) {
      const meta = STATIONS.find((x) => x.id === s.id);
      const btn = document.createElement('button');
      btn.className = `station-card-3d dir-${meta.labelDir || 'bottom'}${meta.isPolaris ? ' polaris' : ''}${s.lit ? '' : ' dimmed'}`;
      btn.dataset.stidCard = s.id;
      btn.style.borderColor = meta.col;
      btn.innerHTML = `<div class="st-num" style="color:${meta.col};">${meta.num} · ${meta.form}</div><div class="st-title">${meta[appState.lang].title}</div><div class="st-star">${meta.starName[appState.lang]}</div>`;
      btn.addEventListener('click', () => selectStation(meta.id));
      overlayLayer.appendChild(btn);
    }

    proj.labels.forEach((l, i) => {
      const el = document.createElement('div');
      el.className = 'lbl-3d';
      el.dataset.lblIdx = String(i);
      el.style.color = l.color;
      el.style.borderColor = l.color.startsWith('#') && l.color.length === 7 ? `${l.color}88` : l.color;
      el.textContent = l.text;
      overlayLayer.appendChild(el);
    });

    for (const p of proj.pins) {
      const b = document.createElement('button');
      b.className = `pin-3d ${p.kind}`;
      b.dataset.pinKey = p.id;
      b.textContent = p.kind === 'trap' ? '!' : '★';
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        appState.selectedPin = appState.selectedPin === p.id ? null : p.id;
        if (p.kind === 'trap') appState.showTrap = true;
        rebuildDockSnaps();
        syncSceneAndUI();
      });
      overlayLayer.appendChild(b);
    }
  }

  for (const s of proj.stations) {
    const el = overlayLayer.querySelector(`[data-stid-card="${s.id}"]`);
    if (el) {
      el.style.display = s.visible ? 'block' : 'none';
      el.style.left = `${s.x.toFixed(1)}px`;
      el.style.top = `${s.y.toFixed(1)}px`;
    }
  }
  proj.labels.forEach((l, i) => {
    const el = overlayLayer.querySelector(`[data-lbl-idx="${i}"]`);
    if (el) {
      el.style.display = l.visible ? 'block' : 'none';
      el.style.left = `${l.x.toFixed(1)}px`;
      el.style.top = `${l.y.toFixed(1)}px`;
    }
  });
  for (const p of proj.pins) {
    const el = overlayLayer.querySelector(`[data-pin-key="${p.id}"]`);
    if (el) {
      el.style.display = appState.showPins && p.visible ? 'flex' : 'none';
      el.style.left = `${p.x.toFixed(1)}px`;
      el.style.top = `${p.y.toFixed(1)}px`;
    }
  }
}

function setTab(tab) {
  appState.activeTab = tab;
  appState.drawerOpen = true;
  syncSceneAndUI();
}

function setViewMode(vm) {
  appState.viewMode = vm;
  appState.playing = false;
  if (vm === 'coordBox') {
    appState.stationId = 's4';
    appState.examHighlight = null;
    appState.activeExamId = null;
  } else if (vm === 'centres') {
    appState.stationId = 's7';
    appState.examHighlight = null;
    appState.activeExamId = null;
  } else if (vm === 'exam' && !appState.examHighlight) {
    appState.activeExamId = EXAM_MODES[0].id;
    appState.examHighlight = EXAM_MODES[0].stations;
  } else if (vm === 'cosmos') {
    appState.examHighlight = null;
    appState.activeExamId = null;
  }
  rebuildSliders();
  rebuildDockSnaps();
  targetCameraForView();
  syncSceneAndUI();
}

function renderQuiz() {
  const qObj = QUIZ_BANK[appState.quizIndex];
  const loc = qObj[appState.lang];
  const chosen = appState.quizAnswers[qObj.id];
  document.getElementById('quizMeta').textContent =
    appState.lang === 'zh' ? `HKDSE Compulsory 實戰題 ${appState.quizIndex + 1} / ${QUIZ_BANK.length}` : `HKDSE Compulsory Q${appState.quizIndex + 1} / ${QUIZ_BANK.length}`;
  const pctBadge = document.getElementById('quizPctBadge');
  if (pctBadge) {
    pctBadge.textContent = qObj.pct
      ? appState.lang === 'zh'
        ? `${qObj.sourceBadge || 'DSE'} · 答對率 ${qObj.pct}`
        : `${qObj.sourceBadge || 'DSE'} · ${qObj.pct} right`
      : qObj.stationId.toUpperCase();
  }
  document.getElementById('quizQ').textContent = loc.q;
  const hintBox = document.getElementById('quizHintBox');
  if (hintBox) {
    const hText = loc.hint || (loc.explain ? loc.explain.split('！')[0] : '');
    hintBox.textContent = hText;
    hintBox.classList.toggle('hidden', !appState.quizHintShown || !hText);
  }

  const optsEl = document.getElementById('quizOpts');
  optsEl.innerHTML = '';
  loc.opts.forEach((opt, idx) => {
    const b = document.createElement('button');
    b.className = 'quiz-opt';
    b.textContent = `${String.fromCharCode(65 + idx)}.  ${opt}`;
    if (chosen !== undefined) {
      if (idx === qObj.ans) b.classList.add('correct');
      else if (idx === chosen) b.classList.add('wrong');
    }
    b.addEventListener('click', () => {
      appState.quizAnswers[qObj.id] = idx;
      if (idx === qObj.ans) markStamp(qObj.stationId);
      if (appState.quizSync) {
        Object.assign(appState, qObj.setup, { examHighlight: null });
        if (idx !== qObj.ans) appState.showTrap = true;
        rebuildSliders();
        rebuildDockSnaps();
        targetCameraForView();
        syncSceneAndUI();
      }
      renderQuiz();
    });
    optsEl.appendChild(b);
  });

  const fb = document.getElementById('quizFb');
  if (chosen !== undefined) {
    fb.textContent = loc.explain;
    fb.classList.remove('hidden');
  } else {
    fb.classList.add('hidden');
  }
}

// Wire Header & Top-right Toggles
document.querySelectorAll('[data-lens]').forEach((b) =>
  b.addEventListener('click', () => {
    appState.activeLens = b.dataset.lens;
    appState.viewMode = 'cosmos';
    appState.examHighlight = null;
    appState.activeExamId = null;
    rebuildDockSnaps();
    targetCameraForView();
    syncSceneAndUI();
  })
);
document.getElementById('btnGuideDrawer').addEventListener('click', () => setTab('routes'));
document.getElementById('btnQuizShort').addEventListener('click', () => setTab('quiz'));
document.getElementById('btnCloseDrawer').addEventListener('click', () => {
  appState.drawerOpen = false;
  syncSceneAndUI();
});
document.getElementById('btnLangToggle').addEventListener('click', () => {
  appState.lang = appState.lang === 'zh' ? 'en' : 'zh';
  try {
    localStorage.setItem(STORAGE_LANG_KEY, appState.lang);
  } catch {
    // ignore
  }
  buildStaticUI();
  syncSceneAndUI();
});

document.getElementById('btnToggleHud').addEventListener('click', () => {
  appState.showHud = !appState.showHud;
  syncSceneAndUI();
});
document.getElementById('btnCloseHud').addEventListener('click', () => {
  appState.showHud = false;
  syncSceneAndUI();
});
document.getElementById('btnToggleChain').addEventListener('click', () => {
  appState.showChain = !appState.showChain;
  syncSceneAndUI();
});
document.getElementById('btnCloseChain').addEventListener('click', () => {
  appState.showChain = false;
  syncSceneAndUI();
});
document.getElementById('btnClosePin').addEventListener('click', () => {
  appState.selectedPin = null;
  syncSceneAndUI();
});

// Wire Dock Row 2 (A-F Views & Modes)
document.querySelectorAll('[data-dock-view]').forEach((b) =>
  b.addEventListener('click', () => {
    const key = b.dataset.dockView;
    if (key === 'dim3d' || key === 'dim2d') {
      appState.dimMode = key === 'dim3d' ? '3d' : '2d';
      if (['cosmos', 'exam', 'evolution'].includes(appState.viewMode)) {
        appState.viewMode = appState.stationId === 's7' ? 'centres' : 'station';
      }
      rebuildSliders();
      rebuildDockSnaps();
      targetCameraForView();
      syncSceneAndUI();
    } else if (key === 'pins') {
      appState.showPins = !appState.showPins;
      syncSceneAndUI();
    } else {
      setViewMode(key);
    }
  })
);

// Wire Dock Row 5 (Playback & Scrubber)
document.getElementById('btnQuickPlay').addEventListener('click', () => {
  if (appState.viewMode === 'cosmos' || appState.viewMode === 'exam' || appState.viewMode === 'evolution') {
    selectStation('s1');
    appState.scrubPct = 0;
  }
  appState.playing = !appState.playing;
  syncSceneAndUI();
});
document.getElementById('btnSlowMo').addEventListener('click', () => {
  appState.slowMo = !appState.slowMo;
  syncSceneAndUI();
});
document.getElementById('btnReplay').addEventListener('click', () => {
  appState.playing = false;
  appState.scrubPct = 0;
  applyScrubPhase(0);
  targetCameraForView();
  syncSceneAndUI();
});
document.getElementById('scrubberRange').addEventListener('input', (e) => {
  appState.playing = false;
  appState.scrubPct = Number(e.target.value);
  applyScrubPhase(appState.scrubPct / 100);
  syncSceneAndUI();
});

// Wire Drawer Tabs, LP Shortcut & Quiz Buttons
document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
document.getElementById('btnLaunchLp').addEventListener('click', () => {
  appState.stationId = 'prologue';
  appState.viewMode = 'station';
  appState.drawerOpen = false;
  applySnap('sim_lp');
  rebuildDockSnaps();
  targetCameraForView();
  syncSceneAndUI();
});
document.getElementById('chkQuizSync').addEventListener('change', (e) => {
  appState.quizSync = e.target.checked;
});
document.getElementById('btnQuizPrev').addEventListener('click', () => {
  appState.quizIndex = (appState.quizIndex - 1 + QUIZ_BANK.length) % QUIZ_BANK.length;
  appState.quizHintShown = false;
  if (appState.quizSync) {
    Object.assign(appState, QUIZ_BANK[appState.quizIndex].setup, { showTrap: false, examHighlight: null });
    rebuildSliders();
    rebuildDockSnaps();
    targetCameraForView();
    syncSceneAndUI();
  }
  renderQuiz();
});
document.getElementById('btnQuizNext').addEventListener('click', () => {
  appState.quizIndex = (appState.quizIndex + 1) % QUIZ_BANK.length;
  appState.quizHintShown = false;
  if (appState.quizSync) {
    Object.assign(appState, QUIZ_BANK[appState.quizIndex].setup, { showTrap: false, examHighlight: null });
    rebuildSliders();
    rebuildDockSnaps();
    targetCameraForView();
    syncSceneAndUI();
  }
  renderQuiz();
});
document.getElementById('btnQuizHint').addEventListener('click', () => {
  appState.quizHintShown = !appState.quizHintShown;
  renderQuiz();
});
document.getElementById('btnStoryMode').addEventListener('click', () => {
  if (appState.storyMode) {
    appState.storyMode = false;
    syncSceneAndUI();
  } else {
    enterStoryBeat(0);
  }
});
document.getElementById('btnStoryPrev').addEventListener('click', () => enterStoryBeat(appState.storyIdx - 1));
document.getElementById('btnStoryNext').addEventListener('click', () => {
  if (appState.storyIdx >= STORY_BEATS.length - 1) {
    appState.storyMode = false;
    syncSceneAndUI();
  } else {
    enterStoryBeat(appState.storyIdx + 1);
  }
});
document.getElementById('btnStorySkip').addEventListener('click', () => {
  appState.storySolved = true;
  if (STORY_BEATS[appState.storyIdx]?.stationId) markStamp(STORY_BEATS[appState.storyIdx].stationId);
  syncSceneAndUI();
});
document.getElementById('btnStoryClose').addEventListener('click', () => {
  appState.storyMode = false;
  syncSceneAndUI();
});

// Direct Canvas 3D/2D Handle Dragging (p1, p2, locP, cirLine, triA, triB, triC)
let activeDragId = null;
const clampVal = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function handleCanvasDrag(dragId, wx, wy) {
  if (dragId === 'p1') {
    appState.p1x = clampVal(Math.round(wx * 4) / 4, -3, 3);
    appState.p1y = clampVal(Math.round(wy * 4) / 4, -3, 3);
  } else if (dragId === 'p2') {
    appState.p2x = clampVal(Math.round(wx * 4) / 4, -3, 4);
    appState.p2y = clampVal(Math.round(wy * 4) / 4, -3, 5);
  } else if (dragId === 'locP') {
    const m = appState.locMode ?? 0;
    if (m === 0) {
      let ang = Math.atan2(wy, wx);
      if (appState.s5Semi) {
        if (wy < 0) ang = ang > 0 ? Math.PI : 0;
        appState.trailU = clampVal((ang - 0.25) / (Math.PI - 0.5), 0.05, 1.0);
      } else {
        if (ang < 0) ang += Math.PI * 2;
        appState.trailU = clampVal(ang / (Math.PI * 2), 0.05, 1.0);
      }
    } else if (m === 1) {
      appState.s5Branch = wy >= 0 ? 1 : -1;
      appState.trailU = clampVal((wx / 3.8 + 1) * 0.5, 0.05, 1.0);
    } else if (m === 2) {
      appState.trailU = clampVal((wx / 3.8 + 1) * 0.5, 0.05, 1.0);
    } else if (m === 3) {
      appState.trailU = clampVal((wy / 3.2 + 1) * 0.5, 0.05, 1.0);
    } else if (m === 4) {
      const s = Math.abs(wy - wx) <= Math.abs(wy + wx) ? ((appState.s5Branch = 1), (wx + wy) * 0.5) : ((appState.s5Branch = -1), (wx - wy) * 0.5);
      appState.trailU = clampVal((s / 3.1 + 1) * 0.5, 0.05, 1.0);
    } else {
      appState.trailU = clampVal((wx / 3.5 + 1) * 0.5, 0.05, 1.0);
    }
  } else if (dragId === 'cirLine') {
    let c = wy / 0.65;
    const tanC = (appState.cirR ?? 5) * Math.SQRT2;
    if (Math.abs(c - tanC) < 0.4) c = Number(tanC.toFixed(2));
    else if (Math.abs(c + tanC) < 0.4) c = Number((-tanC).toFixed(2));
    appState.cirC = clampVal(Number(c.toFixed(2)), -6, 8);
  } else if (dragId === 'triA' || dragId === 'triB' || dragId === 'triC') {
    const S = 0.54;
    const vx = clampVal(Math.round(((wx + 1.2) / S) * 4) / 4, -5, 9);
    const vy = clampVal(Math.round(((wy + 1.2) / S) * 4) / 4, -4, 9.5);
    if (dragId === 'triA') {
      appState.triAx = vx;
      appState.triAy = vy;
    } else if (dragId === 'triB') {
      appState.triBx = vx;
      appState.triBy = vy;
    } else {
      appState.triCx = vx;
      appState.triCy = vy;
    }
  }
  appState.playing = false;
  markStamp(appState.stationId);
  syncSceneAndUI();
}

canvas3d.addEventListener(
  'pointerdown',
  (e) => {
    const rect = canvas3d.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const handles = scene3d.getDragHandles();
    let best = null;
    let bestDist = Infinity;
    for (const h of handles) {
      if (!h.visible) continue;
      const dist = Math.hypot(h.x - px, h.y - py);
      if (dist <= (h.radiusPx || 24) && dist < bestDist) {
        best = h;
        bestDist = dist;
      }
    }
    if (best) {
      activeDragId = best.id;
      controls.enabled = false;
      canvas3d.style.cursor = 'grabbing';
      e.stopPropagation();
    }
  },
  { capture: true }
);

window.addEventListener('pointermove', (e) => {
  if (activeDragId) {
    const pt = scene3d.screenToWorldPlane(e.clientX, e.clientY);
    if (pt) handleCanvasDrag(activeDragId, pt[0], pt[1]);
    return;
  }
  const handles = scene3d.getDragHandles();
  if (!handles.length) {
    canvas3d.style.cursor = 'default';
    return;
  }
  const rect = canvas3d.getBoundingClientRect();
  const px = e.clientX - rect.left;
  const py = e.clientY - rect.top;
  const over = handles.some((h) => h.visible && Math.hypot(h.x - px, h.y - py) <= (h.radiusPx || 24));
  canvas3d.style.cursor = over ? 'grab' : 'default';
});

const stopCanvasDrag = () => {
  if (activeDragId) {
    activeDragId = null;
    controls.enabled = true;
    canvas3d.style.cursor = 'default';
  }
};
window.addEventListener('pointerup', stopCanvasDrag);
window.addEventListener('pointercancel', stopCanvasDrag);

// Keyboard Shortcuts (Space, 1-8 stations, 0 overview, Left/Right Story nav)
window.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (e.code === 'Space') {
    e.preventDefault();
    document.getElementById('btnQuickPlay').click();
  } else if (e.key >= '1' && e.key <= '8') {
    const st = STATIONS[Number(e.key) - 1];
    if (st) selectStation(st.id);
  } else if (e.key === '0') {
    setViewMode('cosmos');
  } else if (appState.storyMode && e.key === 'ArrowRight') {
    if (appState.storyIdx < STORY_BEATS.length - 1 && (appState.storySolved || !STORY_BEATS[appState.storyIdx].goal)) {
      enterStoryBeat(appState.storyIdx + 1);
    }
  } else if (appState.storyMode && e.key === 'ArrowLeft') {
    if (appState.storyIdx > 0) enterStoryBeat(appState.storyIdx - 1);
  }
});
document.getElementById('btnQuizDemo').addEventListener('click', () => {
  Object.assign(appState, QUIZ_BANK[appState.quizIndex].setup, { showTrap: true, examHighlight: null });
  rebuildSliders();
  rebuildDockSnaps();
  targetCameraForView();
  syncSceneAndUI();
});

// Resize
let lastAspect = (viewport.clientWidth || 1280) / Math.max(1, viewport.clientHeight || 560);
new ResizeObserver(() => {
  const nw = viewport.clientWidth || 1280;
  const nh = viewport.clientHeight || 560;
  scene3d.resize(nw, nh);
  const newAspect = nw / Math.max(1, nh);
  if ((appState.viewMode === 'cosmos' || appState.viewMode === 'exam') && Math.abs(newAspect - lastAspect) > 0.12) {
    lastAspect = newAspect;
    targetCameraForView(true);
  }
}).observe(viewport);

// Init
buildStaticUI();
targetCameraForView(true);
syncSceneAndUI();

let lastNow = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastNow) * 0.001);
  lastNow = now;

  if (appState.playing) {
    const rate = appState.slowMo ? 0.5 : 1.0;
    appState.animT += dt * rate;
    appState.scrubPct = (appState.scrubPct + dt * rate * 22) % 100;
    const u = 0.5 - 0.5 * Math.cos(appState.animT * 1.4);
    if (appState.stationId === 's4') {
      appState.logMorph = u;
    } else if (appState.stationId === 's5') {
      appState.trailU = (appState.animT * 0.35) % 1.0;
    } else if (appState.stationId === 's7') {
      const k = 0.5 - 0.5 * Math.cos(appState.animT * 1.1);
      appState.triCx = -2.8 * k + 2.0 * (1 - k);
      appState.triCy = 5.8 * k + 7.8 * (1 - k);
    } else if (appState.stationId === 's6') {
      appState.cirC = 1 + (0.5 - 0.5 * Math.cos(appState.animT * 1.2)) * (5 * Math.SQRT2 - 1);
    } else {
      applyScrubPhase(appState.scrubPct / 100);
    }
    syncSceneAndUI();
  }

  if (camTween) {
    camTween.t = Math.min(camTween.dur, camTween.t + dt);
    const u = 1 - Math.pow(1 - camTween.t / camTween.dur, 3);
    scene3d.camera.position.lerpVectors(camTween.p0, camTween.p1, u);
    controls.target.lerpVectors(camTween.t0, camTween.t1, u);
    if (camTween.t >= camTween.dur) camTween = null;
  }

  controls.update();
  scene3d.render(now * 0.001);
  renderOverlay();
}

document.fonts.ready.then(() => {
  syncSceneAndUI();
  window.__interactiveReady = true;
  requestAnimationFrame(animate);
});

window.__mathMapDebug = {
  setState: (patch) => {
    Object.assign(appState, patch);
    buildStaticUI();
    targetCameraForView(true);
    syncSceneAndUI();
  },
  getState: () => ({ ...appState, solved }),
  applySnap,
  setTab,
  setViewMode,
  getDragHandles: () => scene3d.getDragHandles(),
  enterStoryBeat,
  markStamp,
};
