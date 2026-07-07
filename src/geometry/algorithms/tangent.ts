import type { Position } from 'geojson';

/**
 * Calculate the tangent angle at the end of a path
 * Used for aligning arrowheads with the path direction
 * 
 * @param points - Path points
 * @returns Angle in radians
 */
export function getTangentAtEnd(points: Position[]): number {
  if (points.length < 2) return 0;

  const p1 = points[points.length - 2];
  const p2 = points[points.length - 1];

  return Math.atan2(p2[1] - p1[1], p2[0] - p1[0]);
}

/**
 * Calculate the tangent angle at the start of a path
 * 
 * @param points - Path points
 * @returns Angle in radians
 */
export function getTangentAtStart(points: Position[]): number {
  if (points.length < 2) return 0;

  const p1 = points[0];
  const p2 = points[1];

  return Math.atan2(p2[1] - p1[1], p2[0] - p1[0]);
}

/**
 * Calculate the tangent angle at a specific index
 * Uses central difference for interior points
 * 
 * @param points - Path points
 * @param index - Index of the point
 * @returns Angle in radians
 */
export function getTangentAtIndex(points: Position[], index: number): number {
  if (points.length < 2) return 0;
  
  // Clamp index
  index = Math.max(0, Math.min(index, points.length - 1));

  if (index === 0) {
    return getTangentAtStart(points);
  }
  
  if (index === points.length - 1) {
    return getTangentAtEnd(points);
  }

  // Central difference
  const p0 = points[index - 1];
  const p2 = points[index + 1];

  return Math.atan2(p2[1] - p0[1], p2[0] - p0[0]);
}

/**
 * Create an arrowhead polygon at a given position
 * 
 * @param tip - Position of the arrow tip
 * @param angle - Direction angle in radians
 * @param size - Size of the arrowhead in map units
 * @param style - Arrowhead style
 * @returns Array of positions forming a closed polygon
 */
export function createArrowhead(
  tip: Position,
  angle: number,
  size: number,
  style: 'triangle' | 'barbed' | 'open' = 'triangle'
): Position[] {
  const halfAngle = Math.PI / 6; // 30 degrees

  switch (style) {
    case 'triangle': {
      const left: Position = [
        tip[0] - size * Math.cos(angle - halfAngle),
        tip[1] - size * Math.sin(angle - halfAngle)
      ];

      const right: Position = [
        tip[0] - size * Math.cos(angle + halfAngle),
        tip[1] - size * Math.sin(angle + halfAngle)
      ];

      return [tip, left, right, tip];
    }

    case 'barbed': {
      const barbLength = size * 0.7;

      const left: Position = [
        tip[0] - size * Math.cos(angle - halfAngle),
        tip[1] - size * Math.sin(angle - halfAngle)
      ];

      const right: Position = [
        tip[0] - size * Math.cos(angle + halfAngle),
        tip[1] - size * Math.sin(angle + halfAngle)
      ];

      const notch: Position = [
        tip[0] - barbLength * Math.cos(angle),
        tip[1] - barbLength * Math.sin(angle)
      ];

      return [tip, left, notch, right, tip];
    }

    case 'open': {
      const left: Position = [
        tip[0] - size * Math.cos(angle - halfAngle),
        tip[1] - size * Math.sin(angle - halfAngle)
      ];

      const right: Position = [
        tip[0] - size * Math.cos(angle + halfAngle),
        tip[1] - size * Math.sin(angle + halfAngle)
      ];

      // Open style: just lines, but we return as polygon for consistency
      return [left, tip, right, left];
    }

    default:
      return createArrowhead(tip, angle, size, 'triangle');
  }
}

/**
 * Create a military-style attack arrow head
 * Wider and more prominent than standard arrowhead
 * 
 * @param tip - Position of the arrow tip
 * @param angle - Direction angle in radians
 * @param width - Width of the arrow body
 * @param length - Length of the arrowhead
 * @returns Array of positions forming a closed polygon
 */
export function createAttackArrowhead(
  tip: Position,
  angle: number,
  width: number,
  length: number
): Position[] {
  // Attack arrow has a wider, more aggressive shape
  const halfWidth = width / 2;
  const wideWidth = width * 0.8;

  // Calculate perpendicular direction
  const perpAngle = angle + Math.PI / 2;

  // Base points (where arrow body meets head)
  const baseLeft: Position = [
    tip[0] - length * Math.cos(angle) + halfWidth * Math.cos(perpAngle),
    tip[1] - length * Math.sin(angle) + halfWidth * Math.sin(perpAngle)
  ];

  const baseRight: Position = [
    tip[0] - length * Math.cos(angle) - halfWidth * Math.cos(perpAngle),
    tip[1] - length * Math.sin(angle) - halfWidth * Math.sin(perpAngle)
  ];

  // Wing points (extended outward)
  const wingLeft: Position = [
    tip[0] - length * 0.6 * Math.cos(angle) + wideWidth * Math.cos(perpAngle),
    tip[1] - length * 0.6 * Math.sin(angle) + wideWidth * Math.sin(perpAngle)
  ];

  const wingRight: Position = [
    tip[0] - length * 0.6 * Math.cos(angle) - wideWidth * Math.cos(perpAngle),
    tip[1] - length * 0.6 * Math.sin(angle) - wideWidth * Math.sin(perpAngle)
  ];

  return [tip, wingLeft, baseLeft, baseRight, wingRight, tip];
}

/**
 * Calculate the normal (perpendicular) direction at a point on a path
 * 
 * @param points - Path points
 * @param index - Index of the point
 * @returns Normal angle in radians (perpendicular to tangent)
 */
export function getNormalAtIndex(points: Position[], index: number): number {
  return getTangentAtIndex(points, index) + Math.PI / 2;
}

/**
 * Offset a point perpendicular to the path direction
 * 
 * @param point - Original point
 * @param normal - Normal angle in radians
 * @param distance - Offset distance (positive = left, negative = right)
 * @returns Offset position
 */
export function offsetPoint(
  point: Position,
  normal: number,
  distance: number
): Position {
  return [
    point[0] + distance * Math.cos(normal),
    point[1] + distance * Math.sin(normal)
  ];
}

/**
 * Create offset path (parallel to original)
 * Useful for creating arrow body outlines
 * 
 * @param points - Original path points
 * @param distance - Offset distance
 * @returns Offset path
 */
export function offsetPath(points: Position[], distance: number): Position[] {
  if (points.length < 2) return [...points];

  const result: Position[] = [];

  for (let i = 0; i < points.length; i++) {
    const normal = getNormalAtIndex(points, i);
    result.push(offsetPoint(points[i], normal, distance));
  }

  return result;
}
