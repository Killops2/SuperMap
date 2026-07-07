/**
 * Sectorized Zone Processing
 * 
 * Handles splitting circle zones by country borders and angle sectors.
 * Pipeline: circle → angle sector (optional) → country borders → final pieces
 * 
 * Each piece is stored with enabled flag - NOT deleted when toggled off.
 */

import * as turf from '@turf/turf';
import { loadCountryPolygons, getCountryName, getCountryCode } from './countryBorders';
import { generateSectorPolygon, generateCirclePolygon } from './sectorGeometry';

// ============================================
// TYPES
// ============================================

export interface CountrySector {
  id: string;
  countryCode: string;
  countryName: string;
  enabled: boolean;
  geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon;
}

export interface SectorizeResult {
  sectors: CountrySector[];
  baseGeometry: GeoJSON.Polygon;
  angleClippedGeometry?: GeoJSON.Polygon;
}

export interface SectorizeParams {
  center: [number, number];
  radiusMeters: number;
  // Optional angle sector
  angleEnabled?: boolean;
  startAngle?: number;  // 0-360, 0 = North
  endAngle?: number;
  // Zone ID for sector IDs
  zoneId: string;
}

// ============================================
// CORE FUNCTION: SPLIT CIRCLE BY COUNTRIES
// ============================================

/**
 * Split a circle polygon by country borders
 * 
 * ALGORITHM:
 * 1. Load all country polygons (GeoJSON, WGS84)
 * 2. Create bounding box from circle for pre-filtering
 * 3. For EACH country that might intersect:
 *    - Check booleanIntersects first (fast)
 *    - If intersects, compute turf.intersect(circle, country)
 *    - If result != null, add to sectors
 * 
 * @param circlePolygon - The circle polygon to split (must be WGS84 [lng, lat])
 * @param zoneId - Zone ID for generating sector IDs
 * @returns Array of country sectors with geometry
 */
