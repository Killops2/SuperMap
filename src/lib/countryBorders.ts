/**
 * Country Borders Service
 * 
 * Loads and manages country border polygons for zone splitting.
 * Uses Natural Earth data (simplified for performance).
 */

import * as turf from '@turf/turf';

// Cache for country polygons
let countryPolygonsCache: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>[] | null = null;
let loadingPromise: Promise<GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>[]> | null = null;

// Multiple fallback URLs for country data
const COUNTRY_DATA_URLS = [
  // Natural Earth 110m (smaller, faster)
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson',
  // Alternative CDN
  'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json',
  // Datasets repo
  'https://raw.githubusercontent.com/datasets/geo-countries/master/data/countries.geojson',
];

/**
 * Load country polygons from remote source
 * Tries multiple URLs with fallbacks
 * Results are cached for subsequent calls
 */
export async function loadCountryPolygons(): Promise<GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>[]> {
  // Return cached data if available
  if (countryPolygonsCache) {
    console.log('[CountryBorders] Returning cached data');
    return countryPolygonsCache;
  }
  
  // Return existing promise if loading is in progress
  if (loadingPromise) {
    return loadingPromise;
  }
  
  // Start loading
  loadingPromise = (async () => {
    console.log('[CountryBorders] Starting to load country polygons...');
    
    // Try each URL until one works
    for (const url of COUNTRY_DATA_URLS) {
      try {
        console.log(`[CountryBorders] Trying: ${url}`);
        
        const response = await fetch(url, {
          headers: { 'Accept': 'application/json' },
        });
        
        if (!response.ok) {
          console.warn(`[CountryBorders] Failed ${url}: ${response.status}`);
          continue;
        }
        
        const data = await response.json();
        
        // Handle different GeoJSON formats
        let features: GeoJSON.Feature[] = [];
        
        if (data.type === 'FeatureCollection' && data.features) {
          features = data.features;
        } else if (data.type === 'Topology' && data.objects) {
          // TopoJSON format - need to convert
          console.log('[CountryBorders] TopoJSON detected, skipping...');
          continue;
        } else if (Array.isArray(data)) {
          features = data;
        }
        
        // Filter to only polygon/multipolygon features
        const polygons = features.filter(
          (f): f is GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon> =>
            f.geometry && 
            (f.geometry.type === 'Polygon' || f.geometry.type === 'MultiPolygon')
        );
        
        if (polygons.length > 0) {
          console.log(`[CountryBorders] ✅ Loaded ${polygons.length} country polygons from ${url}`);
          
          // Log some sample country names for debugging
          const sampleCountries = polygons.slice(0, 5).map(p => getCountryName(p));
          console.log(`[CountryBorders] Sample countries: ${sampleCountries.join(', ')}`);
          
          countryPolygonsCache = polygons;
          return polygons;
        }
        
      } catch (error) {
        console.warn(`[CountryBorders] Error loading from ${url}:`, error);
      }
    }
    
    console.error('[CountryBorders] ❌ All country data URLs failed!');
    loadingPromise = null;
    return [];
  })();
  
  return loadingPromise;
}

/**
 * Get countries that intersect with a bounding box
 * Used to filter countries for performance when splitting zones
 */
export async function getCountriesInBbox(
  bbox: [number, number, number, number] // [minLng, minLat, maxLng, maxLat]
): Promise<GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>[]> {
  const countries = await loadCountryPolygons();
  
  const bboxPolygon = turf.bboxPolygon(bbox);
  
  return countries.filter(country => {
    try {
      return turf.booleanIntersects(country, bboxPolygon);
    } catch {
      return false;
    }
  });
}

/**
 * Get countries that intersect with a circle
 */
export async function getCountriesInCircle(
  center: [number, number],
  radiusMeters: number
): Promise<GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>[]> {
  const countries = await loadCountryPolygons();
  
  // Create circle polygon for intersection test
  const circle = turf.circle(
    turf.point(center),
    radiusMeters / 1000,
    { units: 'kilometers', steps: 32 }
  );
  
  return countries.filter(country => {
    try {
      return turf.booleanIntersects(country, circle);
    } catch {
      return false;
    }
  });
}

/**
 * Get a specific country by ISO code
 */
export async function getCountryByCode(
  isoCode: string
): Promise<GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon> | null> {
  const countries = await loadCountryPolygons();
  
  const upperCode = isoCode.toUpperCase();
  
  return countries.find(c => {
    const props = c.properties || {};
    return (
      props.ISO_A2 === upperCode ||
      props.iso_a2 === upperCode ||
      props.ISO_A3 === upperCode ||
      props.iso_a3 === upperCode ||
      props.ADM0_A3 === upperCode
    );
  }) || null;
}

/**
 * Get country at a specific point
 */
export async function getCountryAtPoint(
  point: [number, number]
): Promise<GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon> | null> {
  const countries = await loadCountryPolygons();
  
  const pt = turf.point(point);
  
  for (const country of countries) {
    try {
      if (turf.booleanPointInPolygon(pt, country)) {
        return country;
      }
    } catch {
      continue;
    }
  }
  
  return null;
}

/**
 * Extract country name from feature properties
 */
export function getCountryName(
  feature: GeoJSON.Feature
): string {
  const props = feature.properties || {};
  return (
    props.NAME ||
    props.name ||
    props.ADMIN ||
    props.admin ||
    props.NAME_EN ||
    props.name_en ||
    'Unknown'
  );
}

/**
 * Extract country ISO code from feature properties
 */
export function getCountryCode(
  feature: GeoJSON.Feature
): string {
  const props = feature.properties || {};
  return (
    props.ISO_A2 ||
    props.iso_a2 ||
    props.ISO_A3?.substring(0, 2) ||
    props.iso_a3?.substring(0, 2) ||
    props.ADM0_A3?.substring(0, 2) ||
    'XX'
  );
}

/**
 * Clear the country polygons cache
 * Useful for memory management or forcing reload
 */
export function clearCountryCache(): void {
  countryPolygonsCache = null;
  loadingPromise = null;
}

/**
 * Check if countries are loaded
 */
export function areCountriesLoaded(): boolean {
  return countryPolygonsCache !== null;
}

// Specific country codes for Ukraine and neighbors (common use case)
export const UKRAINE_AND_NEIGHBORS = [
  'UA', // Ukraine
  'RU', // Russia
  'BY', // Belarus
  'PL', // Poland
  'SK', // Slovakia
  'HU', // Hungary
  'RO', // Romania
  'MD', // Moldova
];
