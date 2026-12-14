import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { UI_TEXT, STATIONS, ROUTES, EXAM_MODES, PIN_INFO, GLOSSARY, QUIZ_BANK } from './mathMapData.js';
import { PAST_PAPER_SLOTS } from './pastPapers.js';
import { solveStation } from './mathMapSolver.js';
import { InteractiveMathMap3D } from './interactiveScene3d.js';

const STORAGE_LANG_KEY = 'dse-mathmap-lang';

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
  stationId: 'prologue',
  activeLens: 'all',
  activeTab: 'lab',
  dimMode: '2d', // 2d | 3d
  showTrap: false,
  showHud: true,
  showLp: false,
  playing: false,
  animT: 0,
  chainIdx: -1,
  selectedPin: null,
  examHighlight: null,
  activeExamId: null,
  // Station slider params
  simM1: 2,
  simC1: -1,
  simM2: -1,
  simC2: 5,
  l1m: 2,
  l1c: -1,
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
  width: viewport.clientWidth || 960,
  height: viewport.clientHeight || 680,
  bloomStrength: 1.12,
});

const controls = new OrbitControls(scene3d.camera, canvas3d);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 6;
controls.maxDistance = 36;

let camTween = null;
function targetCameraForView(instant = false) {
  let pos = [0, 0.5, 14.5];
  let tgt = [0, 0.4, 0];
  if (appState.viewMode === 'cosmos' || appState.viewMode === 'exam') {
    const aspect = scene3d.width / Math.max(1, scene3d.height);
    const isNarrow = scene3d.width < 600;
    const zDist = isNarrow
      ? 26.5
      : aspect < 1.28
      ? 16.2 * (1.28 / Math.max(0.88, aspect))
      : 16.0;
    pos = [-0.25, isNarrow ? 0.55 : 0.2, zDist];
    tgt = [-0.25, isNarrow ? 0.55 : 0.15, 0];
  } else if (appState.viewMode === 'evolution') {
    pos = [7.8, 3.8, 12.6];
    tgt = [0, 1.2, 0];
  } else if (appState.dimMode === '3d') {
    pos = [4.6, 3.8, 13.8];
    tgt = [0, 0.8, 0];
  } else {
    pos = [0, 0.8, 13.6];
    tgt = [0, 0.8, 0];
  }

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

function applySnap(snapId) {
  appState.playing = false;
  if (snapId === 'sim_default') Object.assign(appState, { simM1: 2, simC1: -1, simM2: -1, simC2: 5, showLp: false });
  else if (snapId === 'sim_parallel') Object.assign(appState, { simM1: 1.5, simC1: 2, simM2: 1.5, simC2: -2, showLp: false });
  else if (snapId === 'sim_coincident') Object.assign(appState, { simM1: 1.5, simC1: 1, simM2: 1.5, simC2: 1, showLp: false });
  else if (snapId === 'sim_lp') Object.assign(appState, { simM1: 1.5, simC1: 3, simM2: -1.25, simC2: 4, showLp: true });
  else if (snapId === 's1_perp') Object.assign(appState, { l1m: 2, l1c: -1, l2m: -0.5, l2c: 2, showTrap: false });
  else if (snapId === 's1_para') Object.assign(appState, { l1m: 1.5, l1c: 2, l2m: 1.5, l2c: -1.5, showTrap: false });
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
  syncSceneAndUI();
}

function rebuildSliders() {
  const st = activeStationObj();
  const host = document.getElementById('dynamicSliders');
  host.innerHTML = '';
  for (const sp of st.sliders) {
    const val = appState[sp.key];
    const row = document.createElement('div');
    row.className = 'slider-row';
    row.innerHTML = `
      <div class="slider-head">
        <span>${sp[appState.lang]}</span>
        <strong id="val_${sp.key}">${Number(val).toFixed(sp.step < 0.1 ? 2 : sp.step < 1 ? 2 : 0)}</strong>
      </div>
      <input type="range" min="${sp.min}" max="${sp.max}" step="${sp.step}" value="${val}" data-sl="${sp.key}" />
    `;
    row.querySelector('input').addEventListener('input', (e) => {
      appState.playing = false;
      appState[sp.key] = Number(e.target.value);
      syncSceneAndUI();
    });
    host.appendChild(row);
  }

  const snapWrap = document.getElementById('snapWrap');
  snapWrap.innerHTML = '';
  for (const sn of st.snaps) {
    const b = document.createElement('button');
    b.textContent = sn[appState.lang];
    b.addEventListener('click', () => applySnap(sn.id));
    snapWrap.appendChild(b);
  }
}

function buildStaticUI() {
  const d = UI_TEXT[appState.lang];
  document.documentElement.lang = appState.lang === 'zh' ? 'zh-HK' : 'en';
  document.getElementById('brandTitle').textContent = d.brand;
  document.getElementById('btnLangToggle').textContent = d.langBtn;
  document.getElementById('btnQuizShort').textContent = d.quizShortcut;
  document.getElementById('btnResetCam').textContent = d.resetCam;
  document.getElementById('assumptionsBar').textContent = d.assumptions;

  document.querySelectorAll('[data-lens]').forEach((b) => {
    b.textContent = d.lenses[b.dataset.lens];
    b.classList.toggle('active', b.dataset.lens === appState.activeLens);
  });
  document.querySelectorAll('[data-view]').forEach((b) => {
    b.textContent = d.views[b.dataset.view];
  });

  document.getElementById('tabBtnLab').textContent = d.tabs.lab;
  document.getElementById('tabBtnRoutes').textContent = d.tabs.routes;
  document.getElementById('tabBtnDse').textContent = d.tabs.dse;
  document.getElementById('tabBtnQuiz').textContent = d.tabs.quiz;

  document.getElementById('hudTitle').textContent = d.hudTitle;
  document.getElementById('secStationsTitle').textContent = d.stationListTitle;
  document.getElementById('secSlidersTitle').textContent = d.slidersTitle;
  document.getElementById('secSnapsTitle').textContent = d.snapsTitle;
  document.getElementById('secExamTitle').textContent = d.examTitle;
  document.getElementById('secRoutesTitle').textContent = d.routesTitle;
  document.getElementById('secLpTitle').textContent = d.lpTitle;
  document.getElementById('secLpBody').textContent = d.lpBody;
  document.getElementById('btnLaunchLp').textContent = appState.lang === 'zh' ? '⚡ 跳去序幕實時開 LP 可行域' : '⚡ Open LP Region in Prologue';
  document.getElementById('secDseTitle').textContent = d.dseTableTitle;
  document.getElementById('secGlossaryTitle').textContent = d.glossaryTitle;
  document.getElementById('lblQuizSync').textContent = d.quizSyncLbl;
  document.getElementById('btnQuizPrev').textContent = d.quizPrev;
  document.getElementById('btnQuizDemo').textContent = d.quizDemo;
  document.getElementById('btnQuizNext').textContent = d.quizNext;

  // Station Grid
  const stGrid = document.getElementById('stationGrid');
  stGrid.innerHTML = '';
  STATIONS.forEach((s) => {
    const b = document.createElement('button');
    b.className = 'st-btn';
    b.dataset.stid = s.id;
    b.innerHTML = `<div class="meta"><span>${s.num}</span><span>${s.form}</span></div><div class="name">${s[appState.lang].title}</div>`;
    b.addEventListener('click', () => {
      appState.stationId = s.id;
      appState.viewMode = s.id === 's7' ? 'centres' : 'station';
      appState.selectedPin = null;
      appState.examHighlight = null;
      rebuildSliders();
      targetCameraForView();
      syncSceneAndUI();
    });
    stGrid.appendChild(b);
  });

  // Exam Modes
  const exList = document.getElementById('examPresetList');
  exList.innerHTML = '';
  EXAM_MODES.forEach((ex) => {
    const b = document.createElement('button');
    b.dataset.exid = ex.id;
    b.style.textAlign = 'left';
    b.textContent = ex[appState.lang];
    b.addEventListener('click', () => {
      appState.activeExamId = ex.id;
      appState.examHighlight = ex.stations;
      appState.viewMode = 'exam';
      targetCameraForView();
      syncSceneAndUI();
    });
    exList.appendChild(b);
  });

  // Routes R1-R4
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
      Object.assign(appState, r.applyState, { examHighlight: null });
      setTab('lab');
      rebuildSliders();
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
  renderQuiz();
}

function syncSceneAndUI() {
  solved = solveStation(appState);
  scene3d.rebuild(appState, solved);
  const d = UI_TEXT[appState.lang];
  const st = activeStationObj();

  // View pills
  document.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === appState.viewMode));
  document.querySelectorAll('[data-lens]').forEach((b) => b.classList.toggle('active', b.dataset.lens === appState.activeLens));
  document.querySelectorAll('[data-stid]').forEach((b) => b.classList.toggle('active', b.dataset.stid === appState.stationId && appState.viewMode !== 'cosmos'));
  document.getElementById('examModeBox').classList.toggle('hidden', appState.viewMode !== 'exam');
  document.querySelectorAll('[data-exid]').forEach((b) => b.classList.toggle('active', b.dataset.exid === appState.activeExamId));

  // Sliders readouts
  for (const sp of st.sliders) {
    const el = document.getElementById(`val_${sp.key}`);
    if (el) el.textContent = Number(appState[sp.key]).toFixed(sp.step < 0.1 ? 2 : sp.step < 1 ? 2 : 0);
    const inp = document.querySelector(`[data-sl="${sp.key}"]`);
    if (inp) inp.value = appState[sp.key];
  }

  // Formula Telemetry HUD
  const hud = document.getElementById('hudFormula');
  hud.classList.toggle('hidden', !appState.showHud);
  const badge = document.getElementById('hudSyllabusBadge');
  badge.textContent = st.form;
  badge.classList.toggle('nf', st.nf);

  if (appState.viewMode === 'cosmos' || appState.viewMode === 'exam') {
    document.getElementById('hudEq').textContent =
      appState.lang === 'zh' ? '北斗七星指極星圖：序幕搖光出發 → 指極星直指北極四心' : 'Big Dipper + Polaris Map: Alkaid (Prologue) → Pointer Stars → Polaris (4 Centres)';
    document.getElementById('hudSub').textContent =
      appState.lang === 'zh' ? '點擊星圖中任意恆星站點，即刻俯衝進入專屬互動實驗！' : 'Click any constellation star to dive into its live 3D/2D lab!';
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

  // Quick Buttons
  document.getElementById('btnQuickPlay').textContent = appState.playing ? d.quick.pause : d.quick.play;
  document.getElementById('btnQuickDim').textContent = appState.dimMode === '2d' ? d.quick.dim3d : d.quick.dim2d;
  document.getElementById('btnQuickTrap').textContent = d.quick.trap;
  document.getElementById('btnQuickTrap').classList.toggle('active', appState.showTrap);
  document.getElementById('btnQuickHud').textContent = d.quick.hudToggle;
  document.getElementById('btnQuickHud').classList.toggle('active', appState.showHud);

  // Chain Bar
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
}

