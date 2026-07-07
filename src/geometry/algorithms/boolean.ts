import * as turf from '@turf/turf';
import type { Feature, Polygon, MultiPolygon } from 'geojson';
import type { BooleanOperation, BooleanHistoryEntry } from '../types';

/**
 * Perform a boolean operation on two polygons
 * Wraps Turf.js operations with error handling and validation
 * 
 * @param operation - Type of boolean operation
 * @param subject - The main polygon
 * @param clip - The polygon to combine/subtract/intersect
 * @returns Result polygon or null if operation fails
 */
export function booleanOperation(
  operation: BooleanOperation,
  subject: Feature<Polygon | MultiPolygon>,
  clip: Feature<Polygon | MultiPolygon>
): Feature<Polygon | MultiPolygon> | null {
  try {
    // Validate inputs
    if (!isValidPolygon(subject) || !isValidPolygon(clip)) {
      console.warn('Boolean operation: Invalid input geometry');
      return null;
    }

    const fc = turf.featureCollection([subject, clip]);

    switch (operation) {
      case 'union':
        return turf.union(fc) as Feature<Polygon | MultiPolygon> | null;
      case 'difference':
        return turf.difference(fc) as Feature<Polygon | MultiPolygon> | null;
      case 'intersect':
        return turf.intersect(fc) as Feature<Polygon | MultiPolygon> | null;
      default:
        console.warn(`Unknown boolean operation: ${operation}`);
        return null;
    }
  } catch (e) {
    console.error(`Boolean operation '${operation}' failed:`, e);
    return null;
  }
}

/**
 * Perform union on multiple polygons
 * 
 * @param polygons - Array of polygons to union
 * @returns Combined polygon or null
 */
export function unionAll(
  polygons: Feature<Polygon | MultiPolygon>[]
): Feature<Polygon | MultiPolygon> | null {
  if (polygons.length === 0) return null;
  if (polygons.length === 1) return polygons[0];

  try {
    let result = polygons[0];

    for (let i = 1; i < polygons.length; i++) {
      const union = booleanOperation('union', result, polygons[i]);
      if (union) {
        result = union;
      }
    }

    return result;
  } catch (e) {
    console.error('Union all failed:', e);
    return null;
  }
}

/**
 * Subtract multiple polygons from a subject
 * 
 * @param subject - The main polygon
 * @param clips - Array of polygons to subtract
 * @returns Result polygon or null
 */
export function differenceAll(
  subject: Feature<Polygon | MultiPolygon>,
  clips: Feature<Polygon | MultiPolygon>[]
): Feature<Polygon | MultiPolygon> | null {
  if (clips.length === 0) return subject;

  try {
    let result = subject;

    for (const clip of clips) {
      const diff = booleanOperation('difference', result, clip);
      if (diff) {
        result = diff;
      } else {
        // Subject completely consumed
        return null;
      }
    }

    return result;
  } catch (e) {
    console.error('Difference all failed:', e);
    return subject; // Return original on error
  }
}

/**
 * Check if two polygons intersect
 * 
 * @param a - First polygon
 * @param b - Second polygon
 * @returns True if polygons intersect
 */
export function polygonsIntersect(
  a: Feature<Polygon | MultiPolygon>,
  b: Feature<Polygon | MultiPolygon>
): boolean {
  try {
    return turf.booleanIntersects(a, b);
  } catch (e) {
    console.error('Intersection check failed:', e);
    return false;
  }
}

/**
 * Check if polygon A contains polygon B
 * 
 * @param container - The potentially containing polygon
 * @param contained - The potentially contained polygon
 * @returns True if container contains contained
 */
export function polygonContains(
  container: Feature<Polygon | MultiPolygon>,
  contained: Feature<Polygon | MultiPolygon>
): boolean {
  try {
    return turf.booleanContains(container, contained);
  } catch (e) {
    console.error('Contains check failed:', e);
    return false;
  }
}

/**
 * Calculate the area of a polygon in square kilometers
 * 
 * @param polygon - The polygon to measure
 * @returns Area in square kilometers
 */
export function calculateArea(polygon: Feature<Polygon | MultiPolygon>): number {
  try {
    return turf.area(polygon) / 1_000_000; // Convert m² to km²
  } catch (e) {
    console.error('Area calculation failed:', e);
    return 0;
  }
}

/**
 * Validate that a feature is a valid polygon
 */
export function isValidPolygon(
  feature: Feature<Polygon | MultiPolygon>
): boolean {
  if (!feature || !feature.geometry) return false;
  
  const type = feature.geometry.type;
  if (type !== 'Polygon' && type !== 'MultiPolygon') return false;

  try {
    // Additional validation using turf
    const area = turf.area(feature);
    return area > 0;
  } catch {
    return false;
  }
}

/**
 * Attempt to fix invalid polygon geometry
 * 
 * @param polygon - Potentially invalid polygon
 * @returns Fixed polygon or original if fixing fails
 */
export function fixPolygon(
  polygon: Feature<Polygon | MultiPolygon>
): Feature<Polygon | MultiPolygon> {
  try {
    // Buffer by 0 often fixes self-intersections
    const buffered = turf.buffer(polygon, 0, { units: 'meters' });
    if (buffered && isValidPolygon(buffered as Feature<Polygon | MultiPolygon>)) {
      return buffered as Feature<Polygon | MultiPolygon>;
    }
    return polygon;
  } catch {
    return polygon;
  }
}

/**
 * Extract holes from a polygon
 * 
 * @param polygon - The polygon to extract holes from
 * @returns Array of hole coordinate arrays
 */
export function extractHoles(polygon: Feature<Polygon>): number[][][] {
  if (polygon.geometry.type !== 'Polygon') return [];
  
  const coords = polygon.geometry.coordinates;
  if (coords.length <= 1) return [];
  
  return coords.slice(1);
}

/**
 * Add a hole to a polygon
 * 
 * @param polygon - The polygon to modify
 * @param hole - Hole coordinates (closed ring)
 * @returns New polygon with hole added
 */
export function addHole(
  polygon: Feature<Polygon>,
  hole: number[][]
): Feature<Polygon> {
  if (polygon.geometry.type !== 'Polygon') {
    return polygon;
  }

  const newCoords = [...polygon.geometry.coordinates, hole];
  
  return turf.polygon(newCoords, polygon.properties);
}

/**
 * Create a history entry for a boolean operation
 */
export function createBooleanHistoryEntry(
  operation: BooleanOperation,
  clipId: string
): BooleanHistoryEntry {
  return {
    operation,
    clipId,
    timestamp: new Date().toISOString()
  };
}

/**
 * Simplify a polygon while preserving topology
 * 
 * @param polygon - The polygon to simplify
 * @param tolerance - Simplification tolerance
 * @returns Simplified polygon
 */
export function simplifyPolygon(
  polygon: Feature<Polygon | MultiPolygon>,
  tolerance: number = 0.001
): Feature<Polygon | MultiPolygon> {
  try {
    return turf.simplify(polygon, { tolerance, highQuality: true });
  } catch {
    return polygon;
  }
}
