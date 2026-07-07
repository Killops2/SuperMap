import * as turf from '@turf/turf';
import type { Feature, Polygon, MultiPolygon, LineString, Position } from 'geojson';

export type OffsetUnits = 'kilometers' | 'meters' | 'miles';

/**
 * Create a buffer (offset) around a polygon
 * Positive distance expands outward, negative distance shrinks inward
 * 
 * @param polygon - The polygon to buffer
 * @param distance - Buffer distance (negative for inward)
 * @param units - Distance units
 * @returns Buffered polygon or null if result is empty
 */
export function offsetPolygon(
  polygon: Feature<Polygon | MultiPolygon>,
  distance: number,
  units: OffsetUnits = 'kilometers'
): Feature<Polygon | MultiPolygon> | null {
  try {
    const buffered = turf.buffer(polygon, distance, { units });
    
    if (!buffered || !buffered.geometry) {
      return null;
    }
    
    // Preserve original properties
    buffered.properties = polygon.properties;
    buffered.id = polygon.id;
    
    return buffered as Feature<Polygon | MultiPolygon>;
  } catch (e) {
    console.error('Polygon offset failed:', e);
    return null;
  }
}

/**
 * Create a buffer around a line
 * 
 * @param line - The line to buffer
 * @param distance - Buffer distance
 * @param units - Distance units
 * @returns Buffered polygon
 */
export function bufferLine(
  line: Feature<LineString>,
  distance: number,
  units: OffsetUnits = 'kilometers'
): Feature<Polygon | MultiPolygon> | null {
  try {
    const buffered = turf.buffer(line, Math.abs(distance), { units });
    return buffered as Feature<Polygon | MultiPolygon> | null;
  } catch (e) {
    console.error('Line buffer failed:', e);
    return null;
  }
}

/**
 * Extract the outer boundary of a polygon as a LineString
 * 
 * @param polygon - The polygon to extract boundary from
 * @returns LineString of the outer boundary
 */
export function extractBoundaryLine(
  polygon: Feature<Polygon | MultiPolygon>
): Feature<LineString> | null {
  try {
    const result = turf.polygonToLine(polygon);
    
    // Handle both Feature and FeatureCollection returns
    if ('features' in result) {
      // FeatureCollection - return first feature
      const firstFeature = result.features[0];
      if (firstFeature && firstFeature.geometry.type === 'LineString') {
        return firstFeature as Feature<LineString>;
      }
      return null;
    }
    
    const line = result as Feature<LineString | import('geojson').MultiLineString>;
    
    if (line.geometry.type === 'MultiLineString') {
      // For MultiPolygon or polygon with holes, return just the outer ring
      return turf.lineString(line.geometry.coordinates[0]);
    }
    
    return line as Feature<LineString>;
  } catch (e) {
    console.error('Boundary extraction failed:', e);
    return null;
  }
}

/**
 * Create an inward offset of a polygon's boundary
 * Useful for creating front lines from zone boundaries
 * 
 * @param polygon - The source polygon
 * @param distance - Inward offset distance (positive value)
 * @param units - Distance units
 * @returns Offset boundary as LineString, or null if invalid
 */
export function inwardOffsetBoundary(
  polygon: Feature<Polygon | MultiPolygon>,
  distance: number,
  units: OffsetUnits = 'kilometers'
): Feature<LineString> | null {
  try {
    // Create negative buffer (inward offset)
    const offsetPoly = offsetPolygon(polygon, -Math.abs(distance), units);
    
    if (!offsetPoly) {
      // Polygon collapsed - return original boundary
      return extractBoundaryLine(polygon);
    }
    
    return extractBoundaryLine(offsetPoly);
  } catch (e) {
    console.error('Inward offset failed:', e);
    return extractBoundaryLine(polygon);
  }
}

/**
 * Create parallel lines at specified distances from a center line
 * 
 * @param line - The center line
 * @param distances - Array of distances (positive = right, negative = left)
 * @param units - Distance units
 * @returns Array of offset lines
 */
