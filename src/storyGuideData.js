/**
 * Guided Story Mode beats, SM16 6-type Locus Quick Decision Table,
 * Station 4 Transformation Order Challenge, and Station 8 Four-Centre Match.
 */

export const LOCUS_DECISION_TABLE = [
  {
    type: 0,
    col: '#38bdf8',
    kwZh: 'P 到固定點 A 距離固定（PA = r 或 ∠APB = 90°）',
    kwEn: 'Fixed distance from point A (PA = r or ∠APB = 90°)',
    locusZh: '圓（Circle）— 以 A 為圓心／AB 為直徑',
    locusEn: 'Circle — centre A radius r (or diameter AB)',
    eq: '(x−h)² + (y−k)² = r²',
    examTag: '2012/20/21/25 P2',
  },
  {
    type: 1,
    col: '#a78bfa',
    kwZh: 'P 到「一條直線 L」的垂直距離固定 (= d)',
    kwEn: 'Fixed perp. distance d from ONE straight line L',
    locusZh: '一對平行線（兩側各一條）',
    locusEn: 'A pair of parallel lines (one on each side of L)',
    eq: 'y = mx + c ± d√(1+m²)',
    examTag: '2019 P2 Q26',
  },
  {
    type: 2,
    col: '#34d399',
    kwZh: 'P 到「兩條平行線 L₁, L₂」等距',
    kwEn: 'Equidistant from TWO parallel lines L₁, L₂',
    locusZh: '正中間的一條平行線（中線）',
    locusEn: 'One straight mid-line halfway between L₁ & L₂',
    eq: 'ax + by + (c₁+c₂)/2 = 0',
    examTag: '2014/18/23 P2, 12 P1',
  },
  {
    type: 3,
    col: '#fbbf24',
    kwZh: 'P 到兩點 A, B 等距（PA = PB）🔥超常考',
    kwEn: 'Equidistant from two points A, B (PA = PB)',
    locusZh: '線段 AB 的垂直平分線（⊥ AB 且過中點）',
    locusEn: 'Perpendicular bisector of AB',
    eq: '2(x₂−x₁)x + 2(y₂−y₁)y + C = 0',
    examTag: '19 題 (13-25 P1/P2)',
  },
  {
    type: 4,
    col: '#f472b6',
    kwZh: 'P 到「兩條相交直線」或「∠BAC 兩邊」等距',
    kwEn: 'Equidistant from 2 intersecting lines (or rays AB, AC)',
    locusZh: '一對互相垂直的角平分線（∠BAC 則取內角平分線）',
    locusEn: '2 perp. angle bisectors (or internal bisector of ∠BAC)',
    eq: '|a₁x+b₁y+c₁|/√.. = |a₂x+b₂y+c₂|/√..',
    examTag: '2019 P1 Q17',
  },
  {
    type: 5,
    col: '#fb923c',
    kwZh: 'P 到焦點 A 距離 = P 到準線 L 的垂直距離',
    kwEn: 'Dist from focus A equals perp. dist to directrix L',
    locusZh: '拋物線（Parabola：校內超常考）',
    locusEn: 'Parabola with focus A and directrix L',
    eq: 'y = (x−a)²/[2(b−k)] + (b+k)/2',
    examTag: 'SM16 範例 (學校常考)',
  },
];

export const ORDER_CHALLENGE_CARDS = [
  { key: 'r2', zh: '右移 2', en: 'Shift Right 2', col: '#38bdf8' },
  { key: 'up3', zh: '向上 3', en: 'Shift Up 3', col: '#fb7185' },
  { key: 'str2', zh: '垂直拉長 2×', en: 'Vertical Stretch 2×', col: '#fbbf24' },
];

