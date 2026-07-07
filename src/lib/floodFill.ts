import * as turf from '@turf/turf';

// Cache for all countries
let allCountries: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>[] = [];
let countriesLoading = false;
let countriesLoaded = false;

// Load all countries data
async function loadCountries(): Promise<void> {
  if (countriesLoaded || countriesLoading) return;
  countriesLoading = true;
  
  try {
    const response = await fetch('/data/countries.geojson');
    if (!response.ok) {
      throw new Error(`Failed to fetch countries data: ${response.status}`);
    }
    
    const data: GeoJSON.FeatureCollection = await response.json();
    
    // Store all country polygons
    allCountries = data.features.filter(
      f => f.geometry.type === 'Polygon' || f.geometry.type === 'MultiPolygon'
    ) as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>[];
    
    console.log(`Loaded ${allCountries.length} countries for flood fill`);
    countriesLoaded = true;
  } catch (e) {
    console.error('Failed to load countries data:', e);
  }
  countriesLoading = false;
}

// Find which country contains a point
function findCountryAtPoint(point: [number, number]): GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon> | null {
  const pt = turf.point(point);
  
  for (const country of allCountries) {
    try {
      if (turf.booleanPointInPolygon(pt, country)) {
        const name = country.properties?.ADMIN || country.properties?.name || country.properties?.NAME || 'Unknown';
        console.log(`Click is in country: ${name}`);
        return country;
      }
    } catch {
      // Skip invalid geometries
    }
  }
  
  return null;
}

// Start loading immediately
loadCountries();

/**
 * Get the fill polygon for a click point, bounded by frontlines
 * @param clickPoint - The point where user clicked [lng, lat]
 * @param frontlines - Array of frontline LineString features
 * @returns The polygon to fill, or null if cannot determine
 */
export async function getFloodFillPolygon(
  clickPoint: [number, number],
  frontlines: GeoJSON.Feature<GeoJSON.LineString | GeoJSON.MultiLineString>[]
): Promise<GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon> | null> {
  await loadCountries();
  
  // Find which country the click is in
  const countryBorder = findCountryAtPoint(clickPoint);
  
  if (!countryBorder) {
    console.warn('Click point is not within any country');
    return null;
  }
  
  try {
    // If no frontlines, return the entire country
    if (frontlines.length === 0) {
      return countryBorder;
    }
    
    // Filter frontlines to only those that intersect with this country
    const intersectingFrontlines = frontlines.filter(line => {
      try {
        return turf.booleanIntersects(line, countryBorder);
      } catch {
        return false;
      }
    });
    
    // If no frontlines intersect this country, return the entire country
    if (intersectingFrontlines.length === 0) {
      console.log('No frontlines intersect this country');
      return countryBorder;
    }
    
    console.log(`Using ${intersectingFrontlines.length} frontlines to split country`);
    
    // Sequential splitting: split by each frontline one by one, always keeping the half with the click
    const clickPt = turf.point(clickPoint);
    let currentRegion: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon> = countryBorder;
    
    for (let i = 0; i < intersectingFrontlines.length; i++) {
      const frontline = intersectingFrontlines[i];
      const lineCoords = frontline.geometry.type === 'LineString' 
        ? frontline.geometry.coordinates 
        : frontline.geometry.coordinates[0];
      
      if (lineCoords.length < 2) continue;
      
      // Get bounding box for extension
      const bbox = turf.bbox(currentRegion);
      const bboxWidth = bbox[2] - bbox[0];
      const bboxHeight = bbox[3] - bbox[1];
      const extendDist = Math.max(bboxWidth, bboxHeight) * 2;
      
      // Get start and end of frontline
      const start = lineCoords[0] as [number, number];
      const end = lineCoords[lineCoords.length - 1] as [number, number];
      
      // Calculate direction vector
      const dx = end[0] - start[0];
      const dy = end[1] - start[1];
      const len = Math.sqrt(dx * dx + dy * dy);
      if (len === 0) continue;
      const ux = dx / len;
      const uy = dy / len;
      
      // Extend line beyond bbox
      const extStart: [number, number] = [start[0] - ux * extendDist, start[1] - uy * extendDist];
      const extEnd: [number, number] = [end[0] + ux * extendDist, end[1] + uy * extendDist];
      
      // Perpendicular vector
      const perpX = -uy * extendDist;
      const perpY = ux * extendDist;
      
      // Build extended line path
      const extendedPath: [number, number][] = [extStart, ...lineCoords as [number, number][], extEnd];
      
      // Create right side polygon
      const rightCoords: [number, number][] = [
        ...extendedPath,
        [extEnd[0] + perpX, extEnd[1] + perpY],
        [extStart[0] + perpX, extStart[1] + perpY],
        extStart
      ];
      
      // Create left side polygon
      const leftCoords: [number, number][] = [
        ...extendedPath,
        [extEnd[0] - perpX, extEnd[1] - perpY],
        [extStart[0] - perpX, extStart[1] - perpY],
        extStart
      ];
      
      const rightPoly = turf.polygon([rightCoords]);
      const leftPoly = turf.polygon([leftCoords]);
      
      // Intersect with current region
      let rightHalf: GeoJSON.Feature | null = null;
      let leftHalf: GeoJSON.Feature | null = null;
      
      try {
        rightHalf = turf.intersect(turf.featureCollection([currentRegion, rightPoly]));
      } catch { /* ignore */ }
      
      try {
        leftHalf = turf.intersect(turf.featureCollection([currentRegion, leftPoly]));
      } catch { /* ignore */ }
      
      // Keep the half that contains the click point
      if (rightHalf && turf.booleanPointInPolygon(clickPt, rightHalf as any)) {
        console.log(`Frontline ${i + 1}: Click is in right half`);
        currentRegion = rightHalf as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>;
      } else if (leftHalf && turf.booleanPointInPolygon(clickPt, leftHalf as any)) {
        console.log(`Frontline ${i + 1}: Click is in left half`);
        currentRegion = leftHalf as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>;
      } else {
        // Fallback: use distance to centers
        if (rightHalf && leftHalf) {
          const rightCenter = turf.centroid(rightHalf);
          const leftCenter = turf.centroid(leftHalf);
          const rightDist = turf.distance(clickPt, rightCenter);
          const leftDist = turf.distance(clickPt, leftCenter);
          console.log(`Frontline ${i + 1}: Using distance fallback`);
          currentRegion = (rightDist < leftDist ? rightHalf : leftHalf) as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>;
        } else if (rightHalf) {
          currentRegion = rightHalf as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>;
        } else if (leftHalf) {
          currentRegion = leftHalf as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>;
        }
        // If neither half exists, keep current region
      }
    }
    
    console.log('Final region after all frontlines');
    return currentRegion;
  } catch (e) {
    console.error('Flood fill calculation failed:', e);
    return countryBorder;
  }
}
