import type { Position } from 'geojson';
import type { SplineType } from '../types';

/**
 * Catmull-Rom spline interpolation
 * Creates a smooth curve passing through all control points
 * 
 * @param points - Control points for the spline
 * @param tension - Curve tension (0 = loose, 1 = tight), default 0.5
 * @param segmentsPerSpan - Number of interpolated points per span
 * @returns Densified array of positions along the spline
 */
export function catmullRomSpline(
  points: Position[],
  tension: number = 0.5,
  segmentsPerSpan: number = 20
): Position[] {
  if (points.length < 2) return [...points];
  if (points.length === 2) return [...points];

  const result: Position[] = [];

  // Pad with phantom points for smooth endpoints
  const padded: Position[] = [
    points[0],
    ...points,
    points[points.length - 1]
  ];

  for (let i = 1; i < padded.length - 2; i++) {
    const p0 = padded[i - 1];
    const p1 = padded[i];
    const p2 = padded[i + 1];
    const p3 = padded[i + 2];

    for (let t = 0; t < segmentsPerSpan; t++) {
      const s = t / segmentsPerSpan;
      result.push(catmullRomPoint(p0, p1, p2, p3, s, tension));
    }
  }

  // Add final point
  result.push(points[points.length - 1]);

  return result;
}

/**
 * Calculate a single point on a Catmull-Rom spline segment
 */
function catmullRomPoint(
  p0: Position,
  p1: Position,
  p2: Position,
  p3: Position,
  t: number,
  tension: number
): Position {
  const t2 = t * t;
  const t3 = t2 * t;

  // Tangent vectors
  const m1x = tension * (p2[0] - p0[0]);
  const m1y = tension * (p2[1] - p0[1]);
  const m2x = tension * (p3[0] - p1[0]);
  const m2y = tension * (p3[1] - p1[1]);

  // Hermite basis functions
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;

  return [
    h00 * p1[0] + h10 * m1x + h01 * p2[0] + h11 * m2x,
    h00 * p1[1] + h10 * m1y + h01 * p2[1] + h11 * m2y
  ];
}

/**
 * Quadratic Bezier spline interpolation
 * 
 * @param points - Control points (minimum 3)
 * @param segmentsPerSpan - Number of interpolated points per span
 * @returns Densified array of positions along the curve
 */
export function quadraticBezierSpline(
  points: Position[],
  segmentsPerSpan: number = 20
): Position[] {
  if (points.length < 3) return [...points];

  const result: Position[] = [];

  for (let i = 0; i < points.length - 2; i += 2) {
    const p0 = points[i];
    const p1 = points[i + 1]; // Control point
    const p2 = points[Math.min(i + 2, points.length - 1)];

    for (let t = 0; t <= segmentsPerSpan; t++) {
      const s = t / segmentsPerSpan;
      result.push(quadraticBezierPoint(p0, p1, p2, s));
    }
  }

  return result;
}

/**
 * Calculate a single point on a quadratic Bezier curve
 */
function quadraticBezierPoint(
  p0: Position,
  p1: Position,
  p2: Position,
  t: number
): Position {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;

  return [
    mt2 * p0[0] + 2 * mt * t * p1[0] + t2 * p2[0],
    mt2 * p0[1] + 2 * mt * t * p1[1] + t2 * p2[1]
  ];
}

/**
 * Cubic Bezier spline interpolation
 * 
 * @param points - Control points (groups of 4: start, control1, control2, end)
 * @param segmentsPerSpan - Number of interpolated points per span
 * @returns Densified array of positions along the curve
 */
export function cubicBezierSpline(
  points: Position[],
  segmentsPerSpan: number = 20
): Position[] {
  if (points.length < 4) return [...points];

  const result: Position[] = [];

  for (let i = 0; i < points.length - 3; i += 3) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const p2 = points[i + 2];
    const p3 = points[i + 3];

    for (let t = 0; t <= segmentsPerSpan; t++) {
      const s = t / segmentsPerSpan;
      result.push(cubicBezierPoint(p0, p1, p2, p3, s));
    }
  }

  return result;
}

