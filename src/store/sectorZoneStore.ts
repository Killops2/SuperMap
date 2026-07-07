/**
 * Sector Zone Store
 * 
 * Zustand store for managing advanced sector zone editing state.
 * Handles sector angle editing, country fragment selection, and eraser tool.
 */

import { create } from 'zustand';
import type { DrawingFeature } from '../types';
import { 
  deriveZoneGeometry,
  generateSectorPolygon,
  generateCirclePolygon,
  createEraserBrush,
  calculateBearing,
  getSectorHandles,
  type CountryFragment,
  type EraserSubtraction
} from '../lib/sectorGeometry';
import { getCountriesInCircle } from '../lib/countryBorders';

// ============================================
// TYPES
// ============================================

interface SectorEditingState {
  zoneId: string;
  center: [number, number];
  radiusMeters: number;
  startAngle: number;
  endAngle: number;
  isDraggingStart: boolean;
  isDraggingEnd: boolean;
  isDraggingRadius: boolean;
}

interface CountrySelectionState {
  zoneId: string;
  fragments: CountryFragment[];
  hoveredFragmentIndex: number | null;
}

interface EraserState {
  isActive: boolean;
  brushRadius: number;  // in meters
  currentStroke: [number, number][];  // Points in current stroke
  previewGeometry: GeoJSON.Polygon | null;
}

interface SectorZoneState {
  // Sector editing
  sectorEditing: SectorEditingState | null;
  startSectorEditing: (zone: DrawingFeature) => void;
  updateSectorAngles: (startAngle: number, endAngle: number) => void;
  setSectorDragging: (handle: 'start' | 'end' | 'radius', isDragging: boolean) => void;
  finishSectorEditing: () => { startAngle: number; endAngle: number } | null;
  cancelSectorEditing: () => void;
  
  // Country fragment selection
  countrySelection: CountrySelectionState | null;
  startCountrySelection: (zone: DrawingFeature) => Promise<void>;
  toggleFragmentActive: (index: number) => void;
  setHoveredFragment: (index: number | null) => void;
  getActiveCountryCodes: () => string[];
  finishCountrySelection: () => { mode: 'include' | 'exclude'; codes: string[] } | null;
  cancelCountrySelection: () => void;
  
  // Eraser tool
  eraser: EraserState;
  setEraserActive: (active: boolean) => void;
  setEraserBrushRadius: (radius: number) => void;
  addEraserPoint: (point: [number, number]) => void;
  finishEraserStroke: () => EraserSubtraction | null;
  cancelEraserStroke: () => void;
  
  // Preview geometry (for rendering)
  previewGeometry: GeoJSON.Polygon | null;
  updatePreviewGeometry: () => void;
  
  // Derived geometry cache
  derivedGeometryCache: Map<string, {
    baseGeometry: GeoJSON.Polygon;
    fragments: CountryFragment[];
    finalGeometry: GeoJSON.Polygon | GeoJSON.MultiPolygon | null;
  }>;
  invalidateCache: (zoneId: string) => void;
  getDerivedGeometry: (zone: DrawingFeature) => Promise<{
    baseGeometry: GeoJSON.Polygon;
    fragments: CountryFragment[];
    finalGeometry: GeoJSON.Polygon | GeoJSON.MultiPolygon | null;
  }>;
}

// ============================================
// STORE
// ============================================