let lastOverlaySig = '';
function renderOverlay() {
  const proj = scene3d.getProjectedOverlay();
  const sig = `${appState.viewMode}_${appState.stationId}_${appState.activeLens}_${appState.examHighlight?.join(',') || ''}_${appState.lang}_${proj.labels.length}_${proj.pins.length}`;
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
      btn.addEventListener('click', () => {
        appState.stationId = meta.id;
        appState.viewMode = meta.id === 's7' ? 'centres' : 'station';
        appState.selectedPin = null;
        rebuildSliders();
        targetCameraForView();
        syncSceneAndUI();
      });
      overlayLayer.appendChild(btn);
    }

    proj.labels.forEach((l, i) => {
      const el = document.createElement('div');
      el.className = 'lbl-3d';
      el.dataset.lblIdx = String(i);
      el.style.color = l.color;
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
      el.style.display = p.visible ? 'flex' : 'none';
      el.style.left = `${p.x.toFixed(1)}px`;
      el.style.top = `${p.y.toFixed(1)}px`;
    }
  }
}

function setTab(tab) {
  appState.activeTab = tab;
  document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('hidden', p.id !== `panel-${tab}`));
}

function setViewMode(vm) {
  appState.viewMode = vm;
  if (vm === 'coordBox') {
    appState.stationId = 's4';
    appState.examHighlight = null;
  } else if (vm === 'centres') {
    appState.stationId = 's7';
    appState.examHighlight = null;
  } else if (vm === 'exam' && !appState.examHighlight) {
    appState.activeExamId = EXAM_MODES[0].id;
    appState.examHighlight = EXAM_MODES[0].stations;
  } else if (vm === 'cosmos') {
    appState.examHighlight = null;
    appState.activeExamId = null;
  }
  rebuildSliders();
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

// Wire Events
document.querySelectorAll('[data-lens]').forEach((b) =>
  b.addEventListener('click', () => {
    appState.activeLens = b.dataset.lens;
    appState.viewMode = 'cosmos';
    appState.examHighlight = null;
    targetCameraForView();
    syncSceneAndUI();
  })
);
document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => setViewMode(b.dataset.view)));
document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
document.getElementById('btnQuizShort').addEventListener('click', () => setTab('quiz'));
document.getElementById('btnResetCam').addEventListener('click', () => targetCameraForView());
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

