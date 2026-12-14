/**
 * Analytical 2D/3D math helpers for HKDSE Compulsory Part MathMap Reel.
 */

export function computeFourCentres(A, B, C) {
  const [x1, y1] = A;
  const [x2, y2] = B;
  const [x3, y3] = C;

  // Side lengths: a opposite A, b opposite B, c opposite C
  const a = Math.hypot(x2 - x3, y2 - y3);
  const b = Math.hypot(x1 - x3, y1 - y3);
  const c = Math.hypot(x1 - x2, y1 - y2);

  // Centroid G
  const G = [(x1 + x2 + x3) / 3, (y1 + y2 + y3) / 3];

  // Incentre I & radius r
  const perim = a + b + c || 1;
  const I = [(a * x1 + b * x2 + c * x3) / perim, (a * y1 + b * y2 + c * y3) / perim];
  const area2 = Math.abs((x2 - x1) * (y3 - y1) - (x3 - x1) * (y2 - y1));
  const r = area2 / perim;

  // Circumcentre O & radius R
  const d = 2 * (x1 * (y2 - y3) + x2 * (y3 - y1) + x3 * (y1 - y2));
  const sq1 = x1 * x1 + y1 * y1;
  const sq2 = x2 * x2 + y2 * y2;
  const sq3 = x3 * x3 + y3 * y3;
  const Ox = (sq1 * (y2 - y3) + sq2 * (y3 - y1) + sq3 * (y1 - y2)) / (d || 1e-6);
  const Oy = (sq1 * (x3 - x2) + sq2 * (x1 - x3) + sq3 * (x2 - x1)) / (d || 1e-6);
  const O = [Ox, Oy];
  const R = Math.hypot(x1 - Ox, y1 - Oy);

  // Orthocentre H = A + B + C - 2*O (exact Euclidean identity!)
  const H = [x1 + x2 + x3 - 2 * Ox, y1 + y2 + y3 - 2 * Oy];

  // Angle classification (acute / right / obtuse)
  const sides2 = [a * a, b * b, c * c].sort((u, v) => u - v);
  const diff = sides2[0] + sides2[1] - sides2[2];
  const kind = Math.abs(diff) < 1e-2 ? 'right' : diff > 0 ? 'acute' : 'obtuse';

  // Altitudes & perpendicular bisector endpoints for visualization
  const footOnLine = (P, L1, L2) => {
    const dx = L2[0] - L1[0];
    const dy = L2[1] - L1[1];
    const denom = dx * dx + dy * dy || 1;
    const t = ((P[0] - L1[0]) * dx + (P[1] - L1[1]) * dy) / denom;
    return [L1[0] + t * dx, L1[1] + t * dy];
  };

  return {
    A,
    B,
    C,
    O,
    I,
    G,
    H,
    R,
    r,
    kind,
    midAB: [(x1 + x2) * 0.5, (y1 + y2) * 0.5],
    midBC: [(x2 + x3) * 0.5, (y2 + y3) * 0.5],
    midAC: [(x1 + x3) * 0.5, (y1 + y3) * 0.5],
    footC: footOnLine(C, A, B),
    footA: footOnLine(A, B, C),
    footB: footOnLine(B, A, C),
  };
}

/**
 * Generates curve points for y = 2x^2 smoothly morphing from:
 * morphU = 0: scaled linear curve in coordinate space
 * morphU = 1: exact straight line log2(y) = 2*log2(x) + 1
 */
export function computeLogMorphPoints(morphU, steps = 48) {
  const u = Math.max(0, Math.min(1, morphU));
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const s = i / steps;
    const xVal = 0.6 + s * 4.4; // x in [0.6, 5.0]
    const yVal = 2 * xVal * xVal; // [0.72, 50]

    // Linear view scaled into [-3.5..3.5, -0.5..5.2]
    const linX = (xVal - 2.6) * 1.15;
    const linY = (yVal / 50) * 5.6;

    // Log2-Log2 view: log2(x) in [-0.737, 2.322], log2(y) in [-0.474, 5.644]
    const logX = Math.log2(xVal) * 1.35;
    const logY = (2 * Math.log2(xVal) + 1) * 0.88;

    pts.push([linX + (logX - linX) * u, linY + (logY - linY) * u]);
  }
  return pts;
}

export function computeLogMorphSampleDots(morphU) {
  const u = Math.max(0, Math.min(1, morphU));
  return [1, 2, 4].map((xVal) => {
    const yVal = 2 * xVal * xVal;
    const linX = (xVal - 2.6) * 1.15;
    const linY = (yVal / 50) * 5.6;
    const logX = Math.log2(xVal) * 1.35;
    const logY = (2 * Math.log2(xVal) + 1) * 0.88;
    return {
      label: `(${xVal}, ${yVal})`,
      x: linX + (logX - linX) * u,
      y: linY + (logY - linY) * u,
    };
  });
}

export function computeTangentC(r, m) {
  return r * Math.sqrt(1 + m * m);
}

export function computeCircleLineIntersections(r, m, c) {
  // Solve x^2 + (mx + c)^2 = r^2  =>  (1+m^2)x^2 + 2mc x + (c^2 - r^2) = 0
  const a = 1 + m * m;
  const b = 2 * m * c;
  const k = c * c - r * r;
  const disc = b * b - 4 * a * k;
  if (disc < -1e-6) return { disc, pts: [] };
  if (Math.abs(disc) <= 1e-4) {
    const x = -b / (2 * a);
    return { disc: 0, pts: [[x, m * x + c]] };
  }
  const sq = Math.sqrt(disc);
  const x1 = (-b + sq) / (2 * a);
  const x2 = (-b - sq) / (2 * a);
  return {
    disc,
    pts: [
      [x1, m * x1 + c],
      [x2, m * x2 + c],
    ],
  };
}
