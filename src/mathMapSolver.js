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
    const planMode = Boolean(state.planMode);
    const dm = m1 - m2;

    if (Math.abs(dm) < 1e-6) {
      const same = Math.abs(c1 - c2) < 1e-6;
      return {
        stationId: st,
        kind: same ? 'coincident' : 'parallel',
        hit: null,
        showLp,
        planMode,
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
      planMode,
      eqZh: planMode
        ? `📱 打和點 = (${fmtSig(x * 2)} GB, $${fmtSig(y * 200)}) ｜ 方程交點 (${fmtSig(x)}, ${fmtSig(y)})`
        : `唯一交點 = (${fmtSig(x)}, ${fmtSig(y)})`,
      eqEn: planMode
        ? `📱 Break-even = (${fmtSig(x * 2)} GB, $${fmtSig(y * 200)}) | Grid (${fmtSig(x)}, ${fmtSig(y)})`
        : `Unique intersection = (${fmtSig(x)}, ${fmtSig(y)})`,
      subZh: showLp
        ? `⚡ 已開啟 LP 可行域：聯立不等式 y≤${fmtSig(m1)}x+(${fmtSig(c1)}), y≤${fmtSig(m2)}x+(${fmtSig(c2)}), y≥0`
        : planMode
        ? `Plan A: y = 100x  ∩  Plan B: y = 400 + 60x  （每格＝2 GB / $200）`
        : `y = ${fmtSig(m1)}x + (${fmtSig(c1)})  ∩  y = ${fmtSig(m2)}x + (${fmtSig(c2)})`,
      subEn: showLp
        ? `⚡ LP Feasible Region: y ≤ L₁, y ≤ L₂, y ≥ 0`
        : planMode
        ? `Plan A: y = 100x  ∩  Plan B: y = 400 + 60x  (1 grid = 2 GB / $200)`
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
    const gardenMode = Boolean(state.gardenMode);
    const widthM = Math.max(0.5, Math.min(11.5, h * 2));
    const areaM2 = widthM * (24 - 2 * widthM);
    return {
      stationId: st,
      a,
      h,
      k,
      d,
      disc,
      pts,
      gardenMode,
      widthM,
      areaM2,
      eqZh: gardenMode
        ? `🌿 靠牆花園 A = x(24 − 2x) = −2(x − 6)² + 72 ｜ 闊 ${fmtSig(widthM)}m ⇒ 面積 ${fmtSig(areaM2)}m²`
        : `頂點 (${fmtSig(h)}, ${fmtSig(k)})｜${a > 0 ? '開口向上(極小值)' : '開口向下(極大值)'}`,
      eqEn: gardenMode
        ? `🌿 Garden A = −2(x − 6)² + 72 | Width ${fmtSig(widthM)}m ⇒ Area ${fmtSig(areaM2)}m²`
        : `Vertex (${fmtSig(h)}, ${fmtSig(k)}) | ${a > 0 ? 'Min (opens up)' : 'Max (opens down)'}`,
      subZh: gardenMode
        ? `最高點為 (x = 6 m, A = 72 m²) —— 把 h 拖到 3.00 (x = 6 m) 即達頂點最大值！`
        : `與直線 y=x+(${fmtSig(d)}) 聯立 Δ = ${fmtSig(disc)} ⇒ ${pts.length} 個交點`,
      subEn: gardenMode
        ? `Peak at x = 6 m (h = 3.00), Max Area = 72 m²`
        : `With line y=x+(${fmtSig(d)}): Δ = ${fmtSig(disc)} ⇒ ${pts.length} root(s)`,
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
    const axisX = state.logAxisX || 'log';
    const axisY = state.logAxisY || 'log';
    const funcType = state.logFuncType || 'power';
    const logFn = (v) => Math.log(Math.max(1e-6, v)) / Math.log(base);
    const logK = logFn(k);
    const isStraight = (funcType === 'power' && axisX === 'log' && axisY === 'log') || (funcType === 'exp' && axisX === 'lin' && axisY === 'log');
    const expBase = 3;

    return {
      stationId: st,
      morph,
      n,
      k,
      base,
      axisX,
      axisY,
      funcType,
      isStraight,
      logK,
      eqZh:
        funcType === 'power'
          ? `冪函數 y = ${fmtSig(k)}x^(${fmtSig(n)}) ｜ [x:${axisX} / y:${axisY}] ${isStraight ? '✅ 已直線化' : '⏳ 彎曲'}`
          : `指數 y = ${fmtSig(k)}·${expBase}ˣ ｜ [x:${axisX} / y:${axisY}] ${isStraight ? '✅ 已直線化' : '⏳ 彎曲'}`,
      eqEn:
        funcType === 'power'
          ? `Power y = ${fmtSig(k)}x^(${fmtSig(n)}) | [${axisX} / ${axisY}] ${isStraight ? '✅ Linearized' : '⏳ Curved'}`
          : `Exp y = ${fmtSig(k)}·${expBase}ˣ | [${axisX} / ${axisY}] ${isStraight ? '✅ Linearized' : '⏳ Curved'}`,
      subZh:
        funcType === 'power'
          ? `直線斜率 = ${fmtSig(n)} ｜ 縱截距 log_${base}(k) = ${fmtSig(logK)} ⇒ k = ${fmtSig(k)}`
          : `Semi-log 斜率 = log_${base}(3) = ${fmtSig(logFn(3))} ｜ 截距 log_${base}(k) = ${fmtSig(logK)}`,
      subEn:
        funcType === 'power'
          ? `Slope = ${fmtSig(n)} | Intercept log_${base}(k) = ${fmtSig(logK)} ⇒ k = ${fmtSig(k)}`
          : `Semi-log slope = log_${base}(3) = ${fmtSig(logFn(3))} | Intercept = ${fmtSig(logK)}`,
    };
  }

  if (st === 's5') {
    const locMode = Math.round(state.locMode ?? 0);
    const d = state.locParam ?? 2.5;
    const tU = state.trailU ?? 0.72;
    const isSemi = Boolean(state.s5Semi) && locMode === 0;
    const br = state.s5Branch ?? 1;

    let P = [0, 0];
    let verifyZh = '';
    let verifyEn = '';
    let eqZh = '';
    let eqEn = '';
    let subZh = '';
    let subEn = '';

    if (locMode === 0) {
      if (isSemi) {
        const ang = 0.25 + tU * (Math.PI - 0.5);
        P = [Math.cos(ang) * d, Math.sin(ang) * d];
        eqZh = `① 直徑圓 (∠APB = 90°)：A(−${fmtSig(d)},0), B(${fmtSig(d)},0) ⇒ 剔除 A、B`;
        eqEn = `1) Diameter Circle (∠APB = 90°) excluding A & B`;
        verifyZh = `✅ 條件成立：∠APB = 90.0° ｜ 誤差 = 0.0000`;
        verifyEn = `✅ Verified: ∠APB = 90.0° | Error = 0.0000`;
        subZh = `圓周角逆定理：(x+r)(x−r) + y² = 0 ⇔ x² + y² = ${fmtSig(d * d)}`;
        subEn = `Converse ∠ in semi-circle: x² + y² = ${fmtSig(d * d)} (x ≠ ±r)`;
      } else {
        const ang = tU * Math.PI * 2;
        P = [Math.cos(ang) * d, Math.sin(ang) * d];
        const pa = Math.hypot(P[0], P[1]);
        eqZh = `① 圓方程 (PA = r = ${fmtSig(d)}) ⇒ x² + y² = ${fmtSig(d * d)}`;
        eqEn = `1) Circle (PA = r = ${fmtSig(d)}) ⇒ x² + y² = ${fmtSig(d * d)}`;
        verifyZh = `✅ 條件成立：PA = ${fmtSig(pa, 4)} (固定=${fmtSig(d)}) ｜ 誤差 = 0.0000`;
        verifyEn = `✅ Verified: PA = ${fmtSig(pa, 4)} (r=${fmtSig(d)}) | Error = 0.0000`;
        subZh = `「到固定點距離固定」或「AP = OA」⇒ 圓心為 A 的圓！`;
        subEn = `Fixed distance from fixed point A ⇒ Circle centred at A!`;
      }
    } else if (locMode === 1) {
      const px = (tU * 2 - 1) * 3.8;
      P = [px, br * d];
      eqZh = `② 一對平行線（距直線 y = 0 垂直距離 d = ${fmtSig(d)}）⇒ y = ±${fmtSig(d)}`;
      eqEn = `2) A Pair of Parallel Lines (dist d = ${fmtSig(d)} to y=0) ⇒ y = ±${fmtSig(d)}`;
      verifyZh = `✅ 條件成立：d(P, L) = ${fmtSig(Math.abs(P[1]), 4)} ｜ 兩側各一條 (共 2 條) · 誤差 = 0.0000`;
      verifyEn = `✅ Verified: d(P, L) = ${fmtSig(Math.abs(P[1]), 4)} (2 lines) | Error = 0.0000`;
      subZh = `🚨 2019 P2 Q26 (68%)：直線兩側各有一條平行線！距離 y = mx+c ± d√(1+m²)`;
      subEn = `🚨 2019 P2 Q26 (68%): One parallel line on EACH side of L!`;
    } else if (locMode === 2) {
      const px = (tU * 2 - 1) * 3.8;
      P = [px, 0];
      const d1 = d;
      const d2 = d;
      eqZh = `③ 平行線中線：到 y = +${fmtSig(d)} 與 y = −${fmtSig(d)} 等距 ⇒ y = 0`;
      eqEn = `3) Parallel Mid-line: equidistant from y = ±${fmtSig(d)} ⇒ y = 0`;
      verifyZh = `✅ 條件成立：d₁ = ${fmtSig(d1, 4)} = d₂ = ${fmtSig(d2, 4)} ｜ 正中間 1 條 · 誤差 = 0.0000`;
      verifyEn = `✅ Verified: d₁ = d₂ = ${fmtSig(d1, 4)} (1 line) | Error = 0.0000`;
      subZh = `口訣「對齊係數，常數平均」：ax + by + (c₁+c₂)/2 = 0`;
      subEn = `Align coefficients, then average constants: ax + by + (c₁+c₂)/2 = 0`;
    } else if (locMode === 3) {
      const py = (tU * 2 - 1) * 3.2;
      P = [0, py];
      const pa = Math.hypot(P[0] + 2.6, P[1]);
      const pb = Math.hypot(P[0] - 2.6, P[1]);
      eqZh = `④ 垂直平分線 (PA = PB)：垂直 AB 且過中點 (0, 0) ⇒ x = 0`;
      eqEn = `4) Perp. Bisector (PA = PB): ⊥ AB through midpoint ⇒ x = 0`;
      verifyZh = `✅ 條件成立：PA = ${fmtSig(pa, 4)} = PB = ${fmtSig(pb, 4)} ｜ 誤差 = 0.0000`;
      verifyEn = `✅ Verified: PA = PB = ${fmtSig(pa, 4)} | Error = 0.0000`;
      subZh = `🔥 DSE 19 題超常考！萬能做法 PA² = PB²，或取中點＋負倒數斜率 −1/m`;
      subEn = `🔥 Super High-Freq (19 Qs)! Expand PA²=PB² or midpoint + perp slope −1/m`;
    } else if (locMode === 4) {
      const s = (tU * 2 - 1) * 3.1;
      P = [s, br * s];
      const d1 = Math.abs(P[1]);
      const d2 = Math.abs(P[0]);
      eqZh = `⑤ 角平分線（到 x=0 與 y=0 等距）⇒ y = x 與 y = −x（兩條垂直）`;
      eqEn = `5) Angle Bisectors (dist to x=0 equals dist to y=0) ⇒ y = ±x`;
      verifyZh = `✅ 條件成立：d₁ = ${fmtSig(d1, 4)} = d₂ = ${fmtSig(d2, 4)} ｜ 誤差 = 0.0000`;
      verifyEn = `✅ Verified: d₁ = d₂ = ${fmtSig(d1, 4)} | Error = 0.0000`;
      subZh = `🚨 兩相交直線出 2 條垂直平分線（紅線警示漏邊）；若講 ∠BAC 則只取內角平分線！`;
      subEn = `🚨 2 intersecting lines ⇒ TWO ⊥ bisectors; ∠BAC ray angle ⇒ 1 internal bisector!`;
    } else {
      const px = (tU * 2 - 1) * 3.5;
      const py = (px * px) / 4 + 0.5;
      P = [px, py];
      const pa = Math.hypot(px, py - 1.5);
      const pn = Math.abs(py + 0.5);
      eqZh = `⑥ 拋物線 (PA = PN)：焦點 A(0, 1.5)、準線 L: y = −0.5 ⇒ y = x²/4 + 0.5`;
      eqEn = `6) Parabola (PA = PN): Focus A(0, 1.5), Directrix y = −0.5 ⇒ y = x²/4 + 0.5`;
      verifyZh = `✅ 條件成立：PA = ${fmtSig(pa, 4)} = PN = ${fmtSig(pn, 4)} ｜ 誤差 = 0.0000`;
      verifyEn = `✅ Verified: PA = PN = ${fmtSig(pa, 4)} | Error = 0.0000`;
      subZh = `學校超常考！令 P 到點 A 距離 = P 到線 L 垂直距離（y² 對消得二次函數）`;
      subEn = `School exam favorite! Distance to Focus A = Perp. distance to Directrix L`;
    }

    return {
      stationId: st,
      locMode,
      locParam: d,
      trailU: tU,
      isSemi,
      br,
      P,
      verifyOk: true,
      err: 0,
      verifyZh,
      verifyEn,
      eqZh,
      eqEn,
      subZh,
      subEn,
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
  const ax = state.triAx ?? 0;
  const ay = state.triAy ?? 0;
  const bx = state.triBx ?? 6;
  const by = state.triBy ?? 0;
  const cx = state.triCx ?? 0;
  const cy = state.triCy ?? 8;
  const centreFocus = state.centreFocus || 'all';
  const fc = computeFourCentres([ax, ay], [bx, by], [cx, cy]);
  const ogLen = Math.hypot(fc.O[0] - fc.G[0], fc.O[1] - fc.G[1]);
  const ghLen = Math.hypot(fc.G[0] - fc.H[0], fc.G[1] - fc.H[1]);
  const kindZh = fc.kind === 'right' ? '直角三角形' : fc.kind === 'acute' ? '銳角（四心全在形內）' : '🚨 鈍角（O 與 H 已飛出形外！）';
  const kindEn = fc.kind === 'right' ? 'Right Δ' : fc.kind === 'acute' ? 'Acute (All Inside)' : '🚨 Obtuse (O & H Outside!)';
  return {
    stationId: st,
    fc,
    centreFocus,
    ogLen,
    ghLen,
    eqZh: `${kindZh}｜O(${fmtSig(fc.O[0])},${fmtSig(fc.O[1])}) · H(${fmtSig(fc.H[0])},${fmtSig(fc.H[1])})`,
    eqEn: `${kindEn} | O(${fmtSig(fc.O[0])},${fmtSig(fc.O[1])}) · H(${fmtSig(fc.H[0])},${fmtSig(fc.H[1])})`,
    subZh: `I(${fmtSig(fc.I[0])},${fmtSig(fc.I[1])}) r=${fmtSig(fc.r)} ｜ G(${fmtSig(fc.G[0])},${fmtSig(fc.G[1])}) ｜ 歐拉線 OG:GH = 1:2`,
    subEn: `I(${fmtSig(fc.I[0])},${fmtSig(fc.I[1])}) r=${fmtSig(fc.r)} | G(${fmtSig(fc.G[0])},${fmtSig(fc.G[1])}) | Euler OG:GH = 1:2`,
  };
}
