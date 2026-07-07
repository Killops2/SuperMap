/**
 * Advanced Sector Geometry Library
 * 
 * Provides geometry operations for:
 * - Circle to sector conversion (angle-based wedges)
 * - Country border splitting
 * - Fragment filtering (include/exclude)
 * - Non-destructive eraser subtractions
 * 
 * All geometry is DERIVED, not stored.
 */

import * as turf from '@turf/turf';

// ============================================
// TYPE DEFINITIONS
// ============================================

export interface SectorParams {
  enabled: boolean;
  startAngleDeg: number;  // 0-360, relative to TRUE NORTH
  endAngleDeg: number;    // 0-360, relative to TRUE NORTH
}

export interface CountryFilter {
  mode: 'include' | 'exclude';
  countryCodes: string[];
}

export interface EraserSubtraction {
  id: string;
  geometry: GeoJSON.Polygon;
  timestamp: string;
}

export interface AdvancedZoneParams {
  // Base circle parameters (existing)
  center: [number, number];
  radiusMeters: number;
  name?: string;
  
  // Sector parameters (new)
  sector?: SectorParams;
  
  // Country filtering (new)
  countryFilter?: CountryFilter;
  
  // Eraser subtractions (new)
  subtractions?: EraserSubtraction[];
}

export interface CountryFragment {
  geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon;
  properties: {
    zoneId: string;
    countryCode: string;
    countryName: string;
    isActive: boolean;
  };
}

// ============================================
// SECTOR GEOMETRY GENERATION
// ============================================

/**
 * Generate a sector (wedge) polygon from center, radius, and angles
 * Angles are measured from TRUE NORTH (0°), clockwise
 * 
 * @param center - [lng, lat] center point
 * @param radiusMeters - radius in meters
 * @param startAngleDeg - start angle in degrees (0-360)
 * @param endAngleDeg - end angle in degrees (0-360)
 * @param numPoints - number of points on the arc (default 32)
 */
export function generateSectorPolygon(
  center: [number, number],
  radiusMeters: number,
  startAngleDeg: number,
  endAngleDeg: number,
  numPoints: number = 32
): GeoJSON.Polygon {
  const coords: [number, number][] = [];
  
  // Start from center
  coords.push(center);
  
  // Normalize angles (handle wrap-around, e.g., 350° to 30°)
  let start = ((startAngleDeg % 360) + 360) % 360;
  let end = ((endAngleDeg % 360) + 360) % 360;
  
  // Handle wrap-around case
  if (end <= start) {
    end += 360;
  }
  
  const angleDiff = end - start;
  const angleStep = angleDiff / numPoints;
  
  // Generate arc points
  for (let i = 0; i <= numPoints; i++) {
    const angleDeg = start + (i * angleStep);
    // Convert to bearing (geographic): 0° = North, 90° = East
    const bearing = angleDeg;
    
    const point = turf.destination(
      turf.point(center),
      radiusMeters / 1000, // turf uses km
      bearing,
      { units: 'kilometers' }
    );
    
    coords.push(point.geometry.coordinates as [number, number]);
  }
  
  // Close back to center
  coords.push(center);
  
  return {
    type: 'Polygon',
    coordinates: [coords]
  };
}

/**
 * Generate a full circle polygon
 */
export function generateCirclePolygon(
  center: [number, number],
  radiusMeters: number,
  numPoints: number = 64
): GeoJSON.Polygon {
  const circle = turf.circle(
    turf.point(center),
    radiusMeters / 1000,
    { steps: numPoints, units: 'kilometers' }
  );
  
  return circle.geometry as GeoJSON.Polygon;
}

/**
 * Generate the base geometry for a zone (circle or sector)
 */
export function generateBaseGeometry(
  params: AdvancedZoneParams
): GeoJSON.Polygon {
  if (params.sector?.enabled) {
    return generateSectorPolygon(
      params.center,
      params.radiusMeters,
      params.sector.startAngleDeg,
      params.sector.endAngleDeg
    );
  }
  
  return generateCirclePolygon(params.center, params.radiusMeters);
}