export function parallelLines(
  line: Feature<LineString>,
  distances: number[],
  units: OffsetUnits = 'kilometers'
): Feature<LineString>[] {
  const results: Feature<LineString>[] = [];
  
  for (const distance of distances) {
    try {
      const offset = turf.lineOffset(line, distance, { units });
      if (offset) {
        results.push(offset);
      }
    } catch (e) {
      console.warn(`Parallel line at distance ${distance} failed:`, e);
    }
  }
  
  return results;
}

/**
 * Calculate the centroid of a polygon
 * 
 * @param polygon - The polygon
 * @returns Centroid position
 */
export function getCentroid(polygon: Feature<Polygon | MultiPolygon>): Position {
  try {
    const centroid = turf.centroid(polygon);
    return centroid.geometry.coordinates;
  } catch (e) {
    console.error('Centroid calculation failed:', e);
    // Fallback: return first coordinate
    if (polygon.geometry.type === 'Polygon') {
      return polygon.geometry.coordinates[0][0];
    }
    return polygon.geometry.coordinates[0][0][0];
  }
}

/**
 * Calculate the bounding box of a geometry
 * 
 * @param feature - Any GeoJSON feature
 * @returns [minX, minY, maxX, maxY]
 */
export function getBoundingBox(
  feature: Feature<Polygon | MultiPolygon | LineString>
): [number, number, number, number] {
  return turf.bbox(feature) as [number, number, number, number];
}

/**
 * Create concentric rings around a center point
 * Used for blast radius visualization
 * 
 * @param center - Center position
 * @param radii - Array of radii (in km)
 * @returns Array of circular polygons
 */
export function createConcentricRings(
  center: Position,
  radii: number[]
): Feature<Polygon>[] {
  const sorted = [...radii].sort((a, b) => a - b);
  const rings: Feature<Polygon>[] = [];
  
  for (let i = 0; i < sorted.length; i++) {
    try {
      const circle = turf.circle(center, sorted[i], { 
        units: 'kilometers',
        steps: 64 // Smooth circles
      });
      
      if (i > 0 && rings[i - 1]) {
        // Create a ring (donut) by subtracting inner from outer
        const innerCircle = turf.circle(center, sorted[i - 1], {
          units: 'kilometers',
          steps: 64
        });
        
        const ring = turf.difference(
          turf.featureCollection([circle, innerCircle])
        );
        
        if (ring) {
          rings.push(ring as Feature<Polygon>);
        } else {
          rings.push(circle);
        }
      } else {
        rings.push(circle);
      }
    } catch (e) {
      console.error(`Failed to create ring at radius ${sorted[i]}:`, e);
    }
  }
  
  return rings;
}

/**
 * Create a simple circle polygon
 * 
 * @param center - Center position
 * @param radius - Radius in kilometers
 * @param steps - Number of segments (default 64)
 * @returns Circle polygon
 */
export function createCircle(
  center: Position,
  radius: number,
  steps: number = 64
): Feature<Polygon> {
  return turf.circle(center, radius, { units: 'kilometers', steps });
}

/**
 * Smooth a polygon by applying a buffer and inverse buffer
 * Removes small irregularities
 * 
 * @param polygon - The polygon to smooth
 * @param amount - Smoothing amount in km
 * @returns Smoothed polygon
 */
export function smoothPolygon(
  polygon: Feature<Polygon | MultiPolygon>,
  amount: number = 0.1
): Feature<Polygon | MultiPolygon> {
  try {
    // Expand then shrink to smooth
    const expanded = offsetPolygon(polygon, amount, 'kilometers');
    if (!expanded) return polygon;
    
    const smoothed = offsetPolygon(expanded, -amount, 'kilometers');
    if (!smoothed) return polygon;
    
    smoothed.properties = polygon.properties;
    smoothed.id = polygon.id;
    
    return smoothed;
  } catch (e) {
    console.error('Smoothing failed:', e);
    return polygon;
  }
}
