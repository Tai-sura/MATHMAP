import * as THREE from 'three';
import { STATIONS } from './mathMapData.js';
import { fmtSig } from './mathMapSolver.js';
import { computeLogMorphPoints } from './mathMapMath.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const lerp = (a, b, t) => a + (b - a) * t;

const FULL_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const BLUR_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tSrc;
  uniform vec2 uDir;
  uniform float uThreshold;

  vec3 sampleBright(vec2 uv) {
    vec3 c = texture2D(tSrc, clamp(uv, 0.001, 0.999)).rgb;
    if (uThreshold > 0.0) {
      float lum = max(c.r, max(c.g, c.b));
      float w = smoothstep(uThreshold, uThreshold + 0.45, lum);
      return c * w;
    }
    return c;
  }

  void main() {
    vec3 sum = sampleBright(vUv) * 0.227027;
    sum += (sampleBright(vUv + uDir * 1.3846) + sampleBright(vUv - uDir * 1.3846)) * 0.316216;
    sum += (sampleBright(vUv + uDir * 3.2307) + sampleBright(vUv - uDir * 3.2307)) * 0.070270;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

const COMPOSITE_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tBase;
  uniform sampler2D tBloom;
  uniform float uBloomStrength;

  void main() {
    vec3 base = texture2D(tBase, vUv).rgb;
    vec3 bloom = texture2D(tBloom, vUv).rgb;
    vec3 col = base + bloom * uBloomStrength;
    float vig = 1.0 - smoothstep(0.60, 1.24, length((vUv - 0.5) * vec2(1.0, 0.78)));
    col *= (0.82 + 0.18 * vig);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function makeBokehTexture(inner, mid) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 1, 32, 32, 32);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.4, mid);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStarburstTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 1, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.22, 'rgba(255,232,165,0.94)');
  grad.addColorStop(0.5, 'rgba(245,180,60,0.3)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeDiffStarTexture() {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 192;
  const g = c.getContext('2d');
  const cx = 96;
  const cy = 96;
  const grad = g.createRadialGradient(cx, cy, 1, cx, cy, 94);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.16, 'rgba(255,246,214,0.92)');
  grad.addColorStop(0.42, 'rgba(180,220,255,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 192, 192);

  // Tapering 4-point diffraction spikes + subtle 45 deg cross glint
  const drawSpike = (ang, len, wid, alpha) => {
    g.save();
    g.translate(cx, cy);
    g.rotate(ang);
    const spG = g.createLinearGradient(-len, 0, len, 0);
    spG.addColorStop(0, 'rgba(255,255,255,0)');
    spG.addColorStop(0.5, `rgba(255,252,240,${alpha})`);
    spG.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = spG;
    g.beginPath();
    g.ellipse(0, 0, len, wid, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };
  drawSpike(0, 88, 2.2, 0.92);
  drawSpike(Math.PI / 2, 88, 2.2, 0.92);
  drawSpike(Math.PI / 4, 44, 1.3, 0.42);
  drawSpike(-Math.PI / 4, 44, 1.3, 0.42);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class InteractiveMathMap3D {
  constructor(canvas, { width = 960, height = 680, bloomStrength = 0.78 } = {}) {
    this.canvas = canvas;
    this.width = Math.max(2, Math.floor(width));
    this.height = Math.max(2, Math.floor(height));
    this.bloomStrength = bloomStrength;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#040914');
    this.scene.fog = new THREE.FogExp2('#040914', 0.008);

    this.camera = new THREE.PerspectiveCamera(44, this.width / this.height, 0.1, 180);
    this.camera.position.set(0, 0.6, 15.8);

    this.orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadGeo = new THREE.PlaneGeometry(2, 2);
    this.blurMat = new THREE.ShaderMaterial({
      vertexShader: FULL_VERT,
      fragmentShader: BLUR_FRAG,
      uniforms: { tSrc: { value: null }, uDir: { value: new THREE.Vector2(1 / 256, 0) }, uThreshold: { value: 1.05 } },
      depthTest: false,
      depthWrite: false,
    });
    this.blurScene = new THREE.Scene();
    this.blurScene.add(new THREE.Mesh(this.quadGeo, this.blurMat));

    this.compMat = new THREE.ShaderMaterial({
      vertexShader: FULL_VERT,
      fragmentShader: COMPOSITE_FRAG,
      uniforms: { tBase: { value: null }, tBloom: { value: null }, uBloomStrength: { value: bloomStrength } },
      depthTest: false,
      depthWrite: false,
    });
    this.compScene = new THREE.Scene();
    this.compScene.add(new THREE.Mesh(this.quadGeo, this.compMat));
    this._initRenderTargets();

    this.mats = {
      // Crisp non-blooming scientific geometry (all channels <= 0.94 < uThreshold 1.05)
      axisCrisp: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.46, 0.74, 0.88), toneMapped: false }),
      gridCrisp: new THREE.MeshBasicMaterial({ color: '#1f3252', transparent: true, opacity: 0.34, depthWrite: false }),
      cyanCrisp: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.32, 0.74, 0.94), toneMapped: false }),
      greenCrisp: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.20, 0.78, 0.56), toneMapped: false }),
      goldCrisp: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.86, 0.68, 0.24), toneMapped: false }),
      redCrisp: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.90, 0.28, 0.40), toneMapped: false }),
      whiteCrisp: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.88, 0.91, 0.96), toneMapped: false }),

      // Selective HDR Hero Glow (channels > 1.5 -> triggers clean optical bloom)
      heroGold: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.98, 1.68, 0.74), toneMapped: false }),
      heroCyan: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.54, 1.48, 2.02), toneMapped: false }),
      heroGreen: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.42, 1.72, 1.12), toneMapped: false }),
      heroRose: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.92, 0.56, 0.78), toneMapped: false }),
      heroCore: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.88, 1.84, 1.72), toneMapped: false }),

      dimWire: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.22, 0.32, 0.48), transparent: true, opacity: 0.26 }),
      triFillGold: new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }),
      lpFillGreen: new THREE.MeshBasicMaterial({ color: '#10b981', transparent: true, opacity: 0.20, depthWrite: false, side: THREE.DoubleSide }),
      celestialGrid: new THREE.MeshBasicMaterial({ color: '#3b82f6', transparent: true, opacity: 0.08, depthWrite: false }),
      skeletonLine: new THREE.MeshBasicMaterial({ color: '#7aa6dc', transparent: true, opacity: 0.28, depthWrite: false }),
      echoArc: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.58, 0.78, 0.96), transparent: true, opacity: 0.52, toneMapped: false }),
      polarisHalo: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.94, 0.46, 0.62), transparent: true, opacity: 0.62, toneMapped: false }),
    };

    this.starTex = makeStarburstTexture();
    this.diffStarTex = makeDiffStarTexture();
    this.echoCurve = null;
    this.echoPulse = null;
    this.dragHandles = [];
    this._raycaster = new THREE.Raycaster();
    this._planeZ0 = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const goldTex = makeBokehTexture('rgba(255,220,145,0.75)', 'rgba(235,155,45,0.16)');
    const blueTex = makeBokehTexture('rgba(130,205,255,0.62)', 'rgba(56,189,248,0.10)');
    this.bokehGroup = new THREE.Group();
    for (let i = 0; i < 75; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: i % 3 === 0 ? blueTex : goldTex,
          transparent: true,
          opacity: 0.08 + (i % 5) * 0.025,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const px = (((i * 257) % 1000) / 1000 - 0.5) * 44;
      const py = (((i * 491) % 1000) / 1000 - 0.35) * 24;
      const pz = (((i * 719) % 1000) / 1000 - 0.5) * 22 - 5;
      const sc = 0.25 + (i % 5) * 0.13;
      sp.position.set(px, py, pz);
      sp.scale.set(sc, sc, 1);
      sp.userData = { baseY: py, spd: 0.3 + (i % 4) * 0.12 };
      this.bokehGroup.add(sp);
    }
    this.scene.add(this.bokehGroup);

    this.dynGroup = new THREE.Group();
    this.scene.add(this.dynGroup);
    this.labels = [];
    this.pins = [];
    this.stationAnchors = [];
  }

  _initRenderTargets() {
    this.sceneRT?.dispose();
    this.bloomH?.dispose();
    this.bloomV?.dispose();
    this.sceneRT = new THREE.WebGLRenderTarget(this.width, this.height, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
    });
    const bw = Math.max(2, Math.floor(this.width / 4));
    const bh = Math.max(2, Math.floor(this.height / 4));
    this.bw = bw;
    this.bh = bh;
    this.bloomH = new THREE.WebGLRenderTarget(bw, bh, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.bloomV = new THREE.WebGLRenderTarget(bw, bh, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  }

  resize(w, h) {
    const nw = Math.max(2, Math.floor(w));
    const nh = Math.max(2, Math.floor(h));
    if (nw === this.width && nh === this.height) return;
    this.width = nw;
    this.height = nh;
    this.renderer.setSize(nw, nh, false);
    this.camera.aspect = nw / nh;
    this.camera.updateProjectionMatrix();
    this._initRenderTargets();
  }

  _clearDyn() {
    this.dynGroup.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
    });
    while (this.dynGroup.children.length > 0) this.dynGroup.remove(this.dynGroup.children[0]);
    this.labels = [];
    this.pins = [];
    this.stationAnchors = [];
    this.dragHandles = [];
    this.echoCurve = null;
    this.echoPulse = null;
  }

  _handle(id, pos, radiusPx = 28) {
    this.dragHandles.push({ id, pos: [pos[0], pos[1], pos[2] ?? 0.08], radiusPx });
  }

  _addRightAngle(foot, u1, u2, sz = 0.28, mat = this.mats.greenCrisp) {
    const l1 = Math.hypot(u1[0], u1[1]) || 1;
    const l2 = Math.hypot(u2[0], u2[1]) || 1;
    const n1 = [u1[0] / l1, u1[1] / l1];
    const n2 = [u2[0] / l2, u2[1] / l2];
    const z = foot[2] ?? 0.05;
    const p1 = [foot[0] + n1[0] * sz, foot[1] + n1[1] * sz, z];
    const p2 = [foot[0] + n2[0] * sz, foot[1] + n2[1] * sz, z];
    const cr = [foot[0] + (n1[0] + n2[0]) * sz, foot[1] + (n1[1] + n2[1]) * sz, z];
    this._addSeg(p1, cr, 0.015, mat);
    this._addSeg(p2, cr, 0.015, mat);
  }

  _addTick(p0, p1, count = 1, mat = this.mats.greenCrisp) {
    const dx = p1[0] - p0[0];
    const dy = p1[1] - p0[1];
    const len = Math.hypot(dx, dy);
    if (len < 0.25) return;
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;
    const mx = (p0[0] + p1[0]) * 0.5;
    const my = (p0[1] + p1[1]) * 0.5;
    const z = (p0[2] ?? 0.05) + 0.01;
    const half = 0.13;
    const offsets = count === 2 ? [-0.06, 0.06] : [0];
    for (const off of offsets) {
      const cx = mx + ux * off;
      const cy = my + uy * off;
      this._addSeg([cx - nx * half, cy - ny * half, z], [cx + nx * half, cy + ny * half, z], 0.014, mat);
    }
  }

  _addCelestialGrid(polePos) {
    const z = polePos[2] ?? -1.8;
    [2.4, 4.8, 7.2, 9.6, 12.0].forEach((r) => {
      this._addCircle(polePos[0], polePos[1], r, 0.008, this.mats.celestialGrid, z);
    });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const p1 = [polePos[0] + Math.cos(a) * 13.0, polePos[1] + Math.sin(a) * 13.0, z];
      this._addSeg([polePos[0], polePos[1], z], p1, 0.006, this.mats.celestialGrid);
    }
  }

  _addSeg(p0, p1, rad, mat) {
    const v0 = new THREE.Vector3(p0[0], p0[1], p0[2] ?? 0);
    const v1 = new THREE.Vector3(p1[0], p1[1], p1[2] ?? 0);
    const dir = new THREE.Vector3().subVectors(v1, v0);
    const len = dir.length();
    if (len < 1e-4) return null;
    const geo = new THREE.CylinderGeometry(rad, rad, len, 8);
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(v0).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    this.dynGroup.add(m);
    return m;
  }

  _addPolyline(pts, rad, mat) {
    if (pts.length < 2) return;
    const vPts = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2] ?? 0));
    const curve = new THREE.CatmullRomCurve3(vPts);
    const geo = new THREE.TubeGeometry(curve, Math.max(16, pts.length * 2), rad, 8, false);
    this.dynGroup.add(new THREE.Mesh(geo, mat));
  }

  _addDot(pos, rad, mat) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(rad, 16, 16), mat);
    m.position.set(pos[0], pos[1], pos[2] ?? 0);
    this.dynGroup.add(m);
  }

  _addStar(pos, scale = 1.1) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.starTex, color: '#fff8dc', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    sp.position.set(pos[0], pos[1], pos[2] ?? 0.08);
    sp.scale.set(scale, scale, 1);
    this.dynGroup.add(sp);
  }

  _addCircle(cx, cy, r, rad, mat, z = 0.03) {
    const pts = [];
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, z]);
    }
    this._addPolyline(pts, rad, mat);
  }

  _addAxes({ xMin = -5.5, xMax = 5.5, yMin = -4.2, yMax = 5.5, z = 0 } = {}) {
    for (let g = -5; g <= 5; g++) {
      if (g === 0) continue;
      if (g >= xMin && g <= xMax) {
        this._addSeg([g, yMin, z - 0.04], [g, yMax, z - 0.04], 0.006, this.mats.gridCrisp);
        this._addSeg([g, -0.10, z], [g, 0.10, z], 0.013, this.mats.axisCrisp);
      }
      if (g >= yMin && g <= yMax) {
        this._addSeg([xMin, g, z - 0.04], [xMax, g, z - 0.04], 0.006, this.mats.gridCrisp);
        this._addSeg([-0.10, g, z], [0.10, g, z], 0.013, this.mats.axisCrisp);
      }
    }
    this._addSeg([xMin, 0, z], [xMax, 0, z], 0.020, this.mats.axisCrisp);
    this._addSeg([0, yMin, z], [0, yMax, z], 0.020, this.mats.axisCrisp);
    const cx = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.24, 10), this.mats.axisCrisp);
    cx.position.set(xMax + 0.12, 0, z);
    cx.rotation.z = -Math.PI * 0.5;
    this.dynGroup.add(cx);
    const cy = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.24, 10), this.mats.axisCrisp);
    cy.position.set(0, yMax + 0.12, z);
    this.dynGroup.add(cy);
  }

  _lbl(text, pos, color = '#ffe59e') {
    this.labels.push({ text, pos: [pos[0], pos[1], pos[2] ?? 0.08], color });
  }

  _pin(id, kind, pos) {
    this.pins.push({ id, kind, pos: [pos[0], pos[1], pos[2] ?? 0.12] });
  }

  rebuild(state, solved) {
    this._clearDyn();
    const vm = state.viewMode || 'cosmos';
    const lens = state.activeLens || 'all';
    const examHighlight = state.examHighlight || null;
    this.bokehGroup.visible = vm === 'cosmos' || vm === 'exam';

    if (vm === 'cosmos' || vm === 'exam') {
      const byId = Object.fromEntries(STATIONS.map((s) => [s.id, s]));
      const pole = byId.s7.pos;
      this._addCelestialGrid([pole[0], pole[1], -1.8]);
      const isFocused = Boolean(examHighlight || lens !== 'all');

      STATIONS.forEach((s) => {
        const isOn =
          examHighlight
            ? examHighlight.includes(s.id)
            : lens === 'all' ||
              (lens === 'coord' && ['s2', 's3', 's4'].includes(s.id)) ||
              (lens === 'cond' && ['s5', 's6', 's7'].includes(s.id)) ||
              (lens === 'graph' && ['prologue', 's1', 's2', 's4'].includes(s.id));

        const nodeMat = !isOn
          ? this.mats.dimWire
          : s.isPolaris
          ? this.mats.heroRose
          : isFocused
          ? s.col === '#fbbf24'
            ? this.mats.heroGold
            : s.col === '#34d399'
            ? this.mats.heroGreen
            : this.mats.heroCyan
          : s.col === '#fbbf24'
          ? this.mats.goldCrisp
          : s.col === '#34d399'
          ? this.mats.greenCrisp
          : this.mats.cyanCrisp;

        const rad = !isOn ? 0.10 : s.mag === 1 ? 0.21 : s.mag === 2 ? 0.16 : 0.13;
        this._addDot(s.pos, rad, nodeMat);

        if (isOn) {
          const spScale = s.isPolaris ? 2.2 : s.mag === 1 ? 1.55 : s.mag === 2 ? 1.15 : 0.90;
          const sp = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: this.diffStarTex,
              color: s.col,
              transparent: true,
              opacity: isFocused || s.isPolaris ? 0.92 : 0.68,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          sp.position.set(s.pos[0], s.pos[1], (s.pos[2] ?? 0) + 0.06);
          sp.scale.set(spScale, spScale, 1);
          this.dynGroup.add(sp);
        }

        if (s.isPolaris && isOn) {
          this._addCircle(s.pos[0], s.pos[1], 0.52, 0.014, this.mats.polarisHalo, s.pos[2] ?? -0.35);
        }

        this.stationAnchors.push({ id: s.id, pos: s.pos, lit: isOn, labelDir: s.labelDir || 'bottom' });
      });

      // Layer 1: Canonical Big Dipper skeleton (1 直線 -> 2 聯立 -> 3..8)
      const SKELETON = [
        ['s1', 'prologue'],
        ['prologue', 's2'],
        ['s2', 's3'],
        ['s3', 's4'],
        ['s4', 's5'],
        ['s5', 's6'],
        ['s6', 's3'],
      ];
      SKELETON.forEach(([a, b]) => {
        this._addSeg(byId[a].pos, byId[b].pos, 0.013, this.mats.skeletonLine);
      });

      // Dashed Pointer Ray: Merak (s5) -> Dubhe (s6) -> Polaris (s7)
      if (lens === 'all' || lens === 'cond') {
        const p6 = new THREE.Vector3(...byId.s6.pos);
        const p7 = new THREE.Vector3(...byId.s7.pos);
        for (let k = 0; k < 6; k++) {
          const u0 = 0.08 + k * 0.145;
          const u1 = u0 + 0.075;
          const q0 = p6.clone().lerp(p7, u0);
          const q1 = p6.clone().lerp(p7, u1);
          this._addSeg([q0.x, q0.y, q0.z], [q1.x, q1.y, q1.z], 0.018, this.mats.heroGreen);
        }
      }

      // Layer 2: Thematic Bridges — crisp in Full Cosmos, HDR hero glow when filtered
      const BRIDGES = [
        { from: 's2', to: 's3', thread: 'coord', mid: [-0.70, -0.05, 0.28], crisp: this.mats.goldCrisp, hero: this.mats.heroGold },
        { from: 's3', to: 's4', thread: 'coord', mid: [0.42, -1.55, 0.44], crisp: this.mats.goldCrisp, hero: this.mats.heroGold },
        { from: 's5', to: 's6', thread: 'cond', mid: [3.48, -1.16, 0.18], crisp: this.mats.greenCrisp, hero: this.mats.heroGreen },
        { from: 's6', to: 's7', thread: 'cond', mid: [4.22, 1.42, -0.14], crisp: this.mats.greenCrisp, hero: this.mats.heroGreen },
        { from: 's1', to: 'prologue', thread: 'graph', mid: [-4.45, 0.20, -0.30], crisp: this.mats.cyanCrisp, hero: this.mats.heroCyan },
        { from: 'prologue', to: 's2', thread: 'graph', mid: [-2.60, 0.48, -0.02], crisp: this.mats.cyanCrisp, hero: this.mats.heroCyan },
        { from: 's2', to: 's4', thread: 'graph', mid: [-0.95, -1.45, 0.32], crisp: this.mats.cyanCrisp, hero: this.mats.heroCyan },
      ];
      BRIDGES.forEach((b) => {
        const p0 = byId[b.from].pos;
        const p1 = byId[b.to].pos;
        const lit = examHighlight ? examHighlight.includes(b.from) && examHighlight.includes(b.to) : lens === 'all' || lens === b.thread;
        const useHero = lit && isFocused;
        const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(...p0), new THREE.Vector3(...b.mid), new THREE.Vector3(...p1));
        const geo = new THREE.TubeGeometry(curve, 52, useHero ? 0.032 : lit ? 0.024 : 0.011, 8, false);
        this.dynGroup.add(new THREE.Mesh(geo, !lit ? this.mats.dimWire : useHero ? b.hero : b.crisp));
      });

      // Layer 3: Outer Celestial Story-Arc (crisp curve + glowing traveling bead)
      const echoLit = examHighlight ? examHighlight.includes('s1') && examHighlight.includes('s7') : lens === 'all';
      const echoCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(...byId.s1.pos),
        new THREE.Vector3(-0.45, 4.65, -1.15),
        new THREE.Vector3(...byId.s7.pos)
      );
      const echoGeo = new THREE.TubeGeometry(echoCurve, 72, echoLit ? 0.018 : 0.009, 8, false);
      this.dynGroup.add(new THREE.Mesh(echoGeo, echoLit ? this.mats.echoArc : this.mats.dimWire));
      if (echoLit) {
        this.echoCurve = echoCurve;
        this.echoPulse = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 12), this.mats.heroCore);
        this.echoPulse.position.copy(echoCurve.getPoint(0));
        this.dynGroup.add(this.echoPulse);
      }

      if (lens === 'all' && !examHighlight) {
        const isEn = state.lang === 'en';
        this._lbl(isEn ? 'Story Arc: 1 Point → Polaris 4 Centres' : '首尾呼應：由一點出發 ⇢ 歸於北極四心', [1.45, 3.85, -0.8], '#93c5fd');
        this._lbl(isEn ? 'Pointer Stars → Polaris' : '指極星 → 北極星', [4.75, 1.15, -0.1], '#6ee7b7');
      }
      return;
    }

    if (vm === 'evolution') {
      // One Line's World: Linear (z=-2.4) -> Parabola (z=0 hero) -> Circle (z=+2.4)
      this._addAxes({ xMin: -4.2, xMax: 4.2, yMin: -3.2, yMax: 4.5, z: -2.4 });
      this._addPolyline([[-3.5, -2.5, -2.35], [3.5, 4.5, -2.35]], 0.036, this.mats.cyanCrisp);
      this._lbl('一次直線 y = x + 1', [0, 4.7, -2.3], '#7dd3fc');

      this._addAxes({ xMin: -4.2, xMax: 4.2, yMin: -3.2, yMax: 4.5, z: 0 });
      const pPts = [];
      for (let i = 0; i <= 36; i++) {
        const x = lerp(-3.2, 3.2, i / 36);
        pPts.push([x, 0.38 * x * x, 0.05]);
      }
      this._addPolyline(pPts, 0.048, this.mats.heroGold);
      this._lbl('二次拋物線 y = ax²', [0, 4.7, 0.1], '#fbbf24');

      this._addAxes({ xMin: -4.2, xMax: 4.2, yMin: -3.2, yMax: 4.5, z: 2.4 });
      this._addCircle(0, 0, 2.5, 0.036, this.mats.greenCrisp, 2.45);
      this._lbl('圓 x² + y² = r²', [0, 4.7, 2.45], '#34d399');
      return;
    }

    // Active Station Interactive View
    const st = state.stationId || 'prologue';
    const showTrap = Boolean(state.showTrap);

    if (st === 'prologue') {
      this._addAxes({ xMin: -5.5, xMax: 5.5, yMin: -4.0, yMax: 5.8 });
      const m1 = state.simM1 ?? 2;
      const c1 = state.simC1 ?? -1;
      const m2 = state.simM2 ?? -1;
      const c2 = state.simC2 ?? 5;
      this._addPolyline([[-4.5, m1 * -4.5 + c1, 0.04], [4.5, m1 * 4.5 + c1, 0.04]], 0.046, this.mats.heroGold);
      this._addPolyline([[-4.5, m2 * -4.5 + c2, 0.04], [4.5, m2 * 4.5 + c2, 0.04]], 0.036, this.mats.cyanCrisp);
      if (solved.planMode) {
        this._lbl('Plan A: y = 100x', [-2.8, -2.5, 0.12], '#ffe59e');
        this._lbl('Plan B: y = 400 + 60x', [-2.2, 1.3, 0.12], '#7dd3fc');
      }
      if (solved.hit && Math.abs(solved.hit[0]) <= 6 && Math.abs(solved.hit[1]) <= 7) {
        const [hx, hy] = solved.hit;
        this._addDot([hx, hy, 0.08], 0.14, this.mats.heroCore);
        this._addStar([hx, hy, 0.12], 1.2);
        this._lbl(solved.planMode ? `打和 (${fmtSig(hx * 2)} GB, $${fmtSig(hy * 200)})` : `(${fmtSig(hx)}, ${fmtSig(hy)})`, [hx, hy + 0.55], '#ffe59e');
        this._pin('sim_hit', 'true', [hx, hy, 0.12]);
      }
      if (solved.showLp && solved.hit && solved.hit[1] > 0) {
        const rx1 = Math.abs(m1) > 1e-4 ? -c1 / m1 : -4;
        const rx2 = Math.abs(m2) > 1e-4 ? -c2 / m2 : 4;
        const [hx, hy] = solved.hit;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute([rx1, 0, 0.02, rx2, 0, 0.02, hx, hy, 0.02], 3));
        this.dynGroup.add(new THREE.Mesh(geo, this.mats.lpFillGreen));
        this._lbl('LP 可行域', [(rx1 + rx2 + hx) / 3, hy * 0.4], '#6ee7b7');
      }
    } else if (st === 's1') {
      this._addAxes({ xMin: -5.5, xMax: 5.5, yMin: -4.0, yMax: 5.8 });
      const isEn = state.lang === 'en';
      const { stage, p1, p2, dx, dy, isVertical, m1, c1, m2, c2, hit, isPerp, isPara } = solved;
      const prog = stage === Math.round(state.lineStage ?? 0) ? clamp01(state.lineProg ?? 1.0) : 1.0;

      // Always draw Point A (glowing draggable hero start point)
      const A = [p1[0], p1[1], 0.08];
      this._addDot(A, 0.16, this.mats.heroCore);
      this._addStar(A, 1.25);
      this._handle('p1', A, 30);
      this._lbl(`A(${fmtSig(p1[0])}, ${fmtSig(p1[1])})`, [p1[0] - 0.55, p1[1] - 0.55, 0.12], '#ffe59e');

      if (stage === 0) {
        this._addCircle(p1[0], p1[1], 0.45, 0.022, this.mats.heroGold, 0.07);
        for (let k = 0; k < 6; k++) {
          const ang = (k / 6) * Math.PI;
          const len = 2.6 + prog * 1.4;
          const dxr = Math.cos(ang) * len;
          const dyr = Math.sin(ang) * len;
          this._addSeg([p1[0] - dxr, p1[1] - dyr, 0.02], [p1[0] + dxr, p1[1] + dyr, 0.02], 0.011, this.mats.dimWire);
        }
        this._lbl(isEn ? '① Start: 1 Point (need 2nd point!)' : '① 由 1 個點出發（需第 2 點鎖定方向）', [p1[0] + 1.4, p1[1] + 1.15, 0.12], '#fde68a');
      }

      if (stage >= 1) {
        const B = [p2[0], p2[1], 0.08];
        this._addDot(B, 0.15, this.mats.heroCore);
        this._addStar(B, 1.05);
        this._handle('p2', B, 30);
        this._lbl(`B(${fmtSig(p2[0])}, ${fmtSig(p2[1])})`, [p2[0] + 0.65, p2[1] + 0.45, 0.12], '#6ee7b7');

        if (!isVertical && Math.abs(dy) > 0.05 && Math.abs(dx) > 0.05) {
          const C = [p2[0], p1[1], 0.04];
          this._addSeg([p1[0], p1[1], 0.04], C, 0.018, this.mats.greenCrisp);
          this._addSeg(C, [p2[0], p2[1], 0.04], 0.018, this.mats.greenCrisp);
          this._lbl(`Δx=${fmtSig(dx)}, Δy=${fmtSig(dy)} ⇒ m₁=${fmtSig(m1)}`, [p2[0] + 0.85, p1[1] - 0.35, 0.10], '#6ee7b7');
        }

        const ext = stage === 1 ? lerp(0.05, 1.0, prog) : 1.0;
        if (isVertical) {
          const yLo = lerp(Math.min(p1[1], p2[1]), -3.8, ext);
          const yHi = lerp(Math.max(p1[1], p2[1]), 5.4, ext);
          this._addPolyline([[p1[0], yLo, 0.05], [p1[0], yHi, 0.05]], 0.046, this.mats.heroGold);
          this._lbl(isEn ? `Vertical x=${fmtSig(p1[0])} (undef m)` : `垂直線 x=${fmtSig(p1[0])} (斜率無定義)`, [p1[0], 4.2, 0.12], '#fde68a');
        } else {
          const xLo = lerp(Math.min(p1[0], p2[0]), -4.8, ext);
          const xHi = lerp(Math.max(p1[0], p2[0]), 4.8, ext);
          this._addPolyline([[xLo, m1 * xLo + c1, 0.05], [xHi, m1 * xHi + c1, 0.05]], 0.046, this.mats.heroGold);
        }

        if (stage === 1) {
          this._lbl(isEn ? '② Drag A or B ⇒ Lock Line L₁' : '② 點 A ＋ 點 B（可直接拖動）⇒ 鎖定直線 L₁', [-0.6, 4.4, 0.12], '#ffe59e');
        }
      }

      if (stage >= 2) {
        const ext2 = lerp(0.08, 1.0, prog);
        const x2Lo = -4.6 * ext2;
        const x2Hi = 4.6 * ext2;
        this._addPolyline([[x2Lo, m2 * x2Lo + c2, 0.05], [x2Hi, m2 * x2Hi + c2, 0.05]], 0.036, this.mats.cyanCrisp);

        if (hit && Math.abs(hit[0]) <= 5.5 && Math.abs(hit[1]) <= 6.2) {
          const [hx, hy] = hit;
          this._addDot([hx, hy, 0.09], 0.14, isPerp ? this.mats.heroGreen : this.mats.heroCore);
          this._addStar([hx, hy, 0.12], 1.1);
          this._pin('s1_perp', 'true', [hx, hy, 0.12]);

          if (isPerp) {
            const u1 = isVertical ? [0, 1] : [1, m1];
            const u2 = [1, m2];
            this._addRightAngle([hx, hy, 0.06], u1, u2, 0.36, this.mats.greenCrisp);
            this._lbl(isEn ? '③ 90° (m₁m₂=−1) ⇢ Stn 2 Intersection' : '③ 兩線垂直 90° (m₁m₂=−1) ⇢ 交點接站 2 聯立', [hx + 0.1, hy + 0.85, 0.12], '#6ee7b7');
          } else {
            this._lbl(isEn ? '③ 2 Lines Intersect ⇢ Solve in Stn 2' : '③ 兩線相交 ⇢ 接站 2 聯立求交點', [hx, hy + 0.65, 0.12], '#93c5fd');
          }
        } else if (isPara) {
          this._lbl(isEn ? '③ Parallel (m₁=m₂) ⇢ No Sol in Stn 2' : '③ 兩線平行 (m₁=m₂) ⇢ 接站 2 無解', [0, 3.8, 0.12], '#7dd3fc');
        }

        if (showTrap && !isPerp && !isVertical) {
          const wrongM = -m1;
          this._addPolyline([[-4.0, wrongM * -4.0 + c2, 0.05], [4.0, wrongM * 4.0 + c2, 0.05]], 0.032, this.mats.redCrisp);
          this._lbl('誤取 −m₁ (唔垂直!) ✕', [-2.0, wrongM * -2.0 + c2 + 0.4], '#fda4af');
        }
      }
    } else if (st === 's2') {
      this._addAxes({ xMin: -5.0, xMax: 5.5, yMin: -4.5, yMax: 5.8 });
      const { a, h, k, d, pts, gardenMode, widthM, areaM2 } = solved;
      const pPts = [];
      for (let i = 0; i <= 42; i++) {
        const x = lerp(-4.5, 5.0, i / 42);
        const y = a * (x - h) * (x - h) + k;
        if (y >= -5.5 && y <= 6.5) pPts.push([x, y, 0.04]);
      }
      this._addPolyline(pPts, 0.048, this.mats.heroGold);
      this._addSeg([0, 0, 0.05], [h, k, 0.05], 0.022, this.mats.greenCrisp);
      this._addDot([h, k, 0.08], 0.13, this.mats.greenCrisp);
      this._lbl(gardenMode ? `最高點 (6m, 72m²)` : `頂點 (${fmtSig(h)}, ${fmtSig(k)})`, [h, k + (gardenMode ? 0.55 : -0.58)], '#6ee7b7');
      this._pin('s2_vtx', 'true', [h, k, 0.12]);
      if (gardenMode) {
        // Scaled 24m garden enclosure on left side of canvas
        const wallY = 3.2;
        const cx = -3.4;
        const lenPx = Math.max(0.3, (24 - 2 * widthM) * 0.14);
        const widPx = Math.max(0.25, widthM * 0.24);
        const x0 = cx - lenPx * 0.5;
        const x1 = cx + lenPx * 0.5;
        const y0 = wallY - widPx;
        this._addSeg([-5.2, wallY, 0.05], [-1.6, wallY, 0.05], 0.036, this.mats.whiteCrisp);
        this._addSeg([x0, wallY, 0.06], [x0, y0, 0.06], 0.028, this.mats.cyanCrisp);
        this._addSeg([x0, y0, 0.06], [x1, y0, 0.06], 0.028, this.mats.cyanCrisp);
        this._addSeg([x1, y0, 0.06], [x1, wallY, 0.06], 0.028, this.mats.cyanCrisp);
        const gGeo = new THREE.BufferGeometry();
        gGeo.setAttribute('position', new THREE.Float32BufferAttribute([x0, y0, 0.02, x1, y0, 0.02, x1, wallY, 0.02, x0, y0, 0.02, x1, wallY, 0.02, x0, wallY, 0.02], 3));
        this.dynGroup.add(new THREE.Mesh(gGeo, this.mats.lpFillGreen));
        this._lbl(`牆邊花園：闊 ${fmtSig(widthM)}m · 面積 ${fmtSig(areaM2)}m²`, [cx, y0 - 0.52, 0.12], '#7dd3fc');
      } else {
        this._addPolyline([[-4.5, -4.5 + d, 0.04], [5.0, 5.0 + d, 0.04]], 0.034, this.mats.cyanCrisp);
        pts.forEach(([rx, ry]) => {
          this._addDot([rx, ry, 0.08], 0.12, this.mats.heroCore);
          this._addStar([rx, ry, 0.12], 0.95);
        });
      }
    } else if (st === 's3') {
      this._addAxes({ xMin: -5.5, xMax: 5.5, yMin: -4.2, yMax: 5.5 });
      const { c, b, a, k } = solved;
      const basePts = [];
      const truePts = [];
      const trapPts = [];
      for (let i = 0; i <= 40; i++) {
        const u = lerp(-3.5, 3.5, i / 40);
        basePts.push([u, 0.4 * u * u, 0.02]);
        const xNew = u / b - c;
        const yNew = a * (0.4 * u * u) + k;
        truePts.push([xNew, yNew, 0.05]);
        trapPts.push([u / b + c, yNew, 0.04]);
      }
      this._addPolyline(basePts, 0.032, this.mats.cyanCrisp);
      this._lbl('原圖 f(x)', [2.5, 2.8], '#7dd3fc');
      this._addPolyline(truePts, 0.048, this.mats.heroGold);
      this._addDot([-c, k, 0.08], 0.14, this.mats.heroCore);
      this._lbl(`新頂點 (${fmtSig(-c)}, ${fmtSig(k)})`, [-c, k - 0.55], '#ffe59e');
      this._pin('s3_trap', 'trap', [-c, k + 1.2, 0.12]);
      if (showTrap && Math.abs(c) > 0.1) {
        this._addPolyline(trapPts, 0.034, this.mats.redCrisp);
        this._lbl('錯方向陷阱 ✕', [c, k + 2.8], '#fda4af');
      }
    } else if (st === 's4') {
      const mU = clamp01(state.logMorph ?? 1.0);
      const base = state.logBase ?? 2;
      const axX = solved.axisX === 'log';
      const axY = solved.axisY === 'log';
      const isExp = solved.funcType === 'exp';
      for (let g = 1; g <= 5; g++) {
        const linY = (g / 5) * 5.0;
        const yPos = axY ? lerp(linY, (Math.log(g * 1.15 + 1) / Math.log(base)) * (base === 2 ? 1.5 : 3.2), mU) : linY;
        this._addSeg([-4.5, yPos, -0.04], [4.5, yPos, -0.04], 0.008, this.mats.gridCrisp);
      }
      this._addAxes({ xMin: -4.5, xMax: 4.5, yMin: -2.0, yMax: 5.8 });
      const n = state.logN ?? 2.0;
      const k = state.logK ?? 2;
      const mapPt = (xVal, yVal) => {
        const linX = isExp ? (xVal - 1.0) * 2.2 : (xVal - 2.6) * 1.15;
        const maxLinY = isExp ? k * Math.pow(3, 2.2) : k * Math.pow(5.0, n);
        const linY = Math.min(6.0, (yVal / Math.max(1, maxLinY)) * 5.3);
        const logX = xVal > 0 ? (Math.log(xVal) / Math.log(base)) * (base === 2 ? 1.35 : 3.0) : -3.5;
        const logY = (Math.log(Math.max(1e-4, yVal)) / Math.log(base)) * (base === 2 ? 0.82 : 1.75);
        return [axX ? lerp(linX, logX, mU) : linX, axY ? lerp(linY, logY, mU) : linY, 0.05];
      };
      const pts = [];
      for (let i = 0; i <= 42; i++) {
        const xVal = isExp ? lerp(0, 2.2, i / 42) : lerp(0.6, 5.0, i / 42);
        const yVal = isExp ? k * Math.pow(3, xVal) : k * Math.pow(xVal, n);
        pts.push(mapPt(xVal, yVal));
      }
      const lineMat = solved.isStraight && mU > 0.72 ? this.mats.heroGold : this.mats.cyanCrisp;
      this._addPolyline(pts, 0.046, lineMat);
      const samples = isExp ? [0, 1, 2] : [1, 2, 4];
      samples.forEach((sx) => {
        const sy = isExp ? k * Math.pow(3, sx) : k * Math.pow(sx, n);
        const mp = mapPt(sx, sy);
        this._addDot([mp[0], mp[1], 0.09], 0.13, solved.isStraight ? this.mats.heroCore : this.mats.cyanCrisp);
      });
      const axLbl = `[x:${solved.axisX} / y:${solved.axisY}]`;
      this._lbl(
        solved.isStraight && mU > 0.72 ? `${axLbl} 直線化 (斜率=${fmtSig(isExp ? Math.log(3) / Math.log(base) : n)})` : `${axLbl} 仍為曲線`,
        [0.4, 4.7],
        solved.isStraight ? '#ffe59e' : '#7dd3fc'
      );
      this._pin('s4_base', 'trap', [0.0, 1.2, 0.12]);
    } else if (st === 's5') {
      this._addAxes({ xMin: -5.2, xMax: 5.2, yMin: -4.2, yMax: 5.2 });
      const { locMode: lm, locParam: d, trailU: tU, isSemi, br, P } = solved;
      const P3 = [P[0], P[1], 0.08];

      if (lm === 0) {
        if (isSemi) {
          const A = [-d, 0, 0.06];
          const B = [d, 0, 0.06];
          this._addDot(A, 0.13, this.mats.cyanCrisp);
          this._addDot(B, 0.13, this.mats.cyanCrisp);
          this._addCircle(0, 0, d, 0.046, this.mats.heroGold, 0.04);
          this._addSeg(A, P3, 0.022, this.mats.greenCrisp);
          this._addSeg(B, P3, 0.022, this.mats.greenCrisp);
          this._addRightAngle(P3, [A[0] - P[0], A[1] - P[1]], [B[0] - P[0], B[1] - P[1]], 0.28, this.mats.greenCrisp);
          this._lbl('∠APB = 90°', [P[0], P[1] + 0.5], '#6ee7b7');
        } else {
          this._addDot([0, 0, 0.06], 0.13, this.mats.cyanCrisp);
          this._addCircle(0, 0, d, 0.046, this.mats.heroGold, 0.04);
          this._addSeg([0, 0, 0.05], P3, 0.022, this.mats.greenCrisp);
          this._lbl(`PA = ${fmtSig(d)}`, [P[0] * 0.55, P[1] * 0.55 + 0.32], '#6ee7b7');
        }
      } else if (lm === 1) {
        // Pair of parallel lines at y = ±d from L: y = 0
        this._addPolyline([[-4.6, 0, 0.03], [4.6, 0, 0.03]], 0.032, this.mats.cyanCrisp);
        this._lbl('L: y = 0', [3.8, 0.35], '#7dd3fc');
        this._addPolyline([[-4.5, d, 0.05], [4.5, d, 0.05]], 0.046, this.mats.heroGold);
        this._addPolyline([[-4.5, -d, 0.05], [4.5, -d, 0.05]], 0.046, this.mats.heroGold);
        const foot = [P[0], 0, 0.05];
        this._addSeg(P3, foot, 0.022, this.mats.greenCrisp);
        this._addRightAngle(foot, [1, 0], [0, br], 0.28, this.mats.greenCrisp);
        this._addTick(P3, foot, 1, this.mats.greenCrisp);
        this._lbl(`d(P, L) = ${fmtSig(d)}`, [P[0] + 0.85, P[1] * 0.5], '#6ee7b7');
      } else if (lm === 2) {
        // Mid-line y = 0 equidistant from L1: y = +d & L2: y = -d
        this._addPolyline([[-4.5, d, 0.03], [4.5, d, 0.03]], 0.032, this.mats.cyanCrisp);
        this._addPolyline([[-4.5, -d, 0.03], [4.5, -d, 0.03]], 0.032, this.mats.cyanCrisp);
        this._lbl(`L₁: y = ${fmtSig(d)}`, [-3.5, d + 0.38], '#7dd3fc');
        this._lbl(`L₂: y = −${fmtSig(d)}`, [-3.5, -d - 0.42], '#7dd3fc');
        this._addPolyline([[-4.5, 0, 0.05], [4.5, 0, 0.05]], 0.048, this.mats.heroGold);
        const f1 = [P[0], d, 0.05];
        const f2 = [P[0], -d, 0.05];
        this._addSeg(P3, f1, 0.020, this.mats.greenCrisp);
        this._addSeg(P3, f2, 0.020, this.mats.greenCrisp);
        this._addRightAngle(f1, [1, 0], [0, -1], 0.26, this.mats.greenCrisp);
        this._addRightAngle(f2, [1, 0], [0, 1], 0.26, this.mats.greenCrisp);
        this._addTick(P3, f1, 2, this.mats.greenCrisp);
        this._addTick(P3, f2, 2, this.mats.greenCrisp);
        this._lbl(`d₁ = d₂ = ${fmtSig(d)}`, [P[0] + 0.9, d * 0.5], '#6ee7b7');
      } else if (lm === 3) {
        // Perp bisector PA = PB
        const A = [-2.6, 0, 0.06];
        const B = [2.6, 0, 0.06];
        this._addDot(A, 0.13, this.mats.cyanCrisp);
        this._addDot(B, 0.13, this.mats.cyanCrisp);
        this._lbl('A', [-2.6, -0.45], '#7dd3fc');
        this._lbl('B', [2.6, -0.45], '#7dd3fc');
        this._addSeg(A, B, 0.022, this.mats.cyanCrisp);
        for (let i = 0; i <= 10; i++) this._addDot([0, lerp(-3.2, 3.2, i / 10), 0.04], 0.055, this.mats.goldCrisp);
        this._addPolyline([[0, -3.4, 0.05], [0, 3.4, 0.05]], 0.046, this.mats.heroGold);
        this._addRightAngle([0, 0, 0.05], [1, 0], [0, 1], 0.28, this.mats.greenCrisp);
        this._addSeg(A, P3, 0.022, this.mats.greenCrisp);
        this._addSeg(B, P3, 0.022, this.mats.greenCrisp);
        this._addTick(A, P3, 2, this.mats.greenCrisp);
        this._addTick(B, P3, 2, this.mats.greenCrisp);
        this._lbl('PA = PB', [1.1, P[1]], '#6ee7b7');
      } else if (lm === 4) {
        // Angle bisectors y = ±x
        this._addPolyline([[-4.2, 0, 0.03], [4.2, 0, 0.03]], 0.032, this.mats.cyanCrisp);
        this._addPolyline([[0, -4.0, 0.03], [0, 4.0, 0.03]], 0.032, this.mats.cyanCrisp);
        this._addPolyline([[-3.5, -3.5, 0.05], [3.5, 3.5, 0.05]], 0.046, this.mats.heroGold);
        this._addPolyline([[-3.5, 3.5, 0.05], [3.5, -3.5, 0.05]], 0.042, showTrap ? this.mats.redCrisp : this.mats.greenCrisp);
        this._addRightAngle([0, 0, 0.05], [1, 1], [1, -1], 0.28, this.mats.greenCrisp);
        const fx = [P[0], 0, 0.05];
        const fy = [0, P[1], 0.05];
        this._addSeg(P3, fx, 0.020, this.mats.greenCrisp);
        this._addSeg(P3, fy, 0.020, this.mats.greenCrisp);
        this._addTick(P3, fx, 2, this.mats.greenCrisp);
        this._addTick(P3, fy, 2, this.mats.greenCrisp);
        this._lbl('兩條垂直角平分線 (d₁=d₂)', [0, 3.9], '#ffe59e');
        this._pin('s5_two', 'trap', [2.2, -2.2, 0.12]);
      } else {
        // Parabola: Focus A(0, 1.5), Directrix L: y = -0.5, y = x^2/4 + 0.5
        const A = [0, 1.5, 0.07];
        this._addDot(A, 0.15, this.mats.cyanCrisp);
        this._lbl('焦點 A(0, 1.5)', [1.15, 1.55], '#7dd3fc');
        this._addPolyline([[-4.5, -0.5, 0.03], [4.5, -0.5, 0.03]], 0.034, this.mats.cyanCrisp);
        this._lbl('準線 L: y = −0.5', [-3.1, -0.92], '#7dd3fc');
        const pPts = [];
        for (let i = 0; i <= 44; i++) {
          const x = lerp(-3.8, 3.8, i / 44);
          pPts.push([x, (x * x) / 4 + 0.5, 0.05]);
        }
        this._addPolyline(pPts, 0.048, this.mats.heroGold);
        const N = [P[0], -0.5, 0.05];
        this._addSeg(A, P3, 0.022, this.mats.greenCrisp);
        this._addSeg(N, P3, 0.022, this.mats.greenCrisp);
        this._addRightAngle(N, [1, 0], [0, 1], 0.26, this.mats.greenCrisp);
        this._addTick(A, P3, 1, this.mats.greenCrisp);
        this._addTick(N, P3, 1, this.mats.greenCrisp);
        this._lbl('PA = PN', [P[0] + 0.85, P[1] * 0.5 + 0.2], '#6ee7b7');
      }

      // Draw glowing draggable moving point P on top of all 6 modes
      this._addDot(P3, 0.15, this.mats.heroCore);
      this._addStar(P3, 1.1);
      this._handle('locP', P3, 30);
      this._lbl(`P(${fmtSig(P[0])}, ${fmtSig(P[1])})`, [P[0] + 0.45, P[1] + 0.52, 0.12], '#ffe59e');
    } else if (st === 's6') {
      this._addAxes({ xMin: -5.5, xMax: 5.5, yMin: -4.5, yMax: 5.5 });
      const { r, c, pts, isTan } = solved;
      this._addCircle(0, 0, r * 0.65, 0.048, this.mats.heroGold, 0.04);
      if (showTrap) {
        this._addCircle(0, 0, r * 0.65 * 1.25, 0.032, this.mats.redCrisp, 0.03);
        this._lbl('2x²+2y² 忘除 2 ⇒ 假圓 ✕', [0, r * 0.65 * 1.25 + 0.45], '#fda4af');
      }
      const cV = c * 0.65;
      this._addPolyline([[-4.5, -4.5 + cV, 0.05], [4.5, 4.5 + cV, 0.05]], 0.036, this.mats.cyanCrisp);
      const lineGrip = [0, cV, 0.08];
      this._addDot(lineGrip, 0.12, this.mats.cyanCrisp);
      this._handle('cirLine', lineGrip, 30);
      pts.forEach(([px, py]) => {
        const vx = px * 0.65;
        const vy = py * 0.65;
        this._addDot([vx, vy, 0.08], 0.14, this.mats.heroCore);
        this._addStar([vx, vy, 0.12], 1.1);
        if (isTan) {
          this._addSeg([0, 0, 0.05], [vx, vy, 0.05], 0.024, this.mats.greenCrisp);
          this._addRightAngle([vx, vy, 0.06], [-vx, -vy], [1, 1], 0.28, this.mats.greenCrisp);
        }
      });
      this._pin('s6_tan', 'true', [-r * 0.45, r * 0.45, 0.12]);
    } else {
      // s7: Four Centres Anatomy + Draggable A, B, C + Euler Line
      this._addAxes({ xMin: -5.0, xMax: 5.5, yMin: -4.2, yMax: 5.5 });
      const S = 0.54;
      const OX = -1.2;
      const OY = -1.2;
      const mp = (p) => [p[0] * S + OX, p[1] * S + OY, 0.04];
      const fc = solved.fc;
      const focus = solved.centreFocus || 'all';
      const mA = mp(fc.A);
      const mB = mp(fc.B);
      const mC = mp(fc.C);
      const mO = mp(fc.O);
      const mI = mp(fc.I);
      const mG = mp(fc.G);
      const mH = mp(fc.H);

      const triGeo = new THREE.BufferGeometry();
      triGeo.setAttribute('position', new THREE.Float32BufferAttribute([...mA, ...mB, ...mC], 3));
      this.dynGroup.add(new THREE.Mesh(triGeo, this.mats.triFillGold));
      this._addSeg(mA, mB, 0.034, this.mats.goldCrisp);
      this._addSeg(mB, mC, 0.034, this.mats.goldCrisp);
      this._addSeg(mC, mA, 0.034, this.mats.goldCrisp);

      // Draggable Vertex Handles A, B, C
      [
        ['triA', mA, 'A'],
        ['triB', mB, 'B'],
        ['triC', mC, 'C'],
      ].forEach(([hid, pos, lbl]) => {
        this._addDot([pos[0], pos[1], 0.08], 0.13, this.mats.whiteCrisp);
        this._handle(hid, [pos[0], pos[1], 0.08], 28);
        this._lbl(lbl, [pos[0] - 0.35, pos[1] - 0.35, 0.12], '#e2e8f0');
      });

      if (focus === 'all' || focus === 'O') {
        if (focus === 'O') {
          this._addSeg(mp(fc.midAB), mO, 0.018, this.mats.cyanCrisp);
          this._addSeg(mp(fc.midBC), mO, 0.018, this.mats.cyanCrisp);
          this._addSeg(mp(fc.midAC), mO, 0.018, this.mats.cyanCrisp);
        }
        this._addCircle(mO[0], mO[1], fc.R * S, 0.022, focus === 'O' ? this.mats.heroGold : this.mats.goldCrisp, 0.03);
        this._addDot(mO, 0.14, focus === 'O' ? this.mats.heroGold : this.mats.goldCrisp);
        this._lbl('O 外心', [mO[0] + 0.55, mO[1] + 0.35], '#fbbf24');
      }

      if (focus === 'all' || focus === 'I') {
        if (focus === 'I') {
          this._addSeg(mA, mI, 0.018, this.mats.greenCrisp);
          this._addSeg(mB, mI, 0.018, this.mats.greenCrisp);
          this._addSeg(mC, mI, 0.018, this.mats.greenCrisp);
        }
        this._addCircle(mI[0], mI[1], fc.r * S, 0.022, focus === 'I' ? this.mats.heroGreen : this.mats.greenCrisp, 0.03);
        this._addDot(mI, 0.13, focus === 'I' ? this.mats.heroGreen : this.mats.greenCrisp);
        this._lbl('I 內心', [mI[0] - 0.45, mI[1] - 0.35], '#6ee7b7');
      }

      if (focus === 'all' || focus === 'G') {
        if (focus === 'G') {
          this._addSeg(mA, mp(fc.midBC), 0.020, this.mats.cyanCrisp);
          this._addSeg(mB, mp(fc.midAC), 0.020, this.mats.cyanCrisp);
          this._addSeg(mC, mp(fc.midAB), 0.020, this.mats.cyanCrisp);
        }
        this._addDot(mG, 0.13, focus === 'G' ? this.mats.heroCyan : this.mats.cyanCrisp);
        this._lbl('G 重心', [mG[0] + 0.45, mG[1] - 0.25], '#7dd3fc');
      }

      if (focus === 'all' || focus === 'H') {
        this._addSeg(mC, mp(fc.footC), 0.016, this.mats.redCrisp);
        this._addSeg(mA, mp(fc.footA), 0.016, this.mats.redCrisp);
        this._addSeg(mC, mH, 0.016, this.mats.redCrisp);
        this._addSeg(mA, mH, 0.016, this.mats.redCrisp);
        if (focus === 'H') {
          this._addSeg(mB, mp(fc.footB), 0.016, this.mats.redCrisp);
          this._addSeg(mB, mH, 0.016, this.mats.redCrisp);
        }
        this._addDot(mH, 0.14, focus === 'H' ? this.mats.heroRose : this.mats.redCrisp);
        this._lbl('H 垂心', [mH[0] - 0.55, mH[1] - 0.35], '#fda4af');
      }

      if (focus === 'all') {
        this._addSeg(mH, mO, 0.034, this.mats.heroGold);
      }
      this._pin('s7_obtuse', 'trap', mH);
    }
  }

  getDragHandles() {
    this.camera.updateMatrixWorld();
    return this.dragHandles.map((h) => {
      const v = new THREE.Vector3(h.pos[0], h.pos[1], h.pos[2] ?? 0.08);
      v.project(this.camera);
      return {
        id: h.id,
        radiusPx: h.radiusPx,
        x: (v.x * 0.5 + 0.5) * this.width,
        y: (-v.y * 0.5 + 0.5) * this.height,
        visible: v.z >= -1 && v.z <= 1,
      };
    });
  }

  screenToWorldPlane(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return null;
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -(((clientY - rect.top) / rect.height) * 2 - 1);
    this._raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const out = new THREE.Vector3();
    return this._raycaster.ray.intersectPlane(this._planeZ0, out) ? [out.x, out.y] : null;
  }

  getProjectedOverlay() {
    this.camera.updateMatrixWorld();
    const proj = (pos) => {
      const v = new THREE.Vector3(pos[0], pos[1], pos[2] ?? 0);
      v.project(this.camera);
      return {
        x: (v.x * 0.5 + 0.5) * this.width,
        y: (-v.y * 0.5 + 0.5) * this.height,
        visible: v.z >= -1 && v.z <= 1,
      };
    };
    return {
      labels: this.labels.map((l) => ({ ...l, ...proj(l.pos) })),
      pins: this.pins.map((p) => ({ ...p, ...proj(p.pos) })),
      stations: this.stationAnchors.map((s) => ({ ...s, ...proj(s.pos) })),
    };
  }

  render(tSec = 0) {
    for (const sp of this.bokehGroup.children) {
      sp.position.y = sp.userData.baseY + Math.sin(tSec * sp.userData.spd + sp.position.x * 0.3) * 0.32;
    }
    if (this.echoPulse && this.echoCurve) {
      this.echoPulse.position.copy(this.echoCurve.getPoint((tSec * 0.14) % 1));
    }
    this.renderer.setRenderTarget(this.sceneRT);
    this.renderer.render(this.scene, this.camera);

    this.blurMat.uniforms.tSrc.value = this.sceneRT.texture;
    this.blurMat.uniforms.uDir.value.set(1.15 / this.bw, 0);
    this.blurMat.uniforms.uThreshold.value = 1.05;
    this.renderer.setRenderTarget(this.bloomH);
    this.renderer.render(this.blurScene, this.orthoCam);

    this.blurMat.uniforms.tSrc.value = this.bloomH.texture;
    this.blurMat.uniforms.uDir.value.set(0, 1.15 / this.bh);
    this.blurMat.uniforms.uThreshold.value = 0.0;
    this.renderer.setRenderTarget(this.bloomV);
    this.renderer.render(this.blurScene, this.orthoCam);

    this.compMat.uniforms.tBase.value = this.sceneRT.texture;
    this.compMat.uniforms.tBloom.value = this.bloomV.texture;
    this.compMat.uniforms.uBloomStrength.value = this.bloomStrength;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.compScene, this.orthoCam);
  }
}
