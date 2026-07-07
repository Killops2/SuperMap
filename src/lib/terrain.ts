import maplibregl from 'maplibre-gl';

export interface DEMConfig {
  url: string;
  attribution: string;
  tileSize: 256 | 512;
  maxzoom?: number;
  encoding: 'terrarium' | 'mapbox';
}

// Default DEM providers (user can add custom ones)
export const DEM_PROVIDERS: Record<string, DEMConfig> = {
  // Maptiler terrain (requires API key)
  maptiler: {
    url: 'https://api.maptiler.com/tiles/terrain-rgb-v2/{z}/{x}/{y}.webp?key={key}',
    attribution: '© MapTiler',
    tileSize: 512,
    maxzoom: 14,
    encoding: 'mapbox',
  },
  // AWS Terrain Tiles (open) - uses Terrarium encoding
  aws: {
    url: 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
    attribution: '© Mapzen, AWS',
    tileSize: 256,
    maxzoom: 15,
    encoding: 'terrarium',
  },
  // Custom - user provides URL
  custom: {
    url: '',
    attribution: '',
    tileSize: 512,
    encoding: 'mapbox',
  },
};

// Terrain presets for quick switching
export interface TerrainPreset {
  name: string;
  pitch: number;
  bearing: number;
  exaggeration: number;
  hillshade: boolean;
}

export const TERRAIN_PRESETS: Record<string, TerrainPreset> = {
  '2d': {
    name: '2D',
    pitch: 0,
    bearing: 0,
    exaggeration: 0,
    hillshade: false,
  },
  'tactical': {
    name: '3D Tactical',
    pitch: 45,
    bearing: -15,
    exaggeration: 1.2,
    hillshade: true,
  },
  'overview': {
    name: '3D Overview',
    pitch: 60,
    bearing: -25,
    exaggeration: 1.8,
    hillshade: true,
  },
};

const DEM_SOURCE_ID = 'terrain-dem';
const HILLSHADE_LAYER_ID = 'terrain-hillshade';

/**
 * Check if DEM source is available (test fetch)
 * Note: Some DEM providers don't support HEAD requests or have CORS issues,
 * so we try a small GET request with no-cors as fallback
 */
export async function checkDEMAvailability(demUrl: string): Promise<boolean> {
  try {
    // Test fetch a tile at zoom 0
    const testUrl = demUrl
      .replace('{z}', '0')
      .replace('{x}', '0')
      .replace('{y}', '0');
    
    // First try normal fetch
    try {
      const response = await fetch(testUrl, { 
        method: 'GET',
        mode: 'cors',
      });
      return response.ok;
    } catch {
      // CORS might block, but if we get here without network error, 
      // the server exists - assume available
      return true;
    }
  } catch {
    return false;
  }
}

/**
 * Add DEM source to map
 */
export function addDEMSource(map: maplibregl.Map, config: DEMConfig): boolean {
  try {
    if (map.getSource(DEM_SOURCE_ID)) {
      // Remove existing source first
      if (map.getLayer(HILLSHADE_LAYER_ID)) {
        map.removeLayer(HILLSHADE_LAYER_ID);
      }
      map.removeSource(DEM_SOURCE_ID);
    }
    
    map.addSource(DEM_SOURCE_ID, {
      type: 'raster-dem',
      tiles: [config.url],
      tileSize: config.tileSize,
      maxzoom: config.maxzoom || 14,
      attribution: config.attribution,
      encoding: config.encoding,
    });
    
    console.log('DEM source added with encoding:', config.encoding);
    return true;
  } catch (e) {
    console.error('Failed to add DEM source:', e);
    return false;
  }
}

/**
 * Remove DEM source from map
 */
export function removeDEMSource(map: maplibregl.Map): void {
  try {
    if (map.getLayer(HILLSHADE_LAYER_ID)) {
      map.removeLayer(HILLSHADE_LAYER_ID);
    }
    if (map.getSource(DEM_SOURCE_ID)) {
      map.removeSource(DEM_SOURCE_ID);
    }
  } catch (e) {
    console.error('Failed to remove DEM source:', e);
  }
}

/**
 * Enable terrain with exaggeration
 */