/** Evaluates y = x^2 after applying an ordered sequence of transformations */
export function evalTransformOrder(order) {
  let A = 1;
  let H = 0;
  let K = 0;
  for (const key of order || []) {
    if (key === 'r2') H += 2;
    else if (key === 'up3') K += 3;
    else if (key === 'str2') {
      A *= 2;
      K *= 2;
    }
  }
  const hPart = H === 0 ? 'x²' : `(x ${H > 0 ? '−' : '+'} ${Math.abs(H)})²`;
  const kPart = K === 0 ? '' : ` ${K > 0 ? '+' : '−'} ${Math.abs(K)}`;
  const eq = `y = ${A === 1 ? '' : A}${hPart}${kPart}`;
  const isTarget = order && order.length === 3 && Math.abs(A - 2) < 1e-6 && Math.abs(H - 2) < 1e-6 && Math.abs(K - 3) < 1e-6;
  return { A, H, K, eq, isTarget };
}

export const CENTRE_MATCH_DATA = [
  {
    id: 'O',
    condZh: '到三頂點等距 (垂直平分線)',
    condEn: 'Equidistant from 3 vertices',
    nameZh: '外心 O',
    nameEn: 'Circumcentre O',
    col: '#fbbf24',
  },
  {
    id: 'I',
    condZh: '到三邊等距 (角平分線)',
    condEn: 'Equidistant from 3 sides',
    nameZh: '內心 I',
    nameEn: 'Incentre I',
    col: '#34d399',
  },
  {
    id: 'G',
    condZh: '三頂點座標平均 (中線)',
    condEn: 'Mean of 3 vertices (Medians)',
    nameZh: '重心 G',
    nameEn: 'Centroid G',
    col: '#38bdf8',
  },
  {
    id: 'H',
    condZh: '三條高線交點',
    condEn: 'Intersection of 3 altitudes',
    nameZh: '垂心 H',
    nameEn: 'Orthocentre H',
    col: '#fb7185',
  },
];

