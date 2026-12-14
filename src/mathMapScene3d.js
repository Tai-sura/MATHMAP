import * as THREE from 'three';
import {
  computeFourCentres,
  computeLogMorphPoints,
  computeLogMorphSampleDots,
  computeCircleLineIntersections,
  computeTangentC,
} from './mathMapMath.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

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
    float vig = 1.0 - smoothstep(0.58, 1.22, length((vUv - 0.5) * vec2(1.0, 0.78)));
    col *= (0.80 + 0.20 * vig);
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
  c.width = 192;
  c.height = 192;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(96, 96, 2, 96, 96, 96);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.2, 'rgba(255,232,165,0.95)');
  grad.addColorStop(0.48, 'rgba(245,180,60,0.34)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 192, 192);
  g.fillStyle = 'rgba(255, 245, 210, 0.65)';
  g.fillRect(16, 94, 160, 4);
  g.fillRect(94, 16, 4, 160);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeIslandCard(title, sub, accentHex, tag) {
  const c = document.createElement('canvas');
  c.width = 480;
  c.height = 240;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 480, 240);
  g.fillStyle = 'rgba(10, 18, 36, 0.86)';
  g.strokeStyle = accentHex;
  g.lineWidth = 5;
  g.beginPath();
  g.roundRect(12, 12, 456, 216, 24);
  g.fill();
  g.stroke();

  g.fillStyle = accentHex;
  g.font = '800 28px "Noto Sans HK", sans-serif';
  g.textAlign = 'center';
  g.fillText(tag, 240, 68);

  g.fillStyle = '#ffffff';
  g.font = '900 48px "Noto Sans HK", sans-serif';
  g.fillText(title, 240, 134);

  g.fillStyle = '#cbd5e1';
  g.font = 'italic 600 30px "Noto Serif HK", serif';
  g.fillText(sub, 240, 190);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(2.65, 1.32), mat);
}

