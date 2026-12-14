const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const easeOutBack = (t) => {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function drawGlassBox(ctx, x, y, w, h, r, fill, stroke, strokeW = 2, shadowColor = null, shadowBlur = 22) {
  ctx.save();
  if (shadowColor) {
    ctx.shadowColor = shadowColor;
    ctx.shadowBlur = shadowBlur;
  }
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.shadowBlur = 0;
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = strokeW;
    ctx.stroke();
  }
  ctx.restore();
}

const BENTO_TILES = [
  { key: 'cosmos', title: '① 3D 數學星圖＋三暗線', sub: '序幕聯立到四心 · 一脈串通', col: '#38bdf8' },
  { key: 'transform', title: '② 配方＋變換紅金陷阱', sub: 'f(x+2) 錯右移 vs 真左移', col: '#fb7185' },
  { key: 'log', title: '③ 對數網格拉直魔法', sub: '換把尺 + log₂ / log₁₀ 底數防伏', col: '#fbbf24' },
  { key: 'circle', title: '④ 軌跡頻閃＋圓相切', sub: 'PM=QM 成長 · Δ=0 完美相切', col: '#34d399' },
  { key: 'centres', title: '⑤ 四心鈍角飛出界實錄', sub: '拖一角即時睇 O / H 飛出形外', col: '#a78bfa' },
  { key: 'routeLp', title: '⑥ 一題多路＋LP 速算', sub: 'R1–R4 五步拆解 × 接駁 LP 程式', col: '#f59e0b' },
];

const SUBTITLES = [
  { t0: 0.2, t1: 2.5, main: '中二學到中六，DSE 其實只做緊一件事', sub: '兩條直線一個交點 — 所有數學都係「搵一點」' },
  { t0: 2.6, t1: 4.9, main: '序幕＋七大站｜三條隱藏主線全串聯', sub: '換座標 (金) · 條件→方程 (綠) · 圖↔數 (藍)' },
  { t0: 5.1, t1: 7.7, main: '二次頂點：配方即係搬原點去 (2, −1)', sub: 'R2 聯立直線：y = x²−4x+3 交 (1,0), (4,3)' },
  { t0: 7.9, t1: 10.7, main: '圖像變換陷阱：f(x+2) 係左移唔係右移！', sub: '千祈唔好錯移右邊（紅線）· 先縮後移要看清' },
  { t0: 10.8, t1: 13.9, main: '對數換把尺：將 y = 2x² 曲線當場拉直！', sub: 'log y 對 log x 斜率 = 2 · 記得睇清楚 log 底數' },
  { t0: 14.1, t1: 17.9, main: '一句幾何條件，即時長出整條軌跡方程', sub: 'PM = QM ⇒ 垂直平分線（兩線相交出雙角平分線）' },
  { t0: 18.1, t1: 20.1, main: '圓方程大伏：2x²+2y²... 記得先除首項 2！', sub: '唔先化簡直接除 2 計半徑就會畫錯假圓' },
  { t0: 20.2, t1: 22.9, main: '直線代入圓方程 ⇒ 二次 Δ = 0 即刻相切！', sub: '切線永遠垂直於圓心半徑 · 回呼序幕聯立方程' },
  { t0: 23.1, t1: 26.7, main: '終幕四心：由兩條線進化成「三條件交一顆心」', sub: 'R1 直角△：外心 (3,4) · 內心 (2,2) · 重心 (2,8/3) · 垂心 (0,0)' },
  { t0: 26.8, t1: 30.4, main: '拖成鈍角！外心 O 同垂心 H 即刻飛出三角形外！', sub: '歐拉線 H–G–O 永遠共線分 2:1 · 內心同重心留形內' },
  { t0: 30.6, t1: 32.1, main: '從中二一個交點出發，最後中五返到一顆心', sub: '一幅數學知識地圖，打通整個 HKDSE Compulsory Part' },
];

