import type { Feature, LineString, Position } from 'geojson';

/**
 * MILGRAPHICS-STYLE TACTICAL ARROW SYSTEM
 * 
 * Based on MIL-STD-2525 / APP-6 tactical graphics principles.
 * 
 * ========================================================
 * ABSOLUTE DESIGN RULES (DO NOT VIOLATE)
 * ========================================================
 * 
 * 1. Arrow body = LineString (NEVER polygon)
 * 2. Arrow body rendered via MapLibre LINE layer
 * 3. Arrowhead = SYMBOL (SVG icon), NOT geometry
 * 4. Arrowhead rendered via MapLibre SYMBOL layer
 * 5. Arrowhead rotation computed from tangent angle
 * 6. NO filled polygons for arrows
 * 7. NO buffering, NO offsetting, NO boolean ops
 * 
 * An arrow is a SEMANTIC SYMBOL drawn ALONG A PATH.
 * ========================================================
 */

// ============ Types ============

export type TacticalGraphicType = 'attack' | 'axis' | 'counterattack' | 'withdrawal';

export interface TacticalArrow {
  /** Unique identifier */
  id: string;
  /** Kind discriminator */
  kind: 'tactical_arrow';
  /** Type of tactical graphic */
  graphicType: TacticalGraphicType;
  /** Control points (only these are persisted) */
  controlPoints: Position[];
  /** Style properties */
  style: {
    color: string;
    width: number;
  };
  /** Computed heading in degrees (derived, not stored) */
  heading: number;
}

export interface TacticalArrowGeometry {
  /** Smooth spline path for arrow body (LineString) */
  body: Position[];
  /** Tip point of the arrow (for symbol placement) */
  tip: Position;
  /** Direction angle at tip in DEGREES (for icon-rotate) */
  heading: number;
}

// ============ Main Export ============

/**
 * Generate tactical arrow geometry from control points
 * 
 * Returns:
 * - body: LineString coordinates for the arrow path
 * - tip: The tip point (for symbol placement)
 * - heading: Direction angle in DEGREES (for icon-rotate)
 * 
 * NOTE: NO polygon arrowhead is generated.
 * Arrowhead is rendered as SYMBOL layer with icon.
 */
export function generateTacticalArrow(controlPoints: Position[]): TacticalArrowGeometry {
  // Default empty result
  if (controlPoints.length < 2) {
    return { body: [], tip: [0, 0], heading: 0 };
  }
  
  // Generate smooth spline through control points
  const body = generateCatmullRomSpline(controlPoints, 30);
  
  if (body.length < 2) {
    return { 
      body: controlPoints, 
      tip: controlPoints[controlPoints.length - 1], 
      heading: 0 
    };
  }
  
  // Get tip point (end of spline)
  const tip = body[body.length - 1];
  const prev = body[body.length - 2];
  
  // Compute proper geographic bearing from prev to tip
  const toRad = (d: number) => d * Math.PI / 180;
  const toDeg = (r: number) => r * 180 / Math.PI;
  
  const lng1 = toRad(prev[0]);
  const lat1 = toRad(prev[1]);
  const lng2 = toRad(tip[0]);
  const lat2 = toRad(tip[1]);
  
  const y = Math.sin(lng2 - lng1) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - 
            Math.sin(lat1) * Math.cos(lat2) * Math.cos(lng2 - lng1);
  
  // Geographic bearing: 0° = North, 90° = East
  const geoBearing = (toDeg(Math.atan2(y, x)) + 360) % 360;
  
  // Convert to icon rotation: icon points RIGHT (east = 0°)
  // Subtract 90° to convert from geo bearing to icon rotation
  const heading = (geoBearing - 90 + 360) % 360;
  
  return { body, tip, heading };
}

// ============ Spline Generation ============

/**
 * Generate smooth Catmull-Rom spline through control points
 */
function generateCatmullRomSpline(points: Position[], segmentsPerSection = 20): Position[] {
  if (points.length < 2) return points;
  
  // For 2 points, linear interpolation
  if (points.length === 2) {
    const result: Position[] = [];
    for (let i = 0; i <= segmentsPerSection; i++) {
      const t = i / segmentsPerSection;
      result.push([
        points[0][0] + t * (points[1][0] - points[0][0]),
        points[0][1] + t * (points[1][1] - points[0][1])
      ]);
    }
    return result;
  }
  
  // Catmull-Rom spline for 3+ points
  const result: Position[] = [];
  const n = points.length;
  
  for (let i = 0; i < n - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(n - 1, i + 2)];
    
    const segs = Math.ceil(segmentsPerSection / (n - 1));
    for (let j = 0; j < segs; j++) {
      const t = j / segs;
      result.push(catmullRomPoint(p0, p1, p2, p3, t));
    }
  }
  
  // Add final point
  result.push(points[n - 1]);
  return result;
}

/**
 * Catmull-Rom spline interpolation at parameter t
 */
function catmullRomPoint(
  p0: Position, p1: Position, p2: Position, p3: Position,
  t: number
): Position {
  const t2 = t * t;
  const t3 = t2 * t;
  
  // Catmull-Rom basis functions
  const x = 0.5 * (
    (2 * p1[0]) +
    (-p0[0] + p2[0]) * t +
    (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
    (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3
  );
  
  const y = 0.5 * (
    (2 * p1[1]) +
    (-p0[1] + p2[1]) * t +
    (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
    (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3
  );
  
  return [x, y];
}

// ============ Helper Functions ============

function distance(p1: Position, p2: Position): number {
  return Math.sqrt((p2[0] - p1[0]) ** 2 + (p2[1] - p1[1]) ** 2);
}

export function getPathLength(path: Position[]): number {
  let len = 0;
  for (let i = 0; i < path.length - 1; i++) {
    len += distance(path[i], path[i + 1]);
  }
  return len;
}

function getTangentAngle(path: Position[], index: number): number {
  if (path.length < 2) return 0;
  
  const i = Math.max(0, Math.min(index, path.length - 1));
  
  if (i === 0) {
    return Math.atan2(path[1][1] - path[0][1], path[1][0] - path[0][0]);
  }
  if (i === path.length - 1) {
    return Math.atan2(path[i][1] - path[i - 1][1], path[i][0] - path[i - 1][0]);
  }
  
  // Central difference for smoother tangent
  return Math.atan2(path[i + 1][1] - path[i - 1][1], path[i + 1][0] - path[i - 1][0]);
}

// ============ GeoJSON Feature Generation ============

/**
 * Generate GeoJSON LineString Feature for arrow body
 */
export function generateArrowBodyFeature(controlPoints: Position[]): Feature<LineString> {
  const { body } = generateTacticalArrow(controlPoints);
  
  return {
    type: 'Feature',
    geometry: {
      type: 'LineString',
      coordinates: body
    },
    properties: {}
  };
}

/**
 * Generate tip point feature for symbol placement
 * Used for arrowhead symbol layer
 */
export function generateArrowTipFeature(controlPoints: Position[]): Feature<GeoJSON.Point> & { properties: { heading: number } } {
  const { tip, heading } = generateTacticalArrow(controlPoints);
  
  return {
    type: 'Feature',
    geometry: {
      type: 'Point',
      coordinates: tip
    },
    properties: { heading }
  };
}

// ============ Legacy Compatibility ============

/**
 * @deprecated Use generateTacticalArrow instead
 * This function exists only for backward compatibility during migration
 */
export function generateAttackArrow(controlPoints: Position[]): Position[] {
  // Return body coordinates for backward compatibility with polygon-based code
  const { body } = generateTacticalArrow(controlPoints);
  return body;
}