/**
 * Calculate a single point on a cubic Bezier curve
 */
function cubicBezierPoint(
  p0: Position,
  p1: Position,
  p2: Position,
  p3: Position,
  t: number
): Position {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const mt3 = mt2 * mt;
  const t2 = t * t;
  const t3 = t2 * t;

  return [
    mt3 * p0[0] + 3 * mt2 * t * p1[0] + 3 * mt * t2 * p2[0] + t3 * p3[0],
    mt3 * p0[1] + 3 * mt2 * t * p1[1] + 3 * mt * t2 * p2[1] + t3 * p3[1]
  ];
}

/**
 * Generate spline based on type
 */
export function generateSpline(
  points: Position[],
  type: SplineType,
  options: { tension?: number; segments?: number } = {}
): Position[] {
  const { tension = 0.5, segments = 20 } = options;

  switch (type) {
    case 'catmull-rom':
      return catmullRomSpline(points, tension, segments);
    case 'bezier':
      return cubicBezierSpline(points, segments);
    default:
      return catmullRomSpline(points, tension, segments);
  }
}

/**
 * Simplify a path using Douglas-Peucker algorithm
 * Reduces point count while preserving shape
 * 
 * @param points - Input points
 * @param tolerance - Maximum deviation allowed
 * @returns Simplified point array
 */
export function simplifyPath(points: Position[], tolerance: number): Position[] {
  if (points.length <= 2) return [...points];

  let maxDist = 0;
  let maxIndex = 0;

  const first = points[0];
  const last = points[points.length - 1];

  for (let i = 1; i < points.length - 1; i++) {
    const dist = perpendicularDistance(points[i], first, last);
    if (dist > maxDist) {
      maxDist = dist;
      maxIndex = i;
    }
  }

  if (maxDist > tolerance) {
    const left = simplifyPath(points.slice(0, maxIndex + 1), tolerance);
    const right = simplifyPath(points.slice(maxIndex), tolerance);
    return [...left.slice(0, -1), ...right];
  }

  return [first, last];
}

/**
 * Calculate perpendicular distance from a point to a line
 */
function perpendicularDistance(
  point: Position,
  lineStart: Position,
  lineEnd: Position
): number {
  const [x, y] = point;
  const [x1, y1] = lineStart;
  const [x2, y2] = lineEnd;

  const A = x - x1;
  const B = y - y1;
  const C = x2 - x1;
  const D = y2 - y1;

  const dot = A * C + B * D;
  const lenSq = C * C + D * D;
  let param = -1;

  if (lenSq !== 0) param = dot / lenSq;

  let xx: number, yy: number;

  if (param < 0) {
    xx = x1;
    yy = y1;
  } else if (param > 1) {
    xx = x2;
    yy = y2;
  } else {
    xx = x1 + param * C;
    yy = y1 + param * D;
  }

  const dx = x - xx;
  const dy = y - yy;

  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Calculate the total length of a path
 */
export function pathLength(points: Position[]): number {
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i][0] - points[i - 1][0];
    const dy = points[i][1] - points[i - 1][1];
    length += Math.sqrt(dx * dx + dy * dy);
  }
  return length;
}

/**
 * Get a point at a specific distance along a path
 */
export function pointAlongPath(points: Position[], distance: number): Position {
  if (points.length < 2) return points[0] || [0, 0];
  
  let accumulated = 0;
  
  for (let i = 1; i < points.length; i++) {
    const dx = points[i][0] - points[i - 1][0];
    const dy = points[i][1] - points[i - 1][1];
    const segmentLength = Math.sqrt(dx * dx + dy * dy);
    
    if (accumulated + segmentLength >= distance) {
      const t = (distance - accumulated) / segmentLength;
      return [
        points[i - 1][0] + t * dx,
        points[i - 1][1] + t * dy
      ];
    }
    
    accumulated += segmentLength;
  }
  
  return points[points.length - 1];
}