export const useSectorZoneStore = create<SectorZoneState>((set, get) => ({
  // ----------------------------------------
  // SECTOR EDITING
  // ----------------------------------------
  
  sectorEditing: null,
  
  startSectorEditing: (zone: DrawingFeature) => {
    const props = zone.properties;
    if (!props.centerLng || !props.centerLat || !props.radiusMeters) {
      console.warn('Cannot edit sector: missing center or radius');
      return;
    }
    
    set({
      sectorEditing: {
        zoneId: zone.id,
        center: [props.centerLng, props.centerLat],
        radiusMeters: props.radiusMeters,
        startAngle: props.sectorStartAngle ?? 0,
        endAngle: props.sectorEndAngle ?? 90,
        isDraggingStart: false,
        isDraggingEnd: false,
        isDraggingRadius: false,
      }
    });
    
    get().updatePreviewGeometry();
  },
  
  updateSectorAngles: (startAngle: number, endAngle: number) => {
    const editing = get().sectorEditing;
    if (!editing) return;
    
    set({
      sectorEditing: {
        ...editing,
        startAngle: ((startAngle % 360) + 360) % 360,
        endAngle: ((endAngle % 360) + 360) % 360,
      }
    });
    
    get().updatePreviewGeometry();
  },
  
  setSectorDragging: (handle, isDragging) => {
    const editing = get().sectorEditing;
    if (!editing) return;
    
    set({
      sectorEditing: {
        ...editing,
        isDraggingStart: handle === 'start' ? isDragging : editing.isDraggingStart,
        isDraggingEnd: handle === 'end' ? isDragging : editing.isDraggingEnd,
        isDraggingRadius: handle === 'radius' ? isDragging : editing.isDraggingRadius,
      }
    });
  },
  
  finishSectorEditing: () => {
    const editing = get().sectorEditing;
    if (!editing) return null;
    
    const result = {
      startAngle: editing.startAngle,
      endAngle: editing.endAngle,
    };
    
    set({ sectorEditing: null, previewGeometry: null });
    get().invalidateCache(editing.zoneId);
    
    return result;
  },
  
  cancelSectorEditing: () => {
    set({ sectorEditing: null, previewGeometry: null });
  },
  
  // ----------------------------------------
  // COUNTRY FRAGMENT SELECTION
  // ----------------------------------------
  
  countrySelection: null,
  
  startCountrySelection: async (zone: DrawingFeature) => {
    const props = zone.properties;
    if (!props.centerLng || !props.centerLat || !props.radiusMeters) {
      console.warn('Cannot select countries: missing center or radius');
      return;
    }
    
    const center: [number, number] = [props.centerLng, props.centerLat];
    const radiusMeters = props.radiusMeters;
    
    // Load countries that intersect with this zone
    const countries = await getCountriesInCircle(center, radiusMeters);
    
    // Generate base geometry
    let baseGeometry: GeoJSON.Polygon;
    if (props.sectorEnabled && props.sectorStartAngle !== undefined && props.sectorEndAngle !== undefined) {
      baseGeometry = generateSectorPolygon(center, radiusMeters, props.sectorStartAngle, props.sectorEndAngle);
    } else {
      baseGeometry = generateCirclePolygon(center, radiusMeters);
    }
    
    // Split by country borders
    const { splitByCountryBorders, applyCountryFilter } = await import('../lib/sectorGeometry');
    let fragments = splitByCountryBorders(baseGeometry, zone.id, countries);
    
    // Apply existing filter if any
    if (props.countryFilterMode && props.countryFilterCodes) {
      fragments = applyCountryFilter(fragments, {
        mode: props.countryFilterMode,
        countryCodes: props.countryFilterCodes
      });
    }
    
    set({
      countrySelection: {
        zoneId: zone.id,
        fragments,
        hoveredFragmentIndex: null,
      }
    });
  },
  
  toggleFragmentActive: (index: number) => {
    const selection = get().countrySelection;
    if (!selection || index < 0 || index >= selection.fragments.length) return;
    
    const newFragments = [...selection.fragments];
    newFragments[index] = {
      ...newFragments[index],
      properties: {
        ...newFragments[index].properties,
        isActive: !newFragments[index].properties.isActive
      }
    };
    
    set({
      countrySelection: {
        ...selection,
        fragments: newFragments,
      }
    });
  },
  
  setHoveredFragment: (index: number | null) => {
    const selection = get().countrySelection;
    if (!selection) return;
    
    set({
      countrySelection: {
        ...selection,
        hoveredFragmentIndex: index,
      }
    });
  },
  
  getActiveCountryCodes: () => {
    const selection = get().countrySelection;
    if (!selection) return [];
    
    return selection.fragments
      .filter(f => f.properties.isActive)
      .map(f => f.properties.countryCode);
  },
  
  finishCountrySelection: () => {
    const selection = get().countrySelection;
    if (!selection) return null;
    
    const activeCodes = get().getActiveCountryCodes();
    const allCodes = selection.fragments.map(f => f.properties.countryCode);
    
    // Determine optimal mode (fewer codes to store)
    let mode: 'include' | 'exclude';
    let codes: string[];
    
    if (activeCodes.length <= allCodes.length / 2) {
      mode = 'include';
      codes = activeCodes;
    } else {
      mode = 'exclude';
      codes = allCodes.filter(c => !activeCodes.includes(c));
    }
    
    const result = { mode, codes };
    
    set({ countrySelection: null });
    get().invalidateCache(selection.zoneId);
    
    return result;
  },
  
  cancelCountrySelection: () => {
    set({ countrySelection: null });
  },
  
  // ----------------------------------------
  // ERASER TOOL
  // ----------------------------------------
  
  eraser: {
    isActive: false,
    brushRadius: 1000, // 1km default
    currentStroke: [],
    previewGeometry: null,
  },
  
  setEraserActive: (active: boolean) => {
    set({
      eraser: {
        ...get().eraser,
        isActive: active,
        currentStroke: [],
        previewGeometry: null,
      }
    });
  },
  
  setEraserBrushRadius: (radius: number) => {
    set({
      eraser: {
        ...get().eraser,
        brushRadius: Math.max(100, Math.min(50000, radius)), // 100m to 50km
      }
    });
  },
  
  addEraserPoint: (point: [number, number]) => {
    const eraser = get().eraser;
    if (!eraser.isActive) return;
    
    const newStroke = [...eraser.currentStroke, point];
    
    // Create preview geometry (union of all brush circles along stroke)
    let previewGeometry: GeoJSON.Polygon | null = null;
    
    if (newStroke.length > 0) {
      previewGeometry = createEraserBrush(point, eraser.brushRadius);
    }
    
    set({
      eraser: {
        ...eraser,
        currentStroke: newStroke,
        previewGeometry,
      }
    });
  },
  
  finishEraserStroke: () => {
    const eraser = get().eraser;
    if (!eraser.isActive || eraser.currentStroke.length === 0) return null;
    
    // Create final subtraction geometry (union of all brush circles)
    const { default: turf } = require('@turf/turf');
    
    const brushCircles = eraser.currentStroke.map(pt => 
      turf.circle(turf.point(pt), eraser.brushRadius / 1000, { units: 'kilometers', steps: 16 })
    );
    
    let unionGeometry: GeoJSON.Polygon;
    
    if (brushCircles.length === 1) {
      unionGeometry = brushCircles[0].geometry;
    } else {
      try {
        const union = turf.union(turf.featureCollection(brushCircles));
        unionGeometry = union.geometry;
      } catch {
        unionGeometry = brushCircles[0].geometry;
      }
    }
    
    const subtraction: EraserSubtraction = {
      id: `eraser-${Date.now()}`,
      geometry: unionGeometry,
      timestamp: new Date().toISOString(),
    };
    
    set({
      eraser: {
        ...eraser,
        currentStroke: [],
        previewGeometry: null,
      }
    });
    
    return subtraction;
  },
  
  cancelEraserStroke: () => {
    set({
      eraser: {
        ...get().eraser,
        currentStroke: [],
        previewGeometry: null,
      }
    });
  },
  
  // ----------------------------------------
  // PREVIEW GEOMETRY
  // ----------------------------------------
  
  previewGeometry: null,
  
  updatePreviewGeometry: () => {
    const editing = get().sectorEditing;
    if (!editing) {
      set({ previewGeometry: null });
      return;
    }
    
    const preview = generateSectorPolygon(
      editing.center,
      editing.radiusMeters,
      editing.startAngle,
      editing.endAngle
    );
    
    set({ previewGeometry: preview });
  },
  
  // ----------------------------------------
  // DERIVED GEOMETRY CACHE
  // ----------------------------------------
  
  derivedGeometryCache: new Map(),
  
  invalidateCache: (zoneId: string) => {
    const cache = get().derivedGeometryCache;
    cache.delete(zoneId);
    set({ derivedGeometryCache: new Map(cache) });
  },
  
  getDerivedGeometry: async (zone: DrawingFeature) => {
    const cache = get().derivedGeometryCache;
    
    // Check cache first
    const cached = cache.get(zone.id);
    if (cached) {
      return cached;
    }
    
    const props = zone.properties;
    if (!props.centerLng || !props.centerLat || !props.radiusMeters) {
      const emptyResult = {
        baseGeometry: { type: 'Polygon' as const, coordinates: [] },
        fragments: [],
        finalGeometry: null,
      };
      return emptyResult;
    }
    
    // Load countries if country filtering is enabled
    let countries: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>[] = [];
    if (props.countryFilterMode) {
      countries = await getCountriesInCircle(
        [props.centerLng, props.centerLat],
        props.radiusMeters
      );
    }
    
    // Derive geometry
    const result = deriveZoneGeometry(
      {
        center: [props.centerLng, props.centerLat],
        radiusMeters: props.radiusMeters,
        name: props.label,
        sector: props.sectorEnabled ? {
          enabled: true,
          startAngleDeg: props.sectorStartAngle ?? 0,
          endAngleDeg: props.sectorEndAngle ?? 90,
        } : undefined,
        countryFilter: props.countryFilterMode ? {
          mode: props.countryFilterMode,
          countryCodes: props.countryFilterCodes ?? [],
        } : undefined,
        subtractions: props.subtractions,
      },
      zone.id,
      countries
    );
    
    // Cache result
    cache.set(zone.id, result);
    set({ derivedGeometryCache: new Map(cache) });
    
    return result;
  },
}));

// ============================================
// HELPER HOOKS
// ============================================

export function useSectorHandles() {
  const sectorEditing = useSectorZoneStore(state => state.sectorEditing);
  
  if (!sectorEditing) return null;
  
  return getSectorHandles(
    sectorEditing.center,
    sectorEditing.radiusMeters,
    sectorEditing.startAngle,
    sectorEditing.endAngle
  );
}