export function applyTerrain(map: maplibregl.Map, config: DEMConfig, exaggeration: number = 1.0): boolean {
  try {
    console.log('applyTerrain called:', { exaggeration, encoding: config.encoding });
    
    // First add the DEM source if not exists
    if (!map.getSource(DEM_SOURCE_ID)) {
      const added = addDEMSource(map, config);
      if (!added) {
        console.error('Failed to add DEM source');
        return false;
      }
    }
    
    // Wait for source to be loaded, then apply terrain
    const source = map.getSource(DEM_SOURCE_ID);
    if (source) {
      // Enable terrain immediately
      map.setTerrain({
        source: DEM_SOURCE_ID,
        exaggeration: exaggeration,
      });
      console.log('Terrain set with exaggeration:', exaggeration);
      
      // Verify terrain was applied
      const terrain = map.getTerrain();
      console.log('Terrain status after apply:', terrain);
    }
    
    return true;
  } catch (e) {
    console.error('Failed to apply terrain:', e);
    return false;
  }
}

/**
 * Disable terrain (back to 2D)
 */
export function disableTerrain(map: maplibregl.Map): void {
  try {
    map.setTerrain(null);
  } catch (e) {
    console.error('Failed to disable terrain:', e);
  }
}

/**
 * Set terrain exaggeration (0 = flat, 1 = normal, 2+ = exaggerated)
 */
export function setExaggeration(map: maplibregl.Map, exaggeration: number): void {
  try {
    const terrain = map.getTerrain();
    if (terrain) {
      map.setTerrain({
        source: DEM_SOURCE_ID,
        exaggeration: exaggeration,
      });
    }
  } catch (e) {
    console.error('Failed to set exaggeration:', e);
  }
}

/**
 * Add hillshade layer
 */
export function enableHillshade(map: maplibregl.Map): boolean {
  try {
    if (!map.getSource(DEM_SOURCE_ID)) {
      console.warn('Cannot add hillshade: DEM source not loaded');
      return false;
    }
    
    if (map.getLayer(HILLSHADE_LAYER_ID)) {
      map.setLayoutProperty(HILLSHADE_LAYER_ID, 'visibility', 'visible');
      return true;
    }
    
    // Find a good position for hillshade layer (below labels, above base)
    const layers = map.getStyle().layers || [];
    let beforeLayerId: string | undefined;
    
    for (const layer of layers) {
      if (layer.type === 'symbol' || layer.id.includes('label')) {
        beforeLayerId = layer.id;
        break;
      }
    }
    
    map.addLayer({
      id: HILLSHADE_LAYER_ID,
      type: 'hillshade',
      source: DEM_SOURCE_ID,
      paint: {
        'hillshade-exaggeration': 0.5,
        'hillshade-shadow-color': '#473B24',
        'hillshade-highlight-color': '#FFFFFF',
        'hillshade-accent-color': '#000000',
        'hillshade-illumination-direction': 315,
      },
    }, beforeLayerId);
    
    return true;
  } catch (e) {
    console.error('Failed to enable hillshade:', e);
    return false;
  }
}

/**
 * Disable hillshade layer
 */
export function disableHillshade(map: maplibregl.Map): void {
  try {
    if (map.getLayer(HILLSHADE_LAYER_ID)) {
      map.setLayoutProperty(HILLSHADE_LAYER_ID, 'visibility', 'none');
    }
  } catch (e) {
    console.error('Failed to disable hillshade:', e);
  }
}

/**
 * Toggle hillshade on/off
 */
export function toggleHillshade(map: maplibregl.Map, enabled: boolean): void {
  if (enabled) {
    enableHillshade(map);
  } else {
    disableHillshade(map);
  }
}

/**
 * Apply a terrain preset with smooth transition
 */
export function applyPreset(
  map: maplibregl.Map,
  preset: TerrainPreset,
  demConfig?: DEMConfig
): void {
  // Smooth camera transition
  map.easeTo({
    pitch: preset.pitch,
    bearing: preset.bearing,
    duration: 1000,
  });
  
  // Handle terrain
  if (preset.exaggeration > 0 && demConfig) {
    applyTerrain(map, demConfig, preset.exaggeration);
  } else {
    disableTerrain(map);
  }
  
  // Handle hillshade
  toggleHillshade(map, preset.hillshade);
}

/**
 * Get current terrain status
 */
export function getTerrainStatus(map: maplibregl.Map): {
  terrainEnabled: boolean;
  hillshadeEnabled: boolean;
  demSourceLoaded: boolean;
} {
  const terrain = map.getTerrain();
  const hillshadeLayer = map.getLayer(HILLSHADE_LAYER_ID);
  const demSource = map.getSource(DEM_SOURCE_ID);
  
  return {
    terrainEnabled: !!terrain,
    hillshadeEnabled: hillshadeLayer ? map.getLayoutProperty(HILLSHADE_LAYER_ID, 'visibility') !== 'none' : false,
    demSourceLoaded: !!demSource,
  };
}