export async function splitCircleByCountries(
  circlePolygon: GeoJSON.Polygon,
  zoneId: string
): Promise<CountrySector[]> {
  const sectors: CountrySector[] = [];
  
  console.log('[splitCircleByCountries] ====== STARTING ======');
  console.log('[splitCircleByCountries] Zone ID:', zoneId);
  
  // Validate input - check CRS (coordinates should be in WGS84 range)
  const firstCoord = circlePolygon.coordinates[0]?.[0];
  if (firstCoord) {
    const [lng, lat] = firstCoord;
    console.log('[splitCircleByCountries] Circle first coord:', { lng, lat });
    
    // WGS84 coordinates: lng should be -180 to 180, lat should be -90 to 90
    if (Math.abs(lng) > 180 || Math.abs(lat) > 90) {
      console.error('[splitCircleByCountries] ❌ Invalid CRS! Coordinates are not WGS84:', { lng, lat });
      console.error('[splitCircleByCountries] Expected [lng, lat] in range [-180,180], [-90,90]');
      return [];
    }
  } else {
    console.error('[splitCircleByCountries] ❌ Circle polygon has no coordinates!');
    return [];
  }
  
  // Load all country polygons
  console.log('[splitCircleByCountries] Loading country polygons...');
  const allCountries = await loadCountryPolygons();
  
  if (allCountries.length === 0) {
    console.error('[splitCircleByCountries] ❌ No country polygons loaded! Check network/URLs');
    return [];
  }
  
  console.log(`[splitCircleByCountries] ✅ Loaded ${allCountries.length} countries`);
  
  // Create circle feature for intersection tests
  const circleFeature = turf.feature(circlePolygon);
  
  // Get circle bbox for pre-filtering
  const circleBbox = turf.bbox(circleFeature);
  
  // Iterate EACH country individually
  let checkedCount = 0;
  let bboxPassCount = 0;
  let intersectPassCount = 0;
  
  for (const country of allCountries) {
    try {
      checkedCount++;
      
      // Skip if country has no valid geometry
      if (!country.geometry || !country.geometry.coordinates) {
        continue;
      }
      
      const countryCode = getCountryCode(country);
      const countryName = getCountryName(country);
      
      // Pre-filter by bounding box (fast check)
      const countryBbox = turf.bbox(country);
      if (!bboxIntersects(circleBbox, countryBbox)) {
        continue;
      }
      
      bboxPassCount++;
      
      // Check actual intersection (still fast, but more accurate)
      let intersects = false;
      try {
        intersects = turf.booleanIntersects(circleFeature, country);
      } catch (e) {
        console.warn(`[splitCircleByCountries] booleanIntersects failed for ${countryCode}:`, e);
        continue;
      }
      
      if (!intersects) {
        continue;
      }
      
      intersectPassCount++;
      console.log(`[splitCircleByCountries] 🎯 Country ${countryName} (${countryCode}) intersects!`);
      
      // Compute the actual intersection geometry
      // Turf v7: intersect takes FeatureCollection with exactly 2 features
      let intersection: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon> | null = null;
      
      try {
        // Handle MultiPolygon: intersect each polygon separately
        if (country.geometry.type === 'MultiPolygon') {
          // For MultiPolygon, try intersecting with each polygon part
          const parts: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>[] = [];
          
          for (const polygonCoords of country.geometry.coordinates) {
            const singlePolygon = turf.polygon(polygonCoords);
            const partResult = turf.intersect(
              turf.featureCollection([circleFeature, singlePolygon])
            );
            if (partResult && partResult.geometry) {
              parts.push(partResult as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>);
            }
          }
          
          if (parts.length === 1) {
            intersection = parts[0];
          } else if (parts.length > 1) {
            // Combine multiple intersection parts
            try {
              const combined = turf.union(turf.featureCollection(parts));
              intersection = combined as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon> | null;
            } catch {
              intersection = parts[0]; // Fallback to first part
            }
          }
        } else {
          // Simple Polygon case
          intersection = turf.intersect(
            turf.featureCollection([circleFeature, country])
          ) as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon> | null;
        }
      } catch (intersectError) {
        // Some geometries might cause topology errors
        console.warn(`[splitCircleByCountries] Intersect failed for ${getCountryCode(country)}:`, intersectError);
        continue;
      }
      
      if (!intersection || !intersection.geometry) {
        console.warn(`[splitCircleByCountries] No intersection result for ${countryCode}`);
        continue;
      }
      
      // Cast geometry to expected type (we already know it's Polygon or MultiPolygon from intersect)
      const sectorGeometry = intersection.geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon;
      
      console.log(`[splitCircleByCountries] ✅ Created sector for: ${countryName} (${countryCode})`);
      
      sectors.push({
        id: `${zoneId}-sector-${countryCode.toLowerCase()}`,
        countryCode,
        countryName,
        enabled: true,
        geometry: sectorGeometry,
      });
      
    } catch (e) {
      // Log but continue processing other countries
      console.warn(`[splitCircleByCountries] Error processing country:`, e);
    }
  }
  
  console.log(`[splitCircleByCountries] ====== SUMMARY ======`);
  console.log(`[splitCircleByCountries] Countries checked: ${checkedCount}`);
  console.log(`[splitCircleByCountries] Passed bbox filter: ${bboxPassCount}`);
  console.log(`[splitCircleByCountries] Passed intersect check: ${intersectPassCount}`);
  console.log(`[splitCircleByCountries] Final sectors created: ${sectors.length}`);
  
  if (sectors.length === 0 && intersectPassCount > 0) {
    console.error(`[splitCircleByCountries] ❌ Countries intersected but no sectors created - turf.intersect might be failing!`);
  }
  
  return sectors;
}

/**
 * Check if two bounding boxes intersect
 * bbox format: [minX, minY, maxX, maxY] = [minLng, minLat, maxLng, maxLat]
 * Note: turf.bbox can return 4 or 6 elements, we only use first 4
 */