document.getElementById('btnQuickPlay').addEventListener('click', () => {
  if (appState.viewMode === 'cosmos' || appState.viewMode === 'exam' || appState.viewMode === 'evolution') {
    appState.stationId = 's4';
    appState.viewMode = 'station';
    rebuildSliders();
    targetCameraForView();
  }
  appState.playing = !appState.playing;
  syncSceneAndUI();
});
document.getElementById('btnQuickDim').addEventListener('click', () => {
  appState.dimMode = appState.dimMode === '2d' ? '3d' : '2d';
  if (appState.viewMode === 'cosmos') appState.viewMode = 'station';
  targetCameraForView();
  syncSceneAndUI();
});
document.getElementById('btnQuickTrap').addEventListener('click', () => {
  appState.showTrap = !appState.showTrap;
  syncSceneAndUI();
});
document.getElementById('btnQuickHud').addEventListener('click', () => {
  appState.showHud = !appState.showHud;
  syncSceneAndUI();
});
document.getElementById('btnClosePin').addEventListener('click', () => {
  appState.selectedPin = null;
  syncSceneAndUI();
});
document.getElementById('btnLaunchLp').addEventListener('click', () => {
  appState.stationId = 'prologue';
  appState.viewMode = 'station';
  applySnap('sim_lp');
  setTab('lab');
  targetCameraForView();
});

