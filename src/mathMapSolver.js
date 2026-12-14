import { computeFourCentres, computeCircleLineIntersections, computeTangentC } from './mathMapMath.js';

/** HKEAA 3 significant figures formatter */
export function fmtSig(val, sig = 3) {
  if (!Number.isFinite(val)) return '—';
  if (Math.abs(val) < 1e-9) return '0';
  const sign = val < 0 ? '−' : '';
  const abs = Math.abs(val);
  const exp = Math.floor(Math.log10(abs));
  const factor = Math.pow(10, sig - 1 - exp);
  const rounded = Math.round(abs * factor) / factor;
  const dec = Math.max(0, sig - 1 - Math.floor(Math.log10(Math.max(rounded, 1e-12))));
  return dec === 0 ? sign + Math.round(rounded).toString() : sign + rounded.toFixed(dec);
}

export function solveStation(state) {
  const st = state.stationId || 'prologue';

  if (st === 'prologue') {
    const m1 = state.simM1 ?? 2;
    const c1 = state.simC1 ?? -1;
    const m2 = state.simM2 ?? -1;
    const c2 = state.simC2 ?? 5;
    const showLp = Boolean(state.showLp);
    const dm = m1 - m2;

    if (Math.abs(dm) < 1e-6) {
      const same = Math.abs(c1 - c2) < 1e-6;
      return {
        stationId: st,
        kind: same ? 'coincident' : 'parallel',
        hit: null,
        showLp,
        eqZh: same ? `無限多解（重合：m₁=m₂=${fmtSig(m1)} 且 c₁=c₂）` : `無解（平行線：m₁=m₂=${fmtSig(m1)} 但 c₁≠c₂）`,
        eqEn: same ? `Infinite solutions (Coincident lines)` : `No solution (Parallel lines: same slope, different intercepts)`,
        subZh: `線 1: y = ${fmtSig(m1)}x + (${fmtSig(c1)})  ｜  線 2: y = ${fmtSig(m2)}x + (${fmtSig(c2)})`,
        subEn: `L₁: y = ${fmtSig(m1)}x + (${fmtSig(c1)})  |  L₂: y = ${fmtSig(m2)}x + (${fmtSig(c2)})`,
      };
    }

    const x = (c2 - c1) / dm;
    const y = m1 * x + c1;
    return {
      stationId: st,
      kind: 'unique',
      hit: [x, y],
      showLp,
      eqZh: `唯一交點 = (${fmtSig(x)}, ${fmtSig(y)})`,
      eqEn: `Unique intersection = (${fmtSig(x)}, ${fmtSig(y)})`,
      subZh: showLp
        ? `⚡ 已開啟 LP 可行域：聯立不等式 y≤${fmtSig(m1)}x+(${fmtSig(c1)}), y≤${fmtSig(m2)}x+(${fmtSig(c2)}), y≥0`
        : `y = ${fmtSig(m1)}x + (${fmtSig(c1)})  ∩  y = ${fmtSig(m2)}x + (${fmtSig(c2)})`,
      subEn: showLp
        ? `⚡ LP Feasible Region: y ≤ L₁, y ≤ L₂, y ≥ 0`
        : `y = ${fmtSig(m1)}x + (${fmtSig(c1)})  ∩  y = ${fmtSig(m2)}x + (${fmtSig(c2)})`,
    };
  }

  if (st === 's1') {
    const stage = Math.round(state.lineStage ?? 0);
    const p1 = [state.p1x ?? 0, state.p1y ?? -1];
    const p2 = [state.p2x ?? 2, state.p2y ?? 3];
    const m2 = state.l2m ?? -0.5;
    const c2 = state.l2c ?? 2;
    const dx = p2[0] - p1[0];
    const dy = p2[1] - p1[1];
    const isVertical = Math.abs(dx) < 1e-4;

    const m1 = isVertical ? null : dy / dx;
    const c1 = isVertical ? null : p1[1] - m1 * p1[0];
    const prod = isVertical ? null : m1 * m2;
    const isPerp = isVertical ? Math.abs(m2) < 1e-4 : Math.abs(prod + 1) < 1e-3;
    const isPara = isVertical ? false : Math.abs(m1 - m2) < 1e-3;
    let hit = null;
    if (isVertical) {
      hit = [p1[0], m2 * p1[0] + c2];
    } else if (Math.abs(m1 - m2) > 1e-4) {
      const hx = (c2 - c1) / (m1 - m2);
      hit = [hx, m1 * hx + c1];
    }
    const distOrigin = isVertical ? Math.abs(p1[0]) : Math.abs(c1) / Math.hypot(1, m1);

    let eqZh = '';
    let eqEn = '';
    let subZh = '';
    let subEn = '';
    if (stage === 0) {
      eqZh = `① 由 1 個點出發：A(${fmtSig(p1[0])}, ${fmtSig(p1[1])})`;
      eqEn = `① Start with 1 Point: A(${fmtSig(p1[0])}, ${fmtSig(p1[1])})`;
      subZh = '單一點有無數條可能直線 —— 按「② 點＋點變線」加入點 B 鎖定唯一斜率！';
      subEn = '1 point allows ∞ lines — click "② Point + Point → Line" to lock a unique slope!';
    } else if (stage === 1) {
      eqZh = isVertical
        ? `② 點＋點變垂直線：x = ${fmtSig(p1[0])}（斜率無定義）`
        : `② 點＋點變線 L₁：y = ${fmtSig(m1)}x + (${fmtSig(c1)})  ｜  m₁ = (${fmtSig(dy)})/(${fmtSig(dx)})`;
      eqEn = isVertical
        ? `② 2 Points → Vertical Line: x = ${fmtSig(p1[0])} (slope undefined)`
        : `② 2 Points → Line L₁: y = ${fmtSig(m1)}x + (${fmtSig(c1)})  |  m₁ = Δy/Δx`;
      subZh = `由 A(${fmtSig(p1[0])},${fmtSig(p1[1])}) ＋ B(${fmtSig(p2[0])},${fmtSig(p2[1])}) 決定 L₁ —— 按「③ 1線變2線」連去站 2 聯立！`;
      subEn = `Locked by A(${fmtSig(p1[0])},${fmtSig(p1[1])}) + B(${fmtSig(p2[0])},${fmtSig(p2[1])}) — expand to 2 lines next!`;
    } else {
      eqZh = isPerp
        ? `③ 兩線垂直 90°！m₁·m₂ = ${prod === null ? '0×∞' : fmtSig(prod)}（一般式 −A/B）`
        : isPara
        ? `③ 兩線平行！m₁ = m₂ = ${fmtSig(m1)}`
        : `③ 兩線連結：${isVertical ? `x=${fmtSig(p1[0])}` : `m₁=${fmtSig(m1)}, m₂=${fmtSig(m2)}`} ｜ 交點 ${hit ? `(${fmtSig(hit[0])}, ${fmtSig(hit[1])})` : '—'}`;
      eqEn = isPerp
        ? `③ 2 Lines Perpendicular (90°)! m₁·m₂ = −1`
        : isPara
        ? `③ 2 Lines Parallel! m₁ = m₂ = ${fmtSig(m1)}`
        : `③ Two Lines Linked | Intersect ${hit ? `(${fmtSig(hit[0])}, ${fmtSig(hit[1])})` : '—'}`;
      subZh = `L₁ 變 2 線 ⇒ 聯立兩式即可求交點（按下方「⇢ 帶此兩線入站 2 聯立」無縫銜接！）`;
      subEn = `1→2 lines connects straight into Station 2 Simultaneous Equations!`;
    }

    return {
      stationId: st,
      stage,
      p1,
      p2,
      dx,
      dy,
      isVertical,
      m1,
      c1,
      m2,
      c2,
      isPerp,
      isPara,
      prod,
      hit,
      distOrigin,
      eqZh,
      eqEn,
      subZh,
      subEn,
    };
  }

  if (st === 's2') {
    const a = Math.abs(state.qa ?? 1) < 0.1 ? 0.5 : state.qa ?? 1;
    const h = state.qh ?? 2;
    const k = state.qk ?? -1;
    const d = state.qLineD ?? -1;
    // y = a(x-h)^2 + k = x + d  => a x^2 - (2ah + 1)x + (ah^2 + k - d) = 0
    const qa = a;
    const qb = -(2 * a * h + 1);
    const qc = a * h * h + k - d;
    const disc = qb * qb - 4 * qa * qc;
    const pts = [];
    if (disc >= 0) {
      const sq = Math.sqrt(disc);
      const x1 = (-qb - sq) / (2 * qa);
      const x2 = (-qb + sq) / (2 * qa);
      pts.push([x1, x1 + d]);
      if (disc > 1e-4) pts.push([x2, x2 + d]);
    }
    return {
      stationId: st,
      a,
      h,
      k,
      d,
      disc,
      pts,
      eqZh: `頂點 (${fmtSig(h)}, ${fmtSig(k)})｜${a > 0 ? '開口向上(極小值)' : '開口向下(極大值)'}`,
      eqEn: `Vertex (${fmtSig(h)}, ${fmtSig(k)}) | ${a > 0 ? 'Min (opens up)' : 'Max (opens down)'}`,
      subZh: `與直線 y=x+(${fmtSig(d)}) 聯立 Δ = ${fmtSig(disc)} ⇒ ${pts.length} 個交點`,
      subEn: `With line y=x+(${fmtSig(d)}): Δ = ${fmtSig(disc)} ⇒ ${pts.length} root(s)`,
    };
  }

  if (st === 's3') {
    const c = state.trH ?? 2; // f(x + c) -> shifts LEFT by c!
    const b = state.trB ?? 1;
    const a = state.trA ?? 1;
    const k = state.trK ?? 0;
    const newVertexX = -c;
    const newVertexY = k;
    return {
      stationId: st,
      c,
      b,
      a,
      k,
      newVertexX,
      newVertexY,
      eqZh: `y = ${fmtSig(a)}·f(${fmtSig(b)}x + ${fmtSig(b * c)}) + (${fmtSig(k)}) ⇒ 新頂點 (${fmtSig(newVertexX)}, ${fmtSig(newVertexY)})`,
      eqEn: `y = ${fmtSig(a)}·f(${fmtSig(b)}(x − (${fmtSig(-c)}))) + (${fmtSig(k)}) ⇒ Vertex (${fmtSig(newVertexX)}, ${fmtSig(newVertexY)})`,
      subZh: c !== 0 ? `🚨 注意 f(x + ${fmtSig(c)}) 係移動去 x = ${fmtSig(-c)}（方向相反！）` : `水平縮放 1/${fmtSig(b)}，垂直倍數 ${fmtSig(a)}`,
      subEn: c !== 0 ? `🚨 Note: f(x + ${fmtSig(c)}) shifts to x = ${fmtSig(-c)} (opposite sign!)` : `Horizontal scale 1/${fmtSig(b)}, vertical factor ${fmtSig(a)}`,
    };
  }

  if (st === 's4') {
    const morph = state.logMorph ?? 1.0;
    const n = state.logN ?? 2.0;
    const k = Math.max(0.5, state.logK ?? 2);
    const base = state.logBase ?? 2;
    const logFn = (v) => Math.log(Math.max(1e-6, v)) / Math.log(base);
    const logK = logFn(k);
    return {
      stationId: st,
      morph,
      n,
      k,
      base,
      logK,
      eqZh: `y = ${fmtSig(k)}x^(${fmtSig(n)}) ⇔ log_${base}(y) = ${fmtSig(n)}·log_${base}(x) + ${fmtSig(logK)}`,
      eqEn: `y = ${fmtSig(k)}x^(${fmtSig(n)}) ⇔ log_${base}(y) = ${fmtSig(n)}·log_${base}(x) + ${fmtSig(logK)}`,
      subZh: `直線斜率 = ${fmtSig(n)} ｜ 縱截距 = ${fmtSig(logK)} ⇒ k = ${base}^(${fmtSig(logK)}) = ${fmtSig(k)}`,
      subEn: `Slope = ${fmtSig(n)} | y-intercept = ${fmtSig(logK)} ⇒ k = ${base}^(${fmtSig(logK)}) = ${fmtSig(k)}`,
    };
  }

  if (st === 's5') {
    const locMode = Math.round(state.locMode ?? 0);
    const trailU = state.trailU ?? 1.0;
    const namesZh = ['① 到 P,Q 等距 ⇒ 垂直平分線 x = 0', '② 到 O(0,0) 定距 r=3 ⇒ 圓 x²+y²=9', '③ 到兩相交線等距 ⇒ 一對垂直角平分線 (y=±x)', '④ PA ⊥ PB ⇒ 以 AB 為直徑的圓 x²+y²=6.76'];
    const namesEn = ['1) PA=PB ⇒ Perp. bisector x=0', '2) OP=3 ⇒ Circle x²+y²=9', '3) Equidistant from 2 lines ⇒ y = ±x (2 lines!)', '4) PA⊥PB ⇒ Circle on diameter AB'];
    return {
      stationId: st,
      locMode,
      trailU,
      eqZh: namesZh[locMode] || namesZh[0],
      eqEn: namesEn[locMode] || namesEn[0],
      subZh: locMode === 2 ? '🚨 切記係「兩條互相垂直」嘅直線（紅線警示單條錯解）' : '距離公式兩邊平方 ⇒ 直接轉化為代數軌跡方程',
      subEn: locMode === 2 ? '🚨 TWO perpendicular bisectors (red shows missing 2nd branch)' : 'Square the distance condition to obtain the locus equation directly',
    };
  }

  if (st === 's6') {
    const r = state.cirR ?? 5;
    const c = state.cirC ?? 1;
    const res = computeCircleLineIntersections(r, 1, c);
    const tanC = computeTangentC(r, 1);
    const isTan = Math.abs(res.disc) < 0.08;
    return {
      stationId: st,
      r,
      c,
      tanC,
      disc: res.disc,
      pts: res.pts,
      isTan,
      eqZh: `x² + y² = ${fmtSig(r * r)}（圓心 (0,0), r = ${fmtSig(r)}）`,
      eqEn: `x² + y² = ${fmtSig(r * r)} (Centre (0,0), r = ${fmtSig(r)})`,
      subZh: isTan
        ? `✅ Δ = 0 相切點 (${fmtSig(res.pts[0][0])}, ${fmtSig(res.pts[0][1])}) ｜ 切線⊥半徑`
        : `與 y = x + (${fmtSig(c)}) 聯立 Δ = ${fmtSig(res.disc)} ⇒ ${res.pts.length} 個交點`,
      subEn: isTan
        ? `✅ Δ = 0 Tangent (${fmtSig(res.pts[0][0])}, ${fmtSig(res.pts[0][1])}) | Tangent ⊥ Radius`
        : `With y = x + (${fmtSig(c)}): Δ = ${fmtSig(res.disc)} ⇒ ${res.pts.length} intersection(s)`,
    };
  }

  // st === 's7' Four Centres
  const cx = state.triCx ?? 0;
  const cy = state.triCy ?? 8;
  const fc = computeFourCentres([0, 0], [6, 0], [cx, cy]);
  const kindZh = fc.kind === 'right' ? '直角三角形' : fc.kind === 'acute' ? '銳角（四心全在形內）' : '🚨 鈍角（O 與 H 已飛出形外！）';
  const kindEn = fc.kind === 'right' ? 'Right Δ' : fc.kind === 'acute' ? 'Acute (All Inside)' : '🚨 Obtuse (O & H Outside!)';
  return {
    stationId: st,
    fc,
    eqZh: `${kindZh}｜O(${fmtSig(fc.O[0])},${fmtSig(fc.O[1])}) · H(${fmtSig(fc.H[0])},${fmtSig(fc.H[1])})`,
    eqEn: `${kindEn} | O(${fmtSig(fc.O[0])},${fmtSig(fc.O[1])}) · H(${fmtSig(fc.H[0])},${fmtSig(fc.H[1])})`,
    subZh: `I(${fmtSig(fc.I[0])},${fmtSig(fc.I[1])}) r=${fmtSig(fc.r)} ｜ G(${fmtSig(fc.G[0])},${fmtSig(fc.G[1])}) ｜ R=${fmtSig(fc.R)}`,
    subEn: `I(${fmtSig(fc.I[0])},${fmtSig(fc.I[1])}) r=${fmtSig(fc.r)} | G(${fmtSig(fc.G[0])},${fmtSig(fc.G[1])}) | R=${fmtSig(fc.R)}`,
  };
}