function bboxIntersects(
  bbox1: number[],
  bbox2: number[]
): boolean {
  // Extract first 4 elements (2D bbox)
  const [minX1, minY1, maxX1, maxY1] = bbox1;
  const [minX2, minY2, maxX2, maxY2] = bbox2;
  
  return !(
    maxX1 < minX2 || // bbox1 is left of bbox2
    minX1 > maxX2 || // bbox1 is right of bbox2
    maxY1 < minY2 || // bbox1 is below bbox2
    minY1 > maxY2    // bbox1 is above bbox2
  );
}

// ============================================
// MAIN PROCESSING FUNCTION
// ============================================

/**
 * Process a circle zone into country-based sectors
 * 
 * Pipeline:
 * 1. Generate base circle polygon
 * 2. If angle enabled → clip to angle sector
 * 3. Split by country borders using splitCircleByCountries
 * 4. Return array of sectors with metadata
 */
export async function sectorizeZone(params: SectorizeParams): Promise<SectorizeResult> {
  const { center, radiusMeters, angleEnabled, startAngle, endAngle, zoneId } = params;
  
  console.log(`[sectorizeZone] Starting for zone ${zoneId}, center: [${center}], radius: ${radiusMeters}m`);
  
  // Step 1: Generate base circle
  const baseGeometry = generateCirclePolygon(center, radiusMeters);
  
  // Step 2: Apply angle clipping if enabled
  let workingGeometry: GeoJSON.Polygon = baseGeometry;
  let angleClippedGeometry: GeoJSON.Polygon | undefined;
  
  if (angleEnabled && startAngle !== undefined && endAngle !== undefined) {
    const angleWedge = generateSectorPolygon(center, radiusMeters, startAngle, endAngle);
    angleClippedGeometry = angleWedge;
    workingGeometry = angleWedge;
    console.log(`[sectorizeZone] Applied angle sector: ${startAngle}° to ${endAngle}°`);
  }
  
  // Step 3: Split by country borders using the corrected function
  const sectors = await splitCircleByCountries(workingGeometry, zoneId);
  
  // If no sectors found, return the working geometry as single unknown sector
  if (sectors.length === 0) {
    console.warn(`[sectorizeZone] No country sectors found, returning full zone`);
    return {
      sectors: [{
        id: `${zoneId}-sector-unknown`,
        countryCode: 'XX',
        countryName: 'Unknown',
        enabled: true,
        geometry: workingGeometry,
      }],
      baseGeometry,
      angleClippedGeometry,
    };
  }
  
  console.log(`[sectorizeZone] Successfully created ${sectors.length} country sectors`);
  
  return {
    sectors,
    baseGeometry,
    angleClippedGeometry,
  };
}

// ============================================
// SECTOR MANAGEMENT
// ============================================

/**
 * Toggle a sector's enabled state
 * Returns new sectors array (immutable)
 */
export function toggleSector(
  sectors: CountrySector[],
  sectorId: string
): CountrySector[] {
  return sectors.map(s => 
    s.id === sectorId 
      ? { ...s, enabled: !s.enabled }
      : s
  );
}

/**
 * Enable/disable a sector by country code
 */
export function setSectorEnabled(
  sectors: CountrySector[],
  countryCode: string,
  enabled: boolean
): CountrySector[] {
  return sectors.map(s =>
    s.countryCode === countryCode
      ? { ...s, enabled }
      : s
  );
}

/**
 * Enable only specified countries, disable others
 */
export function setEnabledCountries(
  sectors: CountrySector[],
  enabledCodes: string[]
): CountrySector[] {
  return sectors.map(s => ({
    ...s,
    enabled: enabledCodes.includes(s.countryCode)
  }));
}

/**
 * Check if all sectors are disabled
 */
export function areAllSectorsDisabled(sectors: CountrySector[]): boolean {
  return sectors.every(s => !s.enabled);
}

/**
 * Get enabled sectors only
 */
export function getEnabledSectors(sectors: CountrySector[]): CountrySector[] {
  return sectors.filter(s => s.enabled);
}

/**
 * Get list of country codes from sectors
 */
export function getSectorCountryCodes(sectors: CountrySector[]): string[] {
  return [...new Set(sectors.map(s => s.countryCode))];
}

