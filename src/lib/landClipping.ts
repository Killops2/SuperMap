import * as turf from '@turf/turf';

// Cache for land data
let landFeature: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon> | null = null;

// Store all land features for iteration
let landFeatures: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>[] = [];

// Load land data on module init
async function loadLandData(): Promise<void> {
  if (landFeatures.length > 0) return;
  
  try {
    const response = await fetch('/data/land.geojson');
    if (!response.ok) {
      throw new Error(`Failed to fetch land data: ${response.status}`);
    }
    
    const data: GeoJSON.FeatureCollection = await response.json();
    
    if (data.features && data.features.length > 0) {
      // Store all land features without combining (combining is too slow)
      landFeatures = data.features.filter(
        f => f.geometry.type === 'Polygon' || f.geometry.type === 'MultiPolygon'
      ) as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>[];
      
      // Also set the first feature for backward compatibility
      landFeature = landFeatures[0] || null;
    }
  } catch (e) {
    console.error('Failed to load land data:', e);
  }
}

// Start loading immediately
loadLandData();

function getLandFeature(): GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon> | null {
  return landFeature;
}

/**
 * Clips a polygon to only include land areas
 * Iterates through all land features and collects intersections
 * Returns the clipped polygon, or null if no land intersection
 */
export function clipToLand(
  polygon: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>
): GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon> | null {
  try {
    if (landFeatures.length === 0) return polygon; // No land data - return original
    
    // Collect all intersections with land features
    const intersections: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>[] = [];
    
    for (const land of landFeatures) {
      try {
        // Quick check if bounding boxes overlap
        if (!turf.booleanIntersects(polygon, land)) continue;
        
        const intersection = turf.intersect(
          turf.featureCollection([polygon, land])
        );
        
        if (intersection && (intersection.geometry.type === 'Polygon' || intersection.geometry.type === 'MultiPolygon')) {
          intersections.push(intersection as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>);
        }
      } catch {
        // Skip features that cause errors
      }
    }
    
    // If no intersections, polygon is entirely over ocean
    if (intersections.length === 0) {
      return null;
    }
    
    // If only one intersection, return it directly
    if (intersections.length === 1) {
      intersections[0].properties = polygon.properties;
      intersections[0].id = polygon.id;
      return intersections[0];
    }
    
    // Combine multiple intersections
    let result = intersections[0];
    for (let i = 1; i < intersections.length; i++) {
      try {
        const union = turf.union(turf.featureCollection([result, intersections[i]]));
        if (union) {
          result = union as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>;
        }
      } catch {
        // Skip union errors
      }
    }
    
    result.properties = polygon.properties;
    result.id = polygon.id;
    return result;
  } catch (e) {
    console.error('Failed to clip polygon to land:', e);
    return polygon; // On error, return original to avoid data loss
  }
}

/**
 * Check if land clipping is enabled
 */
export const LAND_CLIPPING_ENABLED = true;