export function drawReelHud2D(ctx, t, totalDur, { W, H, labels, bentoSnaps }) {
  // 1. Top Progress Bar & Brand Header Pill (Uni+ Education)
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(60, 56, W - 120, 6);
  const pg = ctx.createLinearGradient(60, 0, W - 60, 0);
  pg.addColorStop(0, '#38bdf8');
  pg.addColorStop(0.5, '#fbbf24');
  pg.addColorStop(1, '#34d399');
  ctx.fillStyle = pg;
  ctx.fillRect(60, 56, (W - 120) * clamp01(t / totalDur), 6);

  drawGlassBox(ctx, 60, 82, 680, 54, 27, 'rgba(6, 13, 28, 0.88)', 'rgba(56, 189, 248, 0.45)', 1.8);
  ctx.fillStyle = '#e0f2fe';
  ctx.font = '800 22px "Noto Sans HK", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Uni+ 薈進教育｜HKDSE 數學知識地圖 (F.2 → F.6)', 86, 109);

  // Syllabus Tag Pill (F vs NF)
  if (t < 32.2) {
    let fTag = 'Foundation (F)';
    let fCol = '#38bdf8';
    if (t >= 7.8 && t < 30.5) {
      fTag = 'Non-Foundation (NF)';
      fCol = '#fbbf24';
    } else if (t >= 30.5) {
      fTag = 'F + NF 全線貫通';
      fCol = '#34d399';
    }
    drawGlassBox(ctx, W - 315, 82, 255, 54, 27, 'rgba(6, 13, 28, 0.88)', fCol, 1.8);
    ctx.fillStyle = fCol;
    ctx.font = '800 20px "Noto Sans HK", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(fTag, W - 187.5, 109);
  }
  ctx.restore();

  // 2. Projected 3D Scene Labels
  if (t < 32.2 && labels && labels.length) {
    ctx.save();
    for (const lbl of labels) {
      if (!lbl.visible || lbl.y < 320 || lbl.y > 1400) continue;
      ctx.font = '800 24px "Noto Sans HK", sans-serif';
      const tw = ctx.measureText(lbl.text).width + 24;
      drawGlassBox(ctx, lbl.x - tw * 0.5, lbl.y - 19, tw, 38, 9, 'rgba(4, 9, 20, 0.86)', lbl.color, 1.6);
      ctx.fillStyle = lbl.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lbl.text, lbl.x, lbl.y);
    }
    ctx.restore();
  }

  // 3. Act Banner Cards (Top Area y=168..310)
  if (t < 2.6) {
    const pop = easeOutBack(clamp01(t / 0.42));
    ctx.save();
    ctx.translate(W * 0.5, 250);
    ctx.scale(pop, pop);
    drawGlassBox(ctx, -455, -88, 910, 176, 24, 'rgba(6, 12, 26, 0.88)', 'rgba(56, 189, 248, 0.72)', 2.4);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7dd3fc';
    ctx.font = '800 28px "Noto Sans HK", sans-serif';
    ctx.fillText('序幕｜中二 聯立方程（Compulsory Part 主線）', 0, -40);
    ctx.fillStyle = '#ffe59e';
    ctx.font = '900 48px "Noto Sans HK", sans-serif';
    ctx.fillText('其實成個 DSE 都只做緊：搵一點！', 0, 22);
    ctx.restore();
  } else if (t < 5.0 || (t >= 30.5 && t < 32.2)) {
    drawGlassBox(ctx, 75, 168, 930, 146, 22, 'rgba(6, 13, 28, 0.90)', 'rgba(251, 191, 36, 0.68)', 2.2);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe59e';
    ctx.font = '900 38px "Noto Sans HK", sans-serif';
    ctx.fillText(t < 10 ? 'HKDSE 數學宇宙｜序幕 ＋ 七站全圖' : '首尾呼應：兩線一點 → 三條件一顆心', W * 0.5, 218);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 24px "Noto Sans HK", sans-serif';
    ctx.fillText('🟡 換座標 (2→3→4)   🟢 條件→方程 (5→6→7)   🔵 圖↔數 (1→2→4)', W * 0.5, 274);
  } else if (t < 14.0) {
    let head = '🟡 主線一：換座標 (第 2 → 3 → 4 站)';
    let sub = '';
    let col = '#fbbf24';
    if (t < 7.8) sub = '第 2 站｜配方搬原點：(x−2)²−1 → 頂點 (2,−1) · R2';
    else if (t < 10.8) {
      head = '🚨 第 3 站｜圖像變換紅金陷阱對比';
      sub = 'f(x+2) 係向「左」移 2（金 ✓），錯移右即失分（紅 ✕）';
      col = '#fb7185';
    } else {
      sub = '第 4 站｜Log-Log 換尺：y = 2x² 當場拉直成斜率 2 直線！';
    }
    drawGlassBox(ctx, 75, 168, 930, 128, 22, 'rgba(7, 15, 32, 0.90)', col, 2.4);
    ctx.textAlign = 'center';
    ctx.fillStyle = col;
    ctx.font = '900 35px "Noto Sans HK", sans-serif';
    ctx.fillText(head, W * 0.5, 216);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 25px "Noto Sans HK", sans-serif';
    ctx.fillText(sub, W * 0.5, 266);
  } else if (t < 23.0) {
    let head = '🟢 主線二：條件 → 方程 (第 5 → 6 站)';
    let sub = '第 5 站｜軌跡頻閃：動點保持 MP=MQ 長出垂直平分線';
    let col = '#34d399';
    if (t >= 18.0 && t < 20.1) {
      head = '🚨 第 6 站｜圓方程首項系數致命陷阱';
      sub = '2x²+2y²... 未先除 2 就代 D/2 ⇒ 半徑出事！';
      col = '#fb7185';
    } else if (t >= 20.1) {
      sub = 'R4 圓與直線代入得二次 Δ = 0 ⇒ 剛好相切（切線⊥半徑）';
    }
    drawGlassBox(ctx, 75, 168, 930, 128, 22, 'rgba(7, 15, 32, 0.90)', col, 2.4);
    ctx.textAlign = 'center';
    ctx.fillStyle = col;
    ctx.font = '900 35px "Noto Sans HK", sans-serif';
    ctx.fillText(head, W * 0.5, 216);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 24.5px "Noto Sans HK", sans-serif';
    ctx.fillText(sub, W * 0.5, 266);
  } else if (t < 30.5) {
    const isObtuse = t >= 26.8;
    const col = isObtuse ? '#fb7185' : '#a78bfa';
    drawGlassBox(ctx, 75, 168, 930, 128, 22, 'rgba(7, 15, 32, 0.90)', col, 2.4);
    ctx.textAlign = 'center';
    ctx.fillStyle = col;
    ctx.font = '900 35px "Noto Sans HK", sans-serif';
    ctx.fillText(isObtuse ? '🚨 終幕｜拖成鈍角：O 與 H 飛出三角形外！' : '👑 終幕 第 7 站｜四心合一 × 歐拉線 (R1)', W * 0.5, 216);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 24.5px "Noto Sans HK", sans-serif';
    ctx.fillText(isObtuse ? '外心 O + 垂心 H 必在鈍角形外 · 重心 G 永遠分 H–O 2:1' : 'R1 △(0,0)(6,0)(0,8)：O(3,4) · I(2,2) · G(2,8/3) · H(0,0)', W * 0.5, 266);

    // 5-Step Solving Chain Bar above subtitles (y = 1345..1410)
    const steps = ['① 讀條件', '② 揀寫法', '③ 換座標', '④ 求關鍵物', '⑤ 驗答案'];
    const activeIdx = Math.min(4, Math.floor(((t - 23.0) / 7.5) * 5));
    const sw = 180;
    const gap = 12;
    const sx0 = (W - (steps.length * sw + (steps.length - 1) * gap)) * 0.5;
    steps.forEach((st, idx) => {
      const lit = idx <= activeIdx;
      const bx = sx0 + idx * (sw + gap);
      drawGlassBox(ctx, bx, 1346, sw, 56, 14, lit ? 'rgba(245, 158, 11, 0.25)' : 'rgba(8, 15, 32, 0.85)', lit ? '#fbbf24' : 'rgba(148,163,184,0.3)', 1.8);
      ctx.fillStyle = lit ? '#fef3c7' : '#94a3b8';
      ctx.font = '800 21px "Noto Sans HK", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(st, bx + sw * 0.5, 1374);
    });
  } else if (t >= 32.2) {
    // Act 5: 6-Tile Live-Rendered Bento Overview + CTA
    const bentoAlpha = smoothstep(32.2, 32.75, t);
    ctx.save();
    ctx.globalAlpha = bentoAlpha;
    ctx.fillStyle = 'rgba(4, 9, 20, 0.82)';
    ctx.fillRect(0, 148, W, H - 148);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe59e';
    ctx.font = '900 45px "Noto Sans HK", sans-serif';
    ctx.fillText('HKDSE 數學知識地圖｜6 大核心模組', W * 0.5, 218);
    ctx.fillStyle = '#93c5fd';
    ctx.font = '700 24.5px "Noto Sans HK", sans-serif';
    ctx.fillText('中二到中六 Compulsory Part · 一幅圖打通全科考點', W * 0.5, 266);

    const cols = 2;
    const cardW = 468;
    const imgH = 292.5; // exact 1.60 aspect ratio for 640x400 snapshots!
    const footerH = 74;
    const cardH = imgH + footerH;
    const gapX = 28;
    const gapY = 24;
    const startX = (W - (cardW * cols + gapX)) * 0.5;
    const startY = 310;

    BENTO_TILES.forEach((b, i) => {
      const pop = easeOutBack(clamp01((t - (32.2 + i * 0.32)) / 0.35));
      if (pop <= 0.01) return;
      const colIdx = i % 2;
      const rowIdx = Math.floor(i / 2);
      const bx = startX + colIdx * (cardW + gapX);
      const by = startY + rowIdx * (cardH + gapY);

      ctx.save();
      ctx.translate(bx + cardW * 0.5, by + cardH * 0.5);
      ctx.scale(pop, pop);
      ctx.translate(-cardW * 0.5, -cardH * 0.5);

      drawGlassBox(ctx, 0, 0, cardW, cardH, 18, 'rgba(10, 18, 38, 0.96)', b.col, 2.2, 'rgba(0,0,0,0.55)', 18);
      if (bentoSnaps && bentoSnaps[b.key]) {
        ctx.save();
        roundRectPath(ctx, 4, 4, cardW - 8, imgH - 4, 14);
        ctx.clip();
        ctx.drawImage(bentoSnaps[b.key], 4, 4, cardW - 8, imgH - 4);
        ctx.restore();
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = b.col;
      ctx.font = '800 22px "Noto Sans HK", sans-serif';
      ctx.fillText(b.title, 14, imgH + 28);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 18.5px "Noto Sans HK", sans-serif';
      ctx.fillText(b.sub, 14, imgH + 56);
      ctx.restore();
    });

    const ctaSc = easeOutBack(clamp01((t - 34.6) / 0.45));
    if (ctaSc > 0.01) {
      ctx.save();
      ctx.translate(W * 0.5, 1595);
      ctx.scale(ctaSc, ctaSc);
      const gradFill = ctx.createLinearGradient(-460, -85, 460, 85);
      gradFill.addColorStop(0, 'rgba(14, 116, 144, 0.92)');
      gradFill.addColorStop(1, 'rgba(180, 83, 9, 0.92)');
      drawGlassBox(ctx, -460, -88, 920, 176, 28, gradFill, '#ffe59e', 3.5, 'rgba(251, 191, 36, 0.45)', 30);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 42px "Noto Sans HK", sans-serif';
      ctx.fillText('DM「MATHMAP」免費攞 DSE 互動地圖 🔥', 0, -14);
      ctx.fillStyle = '#fef3c7';
      ctx.font = '700 25px "Noto Sans HK", sans-serif';
      ctx.fillText('Uni+ Education 薈進教育 · 留言再送 LP 計數機攻略', 0, 44);
      ctx.restore();
    }
    ctx.restore();
  }

  // 4. Crisp Bottom Cantonese Subtitles (t < 32.1)
  const cue = SUBTITLES.find((c) => t >= c.t0 && t < c.t1);
  if (cue) {
    const fade = Math.min(1, (t - cue.t0) / 0.16, (cue.t1 - t) / 0.16);
    ctx.save();
    ctx.globalAlpha = clamp01(fade);
    drawGlassBox(ctx, 64, 1435, W - 128, 156, 22, 'rgba(4, 9, 20, 0.90)', 'rgba(148, 163, 184, 0.35)', 1.8);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 37px "Noto Sans HK", sans-serif';
    ctx.fillText(cue.main, W * 0.5, 1490);
    ctx.fillStyle = '#fde68a';
    ctx.font = '700 26px "Noto Sans HK", sans-serif';
    ctx.fillText(cue.sub, W * 0.5, 1548);
    ctx.restore();
  }
}