document.getElementById('chkQuizSync').addEventListener('change', (e) => {
  appState.quizSync = e.target.checked;
});
document.getElementById('btnQuizPrev').addEventListener('click', () => {
  appState.quizIndex = (appState.quizIndex - 1 + QUIZ_BANK.length) % QUIZ_BANK.length;
  if (appState.quizSync) {
    Object.assign(appState, QUIZ_BANK[appState.quizIndex].setup, { showTrap: false, examHighlight: null });
    rebuildSliders();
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
    targetCameraForView();
    syncSceneAndUI();
  }
  renderQuiz();
});
document.getElementById('btnQuizDemo').addEventListener('click', () => {
  Object.assign(appState, QUIZ_BANK[appState.quizIndex].setup, { showTrap: true, examHighlight: null });
  rebuildSliders();
  targetCameraForView();
  syncSceneAndUI();
});

// Resize
let lastAspect = (viewport.clientWidth || 960) / Math.max(1, viewport.clientHeight || 680);
new ResizeObserver(() => {
  const nw = viewport.clientWidth || 960;
  const nh = viewport.clientHeight || 680;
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
    appState.animT += dt;
    if (appState.stationId === 's4') {
      appState.logMorph = 0.5 - 0.5 * Math.cos(appState.animT * 1.4);
      syncSceneAndUI();
    } else if (appState.stationId === 's5') {
      appState.trailU = (appState.animT * 0.35) % 1.0;
      syncSceneAndUI();
    } else if (appState.stationId === 's7') {
      const u = 0.5 - 0.5 * Math.cos(appState.animT * 1.1);
      appState.triCx = -2.8 * u + 2.0 * (1 - u);
      appState.triCy = 5.8 * u + 7.8 * (1 - u);
      syncSceneAndUI();
    } else if (appState.stationId === 's6') {
      appState.cirC = 1 + (0.5 - 0.5 * Math.cos(appState.animT * 1.2)) * (5 * Math.SQRT2 - 1);
      syncSceneAndUI();
    }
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