export class MathMapScene3D {
  constructor(canvas, { width = 1080, height = 1920, bloomStrength = 1.28 } = {}) {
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
    this.scene.fog = new THREE.FogExp2('#040914', 0.009);

    this.camera = new THREE.PerspectiveCamera(48, this.width / this.height, 0.1, 160);
    this.camera.position.set(0, 3.0, 15.5);
    this.camera.lookAt(0, 1.5, 0);

    // Bloom Passes
    this.orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadGeo = new THREE.PlaneGeometry(2, 2);
    this.blurMat = new THREE.ShaderMaterial({
      vertexShader: FULL_VERT,
      fragmentShader: BLUR_FRAG,
      uniforms: {
        tSrc: { value: null },
        uDir: { value: new THREE.Vector2(1 / 256, 0) },
        uThreshold: { value: 0.88 },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.blurScene = new THREE.Scene();
    this.blurScene.add(new THREE.Mesh(this.quadGeo, this.blurMat));

    this.compMat = new THREE.ShaderMaterial({
      vertexShader: FULL_VERT,
      fragmentShader: COMPOSITE_FRAG,
      uniforms: {
        tBase: { value: null },
        tBloom: { value: null },
        uBloomStrength: { value: bloomStrength },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.compScene = new THREE.Scene();
    this.compScene.add(new THREE.Mesh(this.quadGeo, this.compMat));
    this._initRenderTargets();

    // Shared HDR Emissive Materials
    this.mats = {
      blueAxis: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.45, 1.05, 1.85), toneMapped: false }),
      blueSoft: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.28, 0.72, 1.35), transparent: true, opacity: 0.45, toneMapped: false }),
      goldCore: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.45, 1.82, 0.55), toneMapped: false }),
      goldSoft: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.45, 1.02, 0.35), toneMapped: false }),
      greenCore: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 2.05, 1.30), toneMapped: false }),
      redCore: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.35, 0.42, 0.62), toneMapped: false }),
      whiteCore: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.35, 2.65), toneMapped: false }),
      triFillGold: new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }),
    };

    this.starTex = makeStarburstTexture();
    const goldTex = makeBokehTexture('rgba(255,220,145,0.78)', 'rgba(235,155,45,0.18)');
    const blueTex = makeBokehTexture('rgba(130,205,255,0.65)', 'rgba(56,189,248,0.12)');
    this.bokehGroup = new THREE.Group();
    for (let i = 0; i < 85; i++) {
      const isBlue = i % 3 === 0;
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: isBlue ? blueTex : goldTex,
          transparent: true,
          opacity: 0.14 + (i % 5) * 0.04,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const px = (((i * 257) % 1000) / 1000 - 0.5) * 44;
      const py = (((i * 491) % 1000) / 1000 - 0.35) * 24;
      const pz = (((i * 719) % 1000) / 1000 - 0.5) * 24 - 5;
      const sc = 0.25 + (i % 5) * 0.14;
      sp.position.set(px, py, pz);
      sp.scale.set(sc, sc, 1);
      sp.userData = { baseY: py, spd: 0.32 + (i % 4) * 0.14 };
      this.bokehGroup.add(sp);
    }
    this.scene.add(this.bokehGroup);

    // Prebuild 8-Station Cosmos Islands
    this.cosmosGroup = new THREE.Group();
    this.scene.add(this.cosmosGroup);
    this._buildCosmosMap();

    // Dynamic Act Group (cleared/disposed per frame)
    this.dynGroup = new THREE.Group();
    this.scene.add(this.dynGroup);
    this.projectedLabels = [];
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

  _buildCosmosMap() {
    const STATIONS = [
      { tag: '序幕 · F.2 (F)', title: '聯立方程', sub: '兩直線交點 (2,3)', pos: [-2.45, 3.65, -0.6], col: '#38bdf8' },
      { tag: '第 1 站 · F.4 (F)', title: '直線方程', sub: 'm₁m₂ = −1', pos: [2.45, 3.65, -0.6], col: '#38bdf8' },
      { tag: '第 2 站 · F.4 (F)', title: '二次頂點', sub: 'a(x−h)²+k · Δ', pos: [-2.55, 1.45, 0.4], col: '#fbbf24' },
      { tag: '第 3 站 · F.4/5 (NF)', title: '圖像變換', sub: 'f(x+h) · f(bx)', pos: [2.55, 1.45, 0.4], col: '#fbbf24' },
      { tag: '第 4 站 · F.4/5 (NF)', title: '對數直線化', sub: '換把尺拉直', pos: [-2.55, -0.75, 0.8], col: '#fbbf24' },
      { tag: '第 5 站 · F.5 (NF)', title: '軌跡方程', sub: 'PA=PB · PA⊥PB', pos: [2.55, -0.75, 0.8], col: '#34d399' },
      { tag: '第 6 站 · F.5 (NF)', title: '圓方程', sub: '配方 · Δ=0相切', pos: [-2.35, -2.85, 0.2], col: '#34d399' },
      { tag: '終幕 第 7 站 · NF', title: '三角形四心', sub: '三條件一顆心', pos: [2.35, -2.85, 0.2], col: '#fb7185' },
    ];
    STATIONS.forEach((s) => {
      const m = makeIslandCard(s.title, s.sub, s.col, s.tag);
      m.position.set(...s.pos);
      m.rotation.y = s.pos[0] < 0 ? 0.14 : -0.14;
      this.cosmosGroup.add(m);
    });

    // 3 Tri-Colored Bridge Arcs connecting inner edges slightly behind cards so card text stays 100% readable!
    const BRIDGE_SPECS = [
      { p0: [-1.25, 1.45, -0.15], p1: [1.25, 1.45, -0.15], mid: [0, 2.55, -1.6], mat: this.mats.goldCore }, // Coord 2->3
      { p0: [1.25, 1.45, -0.15], p1: [-1.25, -0.75, -0.15], mid: [0, 0.35, -1.8], mat: this.mats.goldCore }, // Coord 3->4
      { p0: [1.25, -0.75, -0.15], p1: [-1.15, -2.85, -0.15], mid: [0, -1.75, -1.8], mat: this.mats.greenCore }, // Cond 5->6
      { p0: [-1.15, -2.85, -0.15], p1: [1.15, -2.85, -0.15], mid: [0, -3.55, -1.5], mat: this.mats.greenCore }, // Cond 6->7
      { p0: [1.15, 3.65, -0.75], p1: [-1.25, 1.45, -0.15], mid: [0, 2.85, -2.1], mat: this.mats.blueAxis }, // Graph<->Alg 1->2
      { p0: [-1.15, 3.65, -0.75], p1: [1.15, -2.85, -0.15], mid: [0, 0.45, -2.6], mat: this.mats.blueAxis }, // Prologue->Finale arc
    ];

    this.cosmosBridges = BRIDGE_SPECS.map((b) => {
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(...b.p0), new THREE.Vector3(...b.mid), new THREE.Vector3(...b.p1));
      const geo = new THREE.TubeGeometry(curve, 64, 0.048, 8, false);
      const total = geo.index ? geo.index.count : geo.attributes.position.count;
      const mesh = new THREE.Mesh(geo, b.mat);
      this.cosmosGroup.add(mesh);
      const comet = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.starTex, color: '#fff8dc', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      comet.scale.set(0.95, 0.95, 1);
      this.cosmosGroup.add(comet);
      return { curve, geo, total, mesh, comet };
    });
    this.cosmosGroup.visible = false;
  }

  _clearDyn() {
    this.dynGroup.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
    });
    while (this.dynGroup.children.length > 0) {
      this.dynGroup.remove(this.dynGroup.children[0]);
    }
    this.projectedLabels = [];
  }

  _addSeg(p0, p1, rad, mat) {
    const v0 = new THREE.Vector3(...p0);
    const v1 = new THREE.Vector3(...p1);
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

  _addPolyline(pts, rad, mat, progress = 1.0) {
    if (pts.length < 2 || progress <= 0.005) return null;
    const vPts = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2] ?? 0));
    const curve = new THREE.CatmullRomCurve3(vPts);
    const geo = new THREE.TubeGeometry(curve, Math.max(16, pts.length * 2), rad, 8, false);
    const total = geo.index ? geo.index.count : geo.attributes.position.count;
    geo.setDrawRange(0, Math.floor(total * clamp01(progress)));
    const m = new THREE.Mesh(geo, mat);
    this.dynGroup.add(m);
    return { m, curve };
  }

  _addDot(pos, rad, mat) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(rad, 16, 16), mat);
    m.position.set(pos[0], pos[1], pos[2] ?? 0);
    this.dynGroup.add(m);
    return m;
  }

  _addStar(pos, scale = 1.1) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.starTex, color: '#fff8dc', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    sp.position.set(pos[0], pos[1], pos[2] ?? 0.08);
    sp.scale.set(scale, scale, 1);
    this.dynGroup.add(sp);
  }

  _addCircle(cx, cy, r, rad, mat, segs = 72) {
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0.03]);
    }
    this._addPolyline(pts, rad, mat, 1.0);
  }

  _addAxes({ xMin = -5, xMax = 5, yMin = -3, yMax = 5.5, offset = [0, 0] } = {}) {
    const [ox, oy] = offset;
    this._addSeg([xMin + ox, oy, 0], [xMax + ox, oy, 0], 0.026, this.mats.blueAxis);
    this._addSeg([ox, yMin + oy, 0], [ox, yMax + oy, 0], 0.026, this.mats.blueAxis);
    const cx = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28, 12), this.mats.blueAxis);
    cx.position.set(xMax + ox + 0.14, oy, 0);
    cx.rotation.z = -Math.PI * 0.5;
    this.dynGroup.add(cx);
    const cy = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28, 12), this.mats.blueAxis);
    cy.position.set(ox, yMax + oy + 0.14, 0);
    this.dynGroup.add(cy);
  }

  _registerLabel(text, pos, color = '#ffe59e') {
    this.projectedLabels.push({ text, pos: [pos[0], pos[1], pos[2] ?? 0.08], color });
  }

  renderMode(mode, params = {}, tSec = 0) {
    for (const sp of this.bokehGroup.children) {
      sp.position.y = sp.userData.baseY + Math.sin(tSec * sp.userData.spd + sp.position.x * 0.3) * 0.35;
    }
    this._clearDyn();
    this.cosmosGroup.visible = mode === 'cosmos';

    if (mode === 'simultaneous') {
      this._addAxes({ xMin: -4.2, xMax: 4.8, yMin: -2.2, yMax: 5.5 });
      const u1 = params.u1 ?? 1;
      const u2 = params.u2 ?? 1;
      // Line 1: y = 2x - 1 -> (-0.5,-2) to (3.2, 5.4)
      this._addPolyline([[-0.5, -2.0, 0.03], [3.2, 5.4, 0.03]], 0.042, this.mats.goldCore, u1);
      // Line 2: y = -x + 5 -> (-0.5, 5.5) to (5.0, 0.0)
      this._addPolyline([[-0.5, 5.5, 0.03], [5.0, 0.0, 0.03]], 0.042, this.mats.blueAxis, u2);
      if (params.showHit) {
        this._addDot([2, 3, 0.06], 0.14, this.mats.goldCore);
        this._addStar([2, 3, 0.1], 1.55 + Math.sin(tSec * 6) * 0.25);
        this._registerLabel('(2, 3)', [2.4, 3.45, 0.1], '#ffe59e');
      }
      this._registerLabel('y = 2x − 1', [2.9, 4.9, 0.1], '#fde68a');
      this._registerLabel('y = −x + 5', [-0.4, 5.2, 0.1], '#7dd3fc');
    } else if (mode === 'cosmos') {
      const prog = params.bridgeProg ?? 1.0;
      this.cosmosBridges.forEach((b, i) => {
        const u = smoothstep(i * 0.1, i * 0.1 + 0.55, prog);
        b.geo.setDrawRange(0, Math.floor(b.total * u));
        b.mesh.visible = u > 0.01;
        b.comet.visible = u > 0.02 && u < 0.98;
        if (b.comet.visible) b.comet.position.copy(b.curve.getPoint(u));
      });
    } else if (mode === 'coordShift') {
      const sub = params.sub || 'vertex';
      this._addAxes({ xMin: -4.5, xMax: 4.8, yMin: -2.0, yMax: 5.5 });
      if (sub === 'vertex') {
        // y = x^2 - 4x + 3 scaled by xOff=-0.6? keep 1:1 nicely centered by shifting visual camera to x=1.5
        const pts = [];
        for (let i = 0; i <= 40; i++) {
          const x = lerp(-0.6, 4.6, i / 40);
          pts.push([x, x * x - 4 * x + 3, 0.03]);
        }
        this._addPolyline(pts, 0.044, this.mats.goldCore, params.curveProg ?? 1.0);
        // Shift arrow from (0,0) to vertex (2,-1)
        this._addSeg([0, 0, 0.05], [2, -1, 0.05], 0.032, this.mats.greenCore);
        this._addDot([2, -1, 0.07], 0.13, this.mats.greenCore);
        this._registerLabel('頂點 (2, −1)', [2.1, -1.65, 0.1], '#6ee7b7');
        if (params.showLine) {
          this._addPolyline([[-0.2, -1.2, 0.04], [4.5, 3.5, 0.04]], 0.035, this.mats.blueAxis, 1.0);
          this._addStar([1, 0, 0.09], 1.15);
          this._addStar([4, 3, 0.09], 1.15);
          this._registerLabel('(1, 0)', [0.85, 0.45, 0.1], '#7dd3fc');
          this._registerLabel('(4, 3)', [4.1, 3.55, 0.1], '#7dd3fc');
        }
      } else if (sub === 'transform') {
        // Base f(x) = 0.4x^2 in ice blue
        const basePts = [];
        const trapPts = [];
        const truePts = [];
        for (let i = 0; i <= 38; i++) {
          const u = lerp(-3.0, 3.0, i / 38);
          basePts.push([u, 0.42 * u * u, 0.02]);
          trapPts.push([u + 2.0, 0.42 * u * u, 0.04]); // wrong right shift!
          truePts.push([u - 2.0, 0.42 * u * u, 0.05]); // true left shift f(x+2)!
        }
        this._addPolyline(basePts, 0.034, this.mats.blueAxis, 1.0);
        this._registerLabel('y = f(x)', [0, 3.9, 0.1], '#7dd3fc');
        if (params.showTrap) {
          this._addPolyline(trapPts, 0.044, this.mats.redCore, 1.0);
          this._registerLabel('錯右移 ✕', [2.1, 3.9, 0.1], '#fda4af');
        }
        if (params.showTrue) {
          const sh = lerp(0, 1, params.shiftU ?? 1.0);
          const animPts = [];
          for (let i = 0; i <= 38; i++) {
            const u = lerp(-3.0, 3.0, i / 38);
            animPts.push([u - 2.0 * sh, 0.42 * u * u, 0.06]);
          }
          this._addPolyline(animPts, 0.048, this.mats.goldCore, 1.0);
          this._addDot([-2.0 * sh, 0, 0.08], 0.13, this.mats.goldCore);
          this._registerLabel('f(x+2) 左移 ✓', [-2.2 * sh, 3.9, 0.1], '#ffe59e');
        }
      } else {
        // Real-time Log-Log grid morph!
        const mU = params.morphU ?? 0.0;
        for (let g = 1; g <= 5; g++) {
          const linPos = (g / 5) * 5.0;
          const logPos = lerp(linPos, Math.log2(g * 1.1 + 1) * 1.9, mU);
          this._addSeg([-3.8, logPos, -0.04], [4.0, logPos, -0.04], 0.012, this.mats.blueSoft);
        }
        const pts = computeLogMorphPoints(mU, 44).map(([x, y]) => [x, y, 0.05]);
        this._addPolyline(pts, 0.052, this.mats.goldCore, 1.0);
        const dots = computeLogMorphSampleDots(mU);
        dots.forEach((d) => {
          this._addDot([d.x, d.y, 0.08], 0.13, this.mats.greenCore);
          this._registerLabel(d.label, [d.x + 0.35, d.y + 0.35, 0.1], '#6ee7b7');
        });
      }
    } else if (mode === 'locusCircle') {
      const sub = params.sub || 'locus';
      this._addAxes({ xMin: -4.6, xMax: 4.6, yMin: -4.2, yMax: 4.6 });
      if (sub === 'locus') {
        const P = [-2.6, 0, 0.05];
        const Q = [2.6, 0, 0.05];
        this._addDot(P, 0.14, this.mats.blueAxis);
        this._addDot(Q, 0.14, this.mats.blueAxis);
        this._registerLabel('P', [-2.9, -0.45, 0.1], '#7dd3fc');
        this._registerLabel('Q', [2.9, -0.45, 0.1], '#7dd3fc');
        const trailN = Math.floor((params.trailU ?? 1.0) * 12);
        const curY = lerp(-3.2, 3.2, params.trailU ?? 1.0);
        for (let k = 0; k <= trailN; k++) {
          const sy = lerp(-3.2, 3.2, k / 12);
          this._addDot([0, sy, 0.05], 0.08, this.mats.goldSoft);
        }
        this._addPolyline([[0, -3.2, 0.04], [0, curY, 0.04]], 0.044, this.mats.goldCore, 1.0);
        const M = [0, curY, 0.08];
        this._addDot(M, 0.15, this.mats.goldCore);
        this._addSeg(P, M, 0.028, this.mats.greenCore);
        this._addSeg(Q, M, 0.028, this.mats.greenCore);
        this._registerLabel('PM = QM', [0.85, curY + 0.3, 0.1], '#6ee7b7');
      } else {
        // Circle x^2 + y^2 = R^2 (scaled R = 3.1 representing r = 5)
        const R = 3.1;
        this._addCircle(0, 0, R, 0.048, this.mats.goldCore, 80);
        if (params.showRedTrap) {
          this._addCircle(0, 0, R * 1.28, 0.036, this.mats.redCore, 64);
          this._registerLabel('忘除首項 2 ⇒ 假圓 ✕', [0, R * 1.28 + 0.38, 0.1], '#fda4af');
        }
        const cMath = lerp(1.0, computeTangentC(5, 1), params.tanU ?? 0.0);
        const cVis = (cMath / 5) * R;
        const ptsL = [[-3.8, -3.8 + cVis, 0.05], [3.6, 3.6 + cVis, 0.05]];
        this._addPolyline(ptsL, 0.042, this.mats.blueAxis, 1.0);

        const hits = computeCircleLineIntersections(5, 1, cMath);
        hits.pts.forEach(([hx, hy]) => {
          const vx = (hx / 5) * R;
          const vy = (hy / 5) * R;
          this._addDot([vx, vy, 0.08], 0.13, this.mats.greenCore);
          this._addStar([vx, vy, 0.1], 1.25);
          if (hits.pts.length === 1) {
            this._addSeg([0, 0, 0.05], [vx, vy, 0.05], 0.032, this.mats.greenCore);
            this._registerLabel('Δ = 0 相切點', [vx - 0.5, vy + 0.55, 0.1], '#6ee7b7');
          }
        });
      }
    } else if (mode === 'fourCentres') {
      // Compact scale S=0.46 and higher OY=-0.25 so obtuse H stays well above bottom HUD!
      const S = 0.46;
      const OX = -0.65;
      const OY = -0.25;
      const mapPt = (p) => [p[0] * S + OX, p[1] * S + OY, 0.04];

      const dragU = params.obtuseU ?? 0.0;
      const A = [0, 0];
      const B = [6, 0];
      const C = [lerp(0, -2.6, dragU), lerp(8, 5.8, dragU)];
      const fc = computeFourCentres(A, B, C);

      const mA = mapPt(A);
      const mB = mapPt(B);
      const mC = mapPt(C);
      const mO = mapPt(fc.O);
      const mI = mapPt(fc.I);
      const mG = mapPt(fc.G);
      const mH = mapPt(fc.H);

      // Triangle fill + glowing golden edges
      const triGeo = new THREE.BufferGeometry();
      triGeo.setAttribute('position', new THREE.Float32BufferAttribute([...mA, ...mB, ...mC], 3));
      this.dynGroup.add(new THREE.Mesh(triGeo, this.mats.triFillGold));
      this._addSeg(mA, mB, 0.046, this.mats.goldCore);
      this._addSeg(mB, mC, 0.046, this.mats.goldCore);
      this._addSeg(mC, mA, 0.046, this.mats.goldCore);
      this._registerLabel('A', [mA[0] - 0.3, mA[1] - 0.35], '#ffe59e');
      this._registerLabel('B', [mB[0] + 0.3, mB[1] - 0.35], '#ffe59e');
      this._registerLabel('C', [mC[0] - 0.3, mC[1] + 0.38], '#ffe59e');

      // Reveal centres
      if (params.showO !== false) {
        this._addCircle(mO[0], mO[1], fc.R * S, 0.024, this.mats.goldSoft, 72);
        this._addDot(mO, 0.14, this.mats.goldCore);
        this._registerLabel('O 外心', [mO[0] + 0.55, mO[1] + 0.35], '#fbbf24');
      }
      if (params.showI !== false) {
        this._addCircle(mI[0], mI[1], fc.r * S, 0.024, this.mats.greenCore, 54);
        this._addDot(mI, 0.13, this.mats.greenCore);
        this._registerLabel('I 內心', [mI[0] - 0.45, mI[1] - 0.32], '#6ee7b7');
      }
      if (params.showG !== false) {
        this._addDot(mG, 0.13, this.mats.blueAxis);
        this._registerLabel('G 重心', [mG[0] + 0.45, mG[1] - 0.28], '#7dd3fc');
      }
      if (params.showH !== false) {
        this._addSeg(mC, mapPt(fc.footC), 0.020, this.mats.redCore);
        this._addSeg(mA, mapPt(fc.footA), 0.020, this.mats.redCore);
        this._addSeg(mC, mH, 0.018, this.mats.redCore);
        this._addSeg(mA, mH, 0.018, this.mats.redCore);
        this._addDot(mH, 0.14, this.mats.redCore);
        this._registerLabel('H 垂心', [mH[0] - 0.55, mH[1] - 0.35], '#fda4af');
      }
      if (params.showEuler) {
        this._addSeg(mH, mO, 0.032, this.mats.whiteCore);
      }
    }

    // Render with Dual-Pass Bloom
    this.camera.updateMatrixWorld();
    this.renderer.setRenderTarget(this.sceneRT);
    this.renderer.render(this.scene, this.camera);

    this.blurMat.uniforms.tSrc.value = this.sceneRT.texture;
    this.blurMat.uniforms.uDir.value.set(1.15 / this.bw, 0);
    this.blurMat.uniforms.uThreshold.value = 0.88;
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

  getProjectedLabels() {
    this.camera.updateMatrixWorld();
    return this.projectedLabels.map((lbl) => {
      const v = new THREE.Vector3(lbl.pos[0], lbl.pos[1], lbl.pos[2]);
      v.project(this.camera);
      return {
        text: lbl.text,
        color: lbl.color,
        x: (v.x * 0.5 + 0.5) * this.width,
        y: (-v.y * 0.5 + 0.5) * this.height,
        visible: v.z >= -1 && v.z <= 1,
      };
    });
  }
}
