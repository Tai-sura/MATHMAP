import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { UI_TEXT, STATIONS, ROUTES, EXAM_MODES, PIN_INFO, GLOSSARY, QUIZ_BANK } from './mathMapData.js';
import { PAST_PAPER_SLOTS } from './pastPapers.js';
import { solveStation } from './mathMapSolver.js';
import { InteractiveMathMap3D } from './interactiveScene3d.js';

const STORAGE_LANG_KEY = 'dse-mathmap-lang';
const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi'];

function readLang() {
  try {
    const v = localStorage.getItem(STORAGE_LANG_KEY);
    return v === 'en' || v === 'zh' ? v : 'zh';
  } catch {
    return 'zh';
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
  l2m: -0.5,
  l2c: 2,
  qa: 1,
  qh: 2,
  qk: -1,
  qLineD: -1,
  trH: 2,
  trB: 1,
  trA: 1,
  trK: 0,
  logMorph: 1.0,
  logN: 2.0,
  logK: 2,
  logBase: 2,
  locMode: 0,
  trailU: 1.0,
  cirR: 5,
  cirC: 1,
  triCx: 0,
  triCy: 8,
  quizIndex: 0,
  quizAnswers: {},
  quizSync: true,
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

function selectStation(stationId) {
  appState.stationId = stationId;
  appState.viewMode = stationId === 's7' ? 'centres' : 'station';
  appState.selectedPin = null;
  appState.examHighlight = null;
  appState.activeExamId = null;
  appState.scrubPct = 0;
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
  if (snapId === 'sim_default') Object.assign(appState, { simM1: 2, simC1: -1, simM2: -1, simC2: 5, showLp: false });
  else if (snapId === 'sim_parallel') Object.assign(appState, { simM1: 1.5, simC1: 2, simM2: 1.5, simC2: -2, showLp: false });
  else if (snapId === 'sim_coincident') Object.assign(appState, { simM1: 1.5, simC1: 1, simM2: 1.5, simC2: 1, showLp: false });
  else if (snapId === 'sim_lp') Object.assign(appState, { simM1: 1.5, simC1: 3, simM2: -1.25, simC2: 4, showLp: true });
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
  }
  else if (snapId === 's2_r2') Object.assign(appState, { qa: 1, qh: 2, qk: -1, qLineD: -1 });
  else if (snapId === 's2_tan') Object.assign(appState, { qa: 1, qh: 2, qk: -1, qLineD: -3.25 });
  else if (snapId === 's3_left2') Object.assign(appState, { trH: 2, trB: 1, trA: 1, trK: 0, showTrap: true });
  else if (snapId === 's3_squeeze') Object.assign(appState, { trH: 0, trB: 2, trA: 1, trK: 0, showTrap: false });
  else if (snapId === 's3_reflectX') Object.assign(appState, { trH: 0, trB: 1, trA: -1, trK: 0, showTrap: false });
  else if (snapId === 's4_r3') Object.assign(appState, { logMorph: 1, logN: 2, logK: 2, logBase: 2 });
  else if (snapId === 's4_morph1') appState.logMorph = 1;
  else if (snapId === 's4_morph0') appState.logMorph = 0;
  else if (snapId === 's5_bisect') Object.assign(appState, { locMode: 0, trailU: 1.0, showTrap: false });
  else if (snapId === 's5_twoLines') Object.assign(appState, { locMode: 2, trailU: 1.0, showTrap: true });
  else if (snapId === 's5_perp') Object.assign(appState, { locMode: 3, trailU: 1.0, showTrap: false });
  else if (snapId === 's6_r4') Object.assign(appState, { cirR: 5, cirC: 1, showTrap: false });
  else if (snapId === 's6_tan') Object.assign(appState, { cirR: 5, cirC: Number((5 * Math.SQRT2).toFixed(2)), showTrap: false });
  else if (snapId === 's6_leadTrap') Object.assign(appState, { cirR: 4, cirC: 1, showTrap: true });
  else if (snapId === 's7_r1') Object.assign(appState, { triCx: 0, triCy: 8, showTrap: false });
  else if (snapId === 's7_acute') Object.assign(appState, { triCx: 2.5, triCy: 6.5, showTrap: false });
  else if (snapId === 's7_obtuse') Object.assign(appState, { triCx: -2.6, triCy: 5.8, showTrap: true });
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
      appState.stationId === 's1' &&
      ((sn.id === 's1_stage0' && appState.lineStage === 0) ||
        (sn.id === 's1_stage1' && appState.lineStage === 1) ||
        (sn.id === 's1_stage2_perp' && appState.lineStage === 2 && !curSolved.isPara) ||
        (sn.id === 's1_stage2_para' && appState.lineStage === 2 && curSolved.isPara));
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
  document.getElementById('btnGuideDrawer').textContent = d.guideBtn;
  document.getElementById('btnLangToggle').textContent = d.langBtn;
  document.getElementById('btnQuizShort').textContent = d.quizShortcut;
  document.getElementById('assumptionsBar').textContent = d.assumptions;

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

  rebuildSliders();
  rebuildDockSnaps();
  renderQuiz();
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
  document.getElementById('quizQ').textContent = loc.q;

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
  if (appState.quizSync) {
    Object.assign(appState, QUIZ_BANK[appState.quizIndex].setup, { showTrap: false, examHighlight: null });
    rebuildSliders();
    rebuildDockSnaps();
    targetCameraForView();
    syncSceneAndUI();
  }
  renderQuiz();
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
};