export const STORY_BEATS = [
  {
    id: 'b0_cosmos',
    stationId: 'cosmos',
    viewMode: 'cosmos',
    zh: '歡迎嚟到《一個點嘅旅程》：從站 1 一點開始，最後歸於北斗星頂端嘅「北極四心」。',
    en: 'Welcome to "Journey of a Point": start from 1 point in Station 1, end at Polaris Four Centres.',
    goal: null,
  },
  {
    id: 'b1_s1_pt',
    stationId: 's1',
    viewMode: 'station',
    setup: { stationId: 's1', viewMode: 'station', lineStage: 0, lineProg: 1, p1x: 0, p1y: -1, p2x: 2, p2y: 3 },
    zh: '第 1 站：孤零零一個點 A，可以有無數條直線穿過。撳「② 點＋點變線」或者直接喺圖上拖點 B 鎖定方向！',
    en: 'Station 1: 1 point A allows infinite lines. Click "② Point + Point → Line" to lock a unique slope!',
    goal: {
      hintZh: '去到「② 點＋點 變直線」或「③ 1線變2線」，並整出垂直兩線 m₁m₂ = −1',
      hintEn: 'Reach 2-Line stage and make lines perpendicular (m₁m₂ = −1)',
      doneZh: '✅ 搞掂！由 1 點 → 2 點定線 → 1 線變 2 條垂直線 (m₁m₂ = −1)！',
      doneEn: '✅ Nice! 1 point → unique line → perpendicular pair (m₁m₂ = −1)!',
      check: (st, sv) => st.stationId === 's1' && Math.round(st.lineStage) >= 2 && Boolean(sv?.isPerp),
    },
  },
  {
    id: 'b2_plan',
    stationId: 'prologue',
    viewMode: 'station',
    setup: { stationId: 'prologue', viewMode: 'station', planMode: true, simM1: 1.0, simC1: 0, simM2: 0.6, simC2: 2, showLp: false },
    zh: '第 2 站（手機 Plan 戰爭）：Plan A ($100x) 對 Plan B ($400 + $60x)。兩條線交叉嗰點，就係聯立方程嘅解！',
    en: 'Station 2 (Mobile Plan Battle): Plan A ($100x) meets Plan B ($400 + $60x) at their simultaneous solution!',
    goal: {
      hintZh: '嘗試開「平行無解」或「⚡ LP 可行域」睇晒聯立交點威力',
      hintEn: 'Try "Parallel (0 sol)" or "⚡ Show LP Region"',
      doneZh: '✅ 睇明！兩線鎖死一個交點；三條不等式再圍出 LP 可行域！',
      doneEn: '✅ Clear! Two lines give one intersection; 3 inequalities bound an LP region!',
      check: (st, sv) => st.stationId === 'prologue' && (sv?.kind === 'parallel' || Boolean(st.showLp)),
    },
  },
  {
    id: 'b3_garden',
    stationId: 's2',
    viewMode: 'station',
    setup: { stationId: 's2', viewMode: 'station', gardenMode: true, qa: -0.5, qh: 3, qk: 4.5, qLineD: 1 },
    zh: '第 3 站（24m 靠牆花園）：加個平方條線就彎！試下拖頂點 x = h 令花園面積 A = x(24−2x) 達到頂點最大值 72m²！',
    en: 'Station 3 (24m Garden): Squaring bends the graph! Drag x = h to hit peak area (6 m, 72 m²)!',
    goal: {
      hintZh: '將「頂點橫坐標 h」調至 3.00（對應花園闊度 6 m、面積 72 m²）或於一般模式設 Δ = 0',
      hintEn: 'Set vertex h = 3.00 (6m width, max 72 m²) or snap Δ = 0 tangent',
      doneZh: '✅ 配方找到頂點 (6, 72) —— 頂點就係極大／極小值！',
      doneEn: '✅ Completing the square gives peak area 72 m² at width 6 m!',
      check: (st, sv) => st.stationId === 's2' && ((st.gardenMode && Math.abs((st.qh ?? 0) - 3) < 0.3) || Math.abs(sv?.disc ?? 99) < 0.15),
    },
  },
  {
    id: 'b4_trans',
    stationId: 's3',
    viewMode: 'station',
    setup: { stationId: 's3', viewMode: 'station', trH: 2, trB: 1, trA: 1, trK: 0, showTrap: true, showOrderChallenge: true },
    zh: '第 4 站（圖像變換次序）：f(x+2) 反而左移！再試右面「排卡挑戰」，睇點樣由 y = x² 砌出 y = 2(x − 2)² + 3。',
    en: 'Station 4: f(x+2) shifts LEFT! Use the Order Challenge to build y = 2(x − 2)² + 3.',
    goal: {
      hintZh: '完成右上角「變換次序排卡挑戰」（提示：向上平移必須排最後！）',
      hintEn: 'Solve the Transformation Order Challenge (Up shift goes LAST!)',
      doneZh: '✅ 完美！先右移／拉長再向上加 3，先會得出 y = 2(x − 2)² + 3！',
      doneEn: '✅ Exact! Vertical stretch only multiplies prior y, so Up 3 must be last!',
      check: (st) => st.stationId === 's3' && Boolean(st.orderSolved),
    },
  },
  {
    id: 'b5_log',
    stationId: 's4',
    viewMode: 'station',
    setup: { stationId: 's4', viewMode: 'station', logFuncType: 'power', logAxisX: 'lin', logAxisY: 'lin', logMorph: 0, logN: 2, logK: 2, logBase: 2 },
    zh: '第 5 站（對數直線化）：數據 (1,2), (3,18), (9,162) 原圖彎曲；試將 x 軸同 y 軸都轉做 log，即刻「叮」一聲彈直！',
    en: 'Station 5: Curve y = 2x² bends in linear axes. Switch BOTH X and Y axes to log to snap straight!',
    goal: {
      hintZh: '切換「x 軸」同「y 軸」為 log（雙對數），睇三點連成一直線',
      hintEn: 'Toggle BOTH X-axis and Y-axis to log',
      doneZh: '✅ 叮！log-log 一拉直斜率 n = 2；若遇指數 y = kaˣ 則只需單轉 y 軸（semi-log）！',
      doneEn: '✅ Snapped straight! Slope n = 2 on log-log (vs semi-log for y = kaˣ)!',
      check: (st, sv) => st.stationId === 's4' && Boolean(sv?.isStraight) && (st.logMorph ?? 0) >= 0.85,
    },
  },
  {
    id: 'b6_locus',
    stationId: 's5',
    viewMode: 'station',
    setup: { stationId: 's5', viewMode: 'station', locMode: 3, locParam: 2.5, trailU: 0.72, showTrap: false },
    zh: '第 6 站（軌跡 6 大類）：直接喺圖上拖動點 P！無論點走，佢都會死守「PA = PB」或「PA = PN」等距條件（誤差 0.0000）。',
    en: 'Station 6 (6 Locus Types): Drag moving point P right on canvas and watch the condition stay exact (error 0.0000)!',
    goal: {
      hintZh: '拖動動點 P 或切換睇「vi 拋物線 (焦點+準線)」／「ii 一對平行線」',
      hintEn: 'Drag P or try Type ii (Parallel Pair) / Type vi (Parabola)',
      doneZh: '✅ 一句幾何條件，直接翻譯成一條代數軌跡方程！',
      doneEn: '✅ Every geometric rule translates directly into a locus equation!',
      check: (st) => st.stationId === 's5' && (st.locMode === 1 || st.locMode === 5 || Math.abs((st.trailU ?? 0.72) - 0.72) > 0.14),
    },
  },
  {
    id: 'b7_circle',
    stationId: 's6',
    viewMode: 'station',
    setup: { stationId: 's6', viewMode: 'station', cirR: 5, cirC: 3.5, showTrap: false },
    zh: '第 7 站（圓方程與切線）：喺圖上直接上下拖藍線（或撳「相切 Δ=0」），接近圓邊會自動磁力吸附並亮出切線⊥半徑 90°！',
    en: 'Station 7 (Circle): Drag the blue secant line up until it snaps magnetically to Tangent (Δ = 0)!',
    goal: {
      hintZh: '令直線與圓相切（Δ = 0），見證唯一切點＋半徑垂直切線',
      hintEn: 'Reach Tangency (Δ = 0) with radius perpendicular to tangent',
      doneZh: '✅ 相切達成！將直線代入圓方程取 Δ = 0，就係求切線核心！',
      doneEn: '✅ Tangent locked! Substituting line into circle with Δ = 0 is the key!',
      check: (st, sv) => st.stationId === 's6' && Boolean(sv?.isTan),
    },
  },
  {
    id: 'b8_centres',
    stationId: 's7',
    viewMode: 'centres',
    setup: { stationId: 's7', viewMode: 'centres', centreFocus: 'all', triAx: 0, triAy: 0, triBx: 6, triBy: 0, triCx: 0, triCy: 8, showCentreMatch: true },
    zh: '第 8 站終幕（四心與歐拉線）：三條條件鎖一顆心！直接喺圖上拖動任意頂點 A、B、C，整出鈍角三角形睇外心 O 同垂心 H 點樣飛出形外！',
    en: 'Station 8 Finale (Four Centres): Drag vertices A, B, or C on canvas to form an obtuse triangle and watch O & H fly outside!',
    goal: {
      hintZh: '拖動頂點拉出「鈍角三角形」（或完成「四心條件配對」）',
      hintEn: 'Make an Obtuse Triangle (or complete the 4-Centre Match)',
      doneZh: '✅ 完美首尾呼應！由第 1 站一點出發，最終三條條件交出北極四心！',
      doneEn: '✅ Full circle complete! From 1 point in Station 1 to the Four Centres at Polaris!',
      check: (st, sv) => st.stationId === 's7' && (sv?.fc?.kind === 'obtuse' || Boolean(st.centreMatchSolved)),
    },
  },
];