// ============================================
// GEOMETRY COMBINATION
// ============================================

/**
 * Combine enabled sectors into single geometry for rendering
 * Returns null if no enabled sectors
 */
export function combineEnabledSectors(
  sectors: CountrySector[]
): GeoJSON.Polygon | GeoJSON.MultiPolygon | null {
  const enabled = getEnabledSectors(sectors);
  
  if (enabled.length === 0) {
    return null;
  }
  
  if (enabled.length === 1) {
    return enabled[0].geometry;
  }
  
  // Union all enabled sectors
  try {
    const features = enabled.map(s => turf.feature(s.geometry));
    const union = turf.union(turf.featureCollection(features));
    return union?.geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon || null;
  } catch (e) {
    console.warn('[SectorizedZone] Failed to union sectors:', e);
    // Fallback: return as MultiPolygon
    const coords = enabled.flatMap(s => {
      if (s.geometry.type === 'Polygon') {
        return [s.geometry.coordinates];
      } else {
        return s.geometry.coordinates;
      }
    });
    return {
      type: 'MultiPolygon',
      coordinates: coords,
    };
  }
}

// ============================================
// RE-SECTORIZE (UPDATE EXISTING)
// ============================================

/**
 * Re-sectorize a zone when parameters change
 * Preserves enabled state from old sectors where country codes match
 */
export async function resectorizeZone(
  params: SectorizeParams,
  oldSectors: CountrySector[]
): Promise<SectorizeResult> {
  const result = await sectorizeZone(params);
  
  // Build map of old enabled states
  const oldEnabledMap = new Map<string, boolean>();
  for (const s of oldSectors) {
    oldEnabledMap.set(s.countryCode, s.enabled);
  }
  
  // Apply old enabled states to new sectors
  result.sectors = result.sectors.map(s => ({
    ...s,
    enabled: oldEnabledMap.has(s.countryCode) 
      ? oldEnabledMap.get(s.countryCode)! 
      : true // New countries default to enabled
  }));
  
  return result;
}

// ============================================
// FEATURE GENERATION FOR MAPLIBRE
// ============================================

/**
 * Generate MapLibre features from sectorized zone
 * Each sector becomes its own feature for individual hover/click
 */
export function generateSectorFeatures(
  zoneId: string,
  sectors: CountrySector[],
  baseProperties: Record<string, unknown>
): GeoJSON.Feature[] {
  return sectors
    .filter(s => s.enabled)
    .map((sector, index) => ({
      type: 'Feature' as const,
      id: sector.id,
      geometry: sector.geometry,
      properties: {
        ...baseProperties,
        sectorId: sector.id,
        sectorIndex: index,
        countryCode: sector.countryCode,
        countryName: sector.countryName,
        parentZoneId: zoneId,
        isSectorPiece: true,
      },
    }));
}

// ============================================
// ANGLE PRESETS
// ============================================

export const ANGLE_PRESETS = {
  north: { start: 315, end: 45, label: 'Північ (90°)' },
  northEast: { start: 0, end: 90, label: 'Пн-Сх (90°)' },
  east: { start: 45, end: 135, label: 'Схід (90°)' },
  southEast: { start: 90, end: 180, label: 'Пд-Сх (90°)' },
  south: { start: 135, end: 225, label: 'Південь (90°)' },
  southWest: { start: 180, end: 270, label: 'Пд-Зх (90°)' },
  west: { start: 225, end: 315, label: 'Захід (90°)' },
  northWest: { start: 270, end: 360, label: 'Пн-Зх (90°)' },
  // Half circles
  northHalf: { start: 270, end: 90, label: 'Північ (180°)' },
  eastHalf: { start: 0, end: 180, label: 'Схід (180°)' },
  southHalf: { start: 90, end: 270, label: 'Південь (180°)' },
  westHalf: { start: 180, end: 360, label: 'Захід (180°)' },
  // Three quarters
  notSouth: { start: 180, end: 90, label: 'Без Півд. (270°)' },
  notNorth: { start: 0, end: 270, label: 'Без Півн. (270°)' },
};
