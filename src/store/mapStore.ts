import { create } from 'zustand';
import type { Map as MapLibreMap } from 'maplibre-gl';

interface MapState {
  map: MapLibreMap | null;
  setMap: (map: MapLibreMap | null) => void;
  
  center: [number, number];
  setCenter: (center: [number, number]) => void;
  
  zoom: number;
  setZoom: (zoom: number) => void;
  
  bearing: number;
  setBearing: (bearing: number) => void;
  
  pitch: number;
  setPitch: (pitch: number) => void;
  
  cursorPosition: { lng: number; lat: number } | null;
  setCursorPosition: (position: { lng: number; lat: number } | null) => void;
  
  hoveredFeatureId: string | null;
  setHoveredFeatureId: (id: string | null) => void;
  
  hoveredAdminFeature: GeoJSON.Feature | null;
  setHoveredAdminFeature: (feature: GeoJSON.Feature | null) => void;
  
  selectedFeatureId: string | null;
  setSelectedFeatureId: (id: string | null) => void;
  
  activeAdminLevel: 'country' | 'region' | 'city' | null;
  setActiveAdminLevel: (level: 'country' | 'region' | 'city' | null) => void;
  
  baseLayerStyle: 'satellite' | 'streets' | 'hybrid';
  setBaseLayerStyle: (style: 'satellite' | 'streets' | 'hybrid') => void;
  
  flyTo: (options: { center?: [number, number]; zoom?: number; duration?: number }) => void;
  fitBounds: (bounds: [[number, number], [number, number]], options?: { padding?: number }) => void;
}

export const useMapStore = create<MapState>((set, get) => ({
  map: null,
  setMap: (map) => set({ map }),
  
  center: [31.1656, 48.3794],
  setCenter: (center) => set({ center }),
  
  zoom: 6,
  setZoom: (zoom) => set({ zoom }),
  
  bearing: 0,
  setBearing: (bearing) => set({ bearing }),
  
  pitch: 0,
  setPitch: (pitch) => set({ pitch }),
  
  cursorPosition: null,
  setCursorPosition: (position) => set({ cursorPosition: position }),
  
  hoveredFeatureId: null,
  setHoveredFeatureId: (id) => set({ hoveredFeatureId: id }),
  
  hoveredAdminFeature: null,
  setHoveredAdminFeature: (feature) => set({ hoveredAdminFeature: feature }),
  
  selectedFeatureId: null,
  setSelectedFeatureId: (id) => set({ selectedFeatureId: id }),
  
  activeAdminLevel: 'country',
  setActiveAdminLevel: (level) => set({ activeAdminLevel: level }),
  
  baseLayerStyle: 'streets',
  setBaseLayerStyle: (style) => set({ baseLayerStyle: style }),
  
  flyTo: (options) => {
    const { map } = get();
    if (map) {
      map.flyTo({
        center: options.center,
        zoom: options.zoom,
        duration: options.duration || 1000,
      });
    }
  },
  
  fitBounds: (bounds, options) => {
    const { map } = get();
    if (map) {
      map.fitBounds(bounds, {
        padding: options?.padding || 50,
        duration: 1000,
      });
    }
  },
}));