// ============================================
// COUNTRY BORDER SPLITTING
// ============================================

/**
 * Split a zone geometry by country borders
 * Returns an array of fragments, one per intersecting country
 * 
 * @param baseGeometry - The circle or sector polygon
 * @param zoneId - ID of the parent zone
 * @param countryPolygons - Array of country GeoJSON features
 */
export function splitByCountryBorders(
  baseGeometry: GeoJSON.Polygon,
  zoneId: string,
  countryPolygons: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>[]
): CountryFragment[] {
  const fragments: CountryFragment[] = [];
  
  const baseFeature = turf.feature(baseGeometry);
  
  for (const country of countryPolygons) {
    try {
      // Check if country intersects with base geometry
      if (!turf.booleanIntersects(baseFeature, country)) {
        continue;
      }
      
      // Compute intersection
      const intersection = turf.intersect(
        turf.featureCollection([baseFeature, country])
      );
      
      if (!intersection) continue;
      
      const countryCode = country.properties?.iso_a2 || 
                          country.properties?.ISO_A2 || 
                          country.properties?.code || 
                          'UNKNOWN';
      const countryName = country.properties?.name || 
                          country.properties?.NAME || 
                          country.properties?.ADMIN ||
                          'Unknown';
      
      fragments.push({
        geometry: intersection.geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon,
        properties: {
          zoneId,
          countryCode,
          countryName,
          isActive: true
        }
      });
    } catch (e) {
      console.warn(`Failed to intersect with country: ${country.properties?.name}`, e);
    }
  }
  
  return fragments;
}

/**
 * Apply country filter to fragments
 */
export function applyCountryFilter(
  fragments: CountryFragment[],
  filter?: CountryFilter
): CountryFragment[] {
  if (!filter || filter.countryCodes.length === 0) {
    return fragments;
  }
  
  return fragments.map(fragment => {
    const code = fragment.properties.countryCode;
    const isInList = filter.countryCodes.includes(code);
    
    let isActive: boolean;
    if (filter.mode === 'include') {
      // Only keep countries in the list
      isActive = isInList;
    } else {
      // Exclude countries in the list
      isActive = !isInList;
    }
    
    return {
      ...fragment,
      properties: {
        ...fragment.properties,
        isActive
      }
    };
  });
}

// ============================================
// ERASER SUBTRACTION
// ============================================

/**
 * Apply eraser subtractions to geometry
 * Uses boolean difference operation
 */
export function applySubtractions(
  geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon,
  subtractions: EraserSubtraction[]
): GeoJSON.Polygon | GeoJSON.MultiPolygon | null {
  if (!subtractions || subtractions.length === 0) {
    return geometry;
  }
  
  let result: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon> = turf.feature(geometry);
  
  for (const sub of subtractions) {
    try {
      const diff = turf.difference(
        turf.featureCollection([result, turf.feature(sub.geometry)])
      );
      
      if (!diff) {
        // Geometry was completely erased
        return null;
      }
      
      result = diff;
    } catch (e) {
      console.warn('Failed to apply subtraction:', e);
    }
  }
  
  return result.geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon;
}

/**
 * Create an eraser brush geometry (circle at cursor position)
 */
export function createEraserBrush(
  center: [number, number],
  radiusMeters: number
): GeoJSON.Polygon {
  return generateCirclePolygon(center, radiusMeters, 32);
}

// ============================================
// FULL GEOMETRY PIPELINE
// ============================================

/**
 * Complete geometry derivation pipeline:
 * 
 * 1. Generate base circle/sector
 * 2. Split by country borders (if countries provided)
 * 3. Apply country filter
 * 4. Apply eraser subtractions
 * 5. Return final geometry for rendering
 */
export function deriveZoneGeometry(
  params: AdvancedZoneParams,
  zoneId: string,
  countryPolygons?: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>[]
): {
  baseGeometry: GeoJSON.Polygon;
  fragments: CountryFragment[];
  finalGeometry: GeoJSON.Polygon | GeoJSON.MultiPolygon | null;
} {
  // Step 1: Generate base geometry
  const baseGeometry = generateBaseGeometry(params);
  
  // Step 2 & 3: Split by countries and apply filter (if countries provided)
  let fragments: CountryFragment[] = [];
  if (countryPolygons && countryPolygons.length > 0) {
    fragments = splitByCountryBorders(baseGeometry, zoneId, countryPolygons);
    fragments = applyCountryFilter(fragments, params.countryFilter);
  }
  
  // Step 4: Combine active fragments or use base geometry
  let combinedGeometry: GeoJSON.Polygon | GeoJSON.MultiPolygon;
  
  if (fragments.length > 0) {
    const activeFragments = fragments.filter(f => f.properties.isActive);
    
    if (activeFragments.length === 0) {
      return { baseGeometry, fragments, finalGeometry: null };
    }
    
    if (activeFragments.length === 1) {
      combinedGeometry = activeFragments[0].geometry;
    } else {
      // Union all active fragments
      try {
        const features = activeFragments.map(f => turf.feature(f.geometry));
        const union = turf.union(turf.featureCollection(features));
        combinedGeometry = union?.geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon || baseGeometry;
      } catch {
        combinedGeometry = baseGeometry;
      }
    }
  } else {
    combinedGeometry = baseGeometry;
  }
  
  // Step 5: Apply eraser subtractions
  const finalGeometry = applySubtractions(combinedGeometry, params.subtractions || []);
  
  return { baseGeometry, fragments, finalGeometry };
}

// ============================================
// ANGLE UTILITIES
// ============================================

/**
 * Calculate angle from center to a point (in degrees, 0 = North)
 */
export function calculateBearing(
  center: [number, number],
  point: [number, number]
): number {
  const bearing = turf.bearing(turf.point(center), turf.point(point));
  // Convert from -180/180 to 0-360
  return ((bearing % 360) + 360) % 360;
}

/**
 * Snap angle to nearest cardinal/ordinal direction (45° increments)
 */
export function snapToCardinal(angleDeg: number): number {
  const snap = 45;
  return Math.round(angleDeg / snap) * snap;
}

/**
 * Check if a point is within a sector
 */
export function isPointInSector(
  point: [number, number],
  center: [number, number],
  radiusMeters: number,
  startAngleDeg: number,
  endAngleDeg: number
): boolean {
  // Check distance
  const distance = turf.distance(turf.point(center), turf.point(point), { units: 'meters' });
  if (distance > radiusMeters) {
    return false;
  }
  
  // Check angle
  const bearing = calculateBearing(center, point);
  
  let start = ((startAngleDeg % 360) + 360) % 360;
  let end = ((endAngleDeg % 360) + 360) % 360;
  
  if (end > start) {
    return bearing >= start && bearing <= end;
  } else {
    // Wrap-around case
    return bearing >= start || bearing <= end;
  }
}

// ============================================
// HANDLE POSITIONS FOR UX
// ============================================

/**
 * Calculate handle positions for sector editing
 */
export function getSectorHandles(
  center: [number, number],
  radiusMeters: number,
  startAngleDeg: number,
  endAngleDeg: number
): {
  startHandle: [number, number];
  endHandle: [number, number];
  radiusHandle: [number, number];
} {
  const radiusKm = radiusMeters / 1000;
  
  const startHandle = turf.destination(
    turf.point(center),
    radiusKm,
    startAngleDeg,
    { units: 'kilometers' }
  ).geometry.coordinates as [number, number];
  
  const endHandle = turf.destination(
    turf.point(center),
    radiusKm,
    endAngleDeg,
    { units: 'kilometers' }
  ).geometry.coordinates as [number, number];
  
  // Radius handle at midpoint angle
  const midAngle = (startAngleDeg + endAngleDeg) / 2;
  const radiusHandle = turf.destination(
    turf.point(center),
    radiusKm,
    midAngle,
    { units: 'kilometers' }
  ).geometry.coordinates as [number, number];
  
  return { startHandle, endHandle, radiusHandle };
}
