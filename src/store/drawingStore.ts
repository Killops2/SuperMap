import { create } from 'zustand';
import type { DrawingFeature, MarkerIcon } from '../types';

function createCirclePolygonFromStore(center: [number, number], radiusMeters: number, points: number = 64): [number, number][] {
  const coords: [number, number][] = [];
  const earthRadius = 6371000;
  
  for (let i = 0; i <= points; i++) {
    const angle = (i / points) * 2 * Math.PI;
    const latOffset = (radiusMeters / earthRadius) * Math.cos(angle) * (180 / Math.PI);
    const lngOffset = (radiusMeters / earthRadius) * Math.sin(angle) * (180 / Math.PI) / Math.cos(center[1] * Math.PI / 180);
    coords.push([center[0] + lngOffset, center[1] + latOffset]);
  }
  
  return coords;
}

const browserStorage = {
  drawings: {
    list: async (): Promise<DrawingFeature[]> => {
      const data = localStorage.getItem('strategic-map-drawings');
      return data ? JSON.parse(data) : [];
    },
    create: async (feature: DrawingFeature): Promise<DrawingFeature> => {
      const drawings = await browserStorage.drawings.list();
      drawings.push(feature);
      localStorage.setItem('strategic-map-drawings', JSON.stringify(drawings));
      return feature;
    },
    update: async (id: string, patch: any): Promise<DrawingFeature> => {
      const drawings = await browserStorage.drawings.list();
      const index = drawings.findIndex(d => d.id === id);
      if (index >= 0) {
        const updatedProperties = { 
          ...drawings[index].properties, 
          ...patch,
          updatedAt: new Date().toISOString(),
        };
        delete updatedProperties.geometry;
        
        drawings[index] = { 
          ...drawings[index], 
          properties: updatedProperties,
        };
        
        if (patch.geometry) {
          drawings[index].geometry = patch.geometry;
        }
        
        localStorage.setItem('strategic-map-drawings', JSON.stringify(drawings));
        return drawings[index];
      }
      throw new Error('Drawing not found');
    },
    delete: async (id: string): Promise<void> => {
      const drawings = await browserStorage.drawings.list();
      const filtered = drawings.filter(d => d.id !== id);
      localStorage.setItem('strategic-map-drawings', JSON.stringify(filtered));
    },
  },
};

const getAPI = () => {
  if (typeof window !== 'undefined' && window.electronAPI) {
    return window.electronAPI;
  }
  return browserStorage;
};

interface UndoRedoEntry {
  action: 'create' | 'update' | 'delete';
  feature: DrawingFeature;
  previousState?: DrawingFeature;
}

interface DrawingState {
  features: DrawingFeature[];
  setFeatures: (features: DrawingFeature[]) => void;
  
  drawMode: 'simple_select' | 'draw_polygon' | 'draw_line_string' | 'draw_point' | 'freehand' | 'fill' | 'arrow' | 'attack' | 'defense' | 'retreat' | 'support' | 'encirclement' | 'bombardment' | 'attack_arrow' | 'retreat_arrow' | 'nuclear_zone' | 'circle_zone' | null;
  setDrawMode: (mode: DrawingState['drawMode']) => void;
  
  circleCreation: {
    isCreating: boolean;
    center: [number, number] | null;
    radiusMeters: number;
    tempId: string | null;
  };
  startCircleCreation: (center: [number, number]) => void;
  updateCircleRadius: (radiusMeters: number) => void;
  finalizeCircle: () => void;
  cancelCircleCreation: () => void;
  
  editingCircleId: string | null;
  setEditingCircleId: (id: string | null) => void;
  updateCircleZoneRadius: (id: string, radiusMeters: number) => Promise<void>;
  updateCircleZoneCenter: (id: string, center: [number, number], persist?: boolean) => void;
  updateCircleZoneName: (id: string, name: string) => Promise<void>;
  
  currentFaction: string;
  setCurrentFaction: (faction: string) => void;
  
  currentColor: string;
  setCurrentColor: (color: string) => void;
  
  currentOpacity: number;
  setCurrentOpacity: (opacity: number) => void;
  
  currentStrokeWidth: number;
  setCurrentStrokeWidth: (width: number) => void;
  
  currentDrawingType: DrawingFeature['properties']['drawingType'];
  setCurrentDrawingType: (type: DrawingFeature['properties']['drawingType']) => void;
  
  currentMarkerIcon: MarkerIcon;
  setCurrentMarkerIcon: (icon: MarkerIcon) => void;
  
  currentMarkerSize: number;
  setCurrentMarkerSize: (size: number) => void;
  
  undoStack: UndoRedoEntry[];
  redoStack: UndoRedoEntry[];
  pushUndo: (entry: UndoRedoEntry) => void;
  undo: () => Promise<void>;
  redo: () => Promise<void>;
  
  loadDrawings: () => Promise<void>;
  createDrawing: (feature: DrawingFeature) => Promise<DrawingFeature | null>;
  updateDrawing: (id: string, patch: Partial<DrawingFeature['properties']> & { geometry?: GeoJSON.Geometry; drawingType?: DrawingFeature['properties']['drawingType'] }) => Promise<DrawingFeature | null>;
  deleteDrawing: (id: string) => Promise<boolean>;
  
  recalculateBlast: (blastGroupId: string, newYieldKt: number) => Promise<void>;
  deleteBlastGroup: (blastGroupId: string) => Promise<void>;
  getBlastGroups: () => { blastGroupId: string; centerLng: number; centerLat: number; yieldKt: number; zoneCount: number }[];
  
  visibleTypes: Set<DrawingFeature['properties']['drawingType']>;
  toggleTypeVisibility: (type: DrawingFeature['properties']['drawingType']) => void;
  
  visibleFactions: Set<string>;
  toggleFactionVisibility: (faction: string) => void;
}

export const useDrawingStore = create<DrawingState>((set, get) => ({
  features: [],
  setFeatures: (features) => set({ features }),
  
  drawMode: null,
  setDrawMode: (mode) => set({ drawMode: mode }),
  
  circleCreation: {
    isCreating: false,
    center: null,
    radiusMeters: 50,
    tempId: null,
  },
  
  startCircleCreation: (center) => set({
    circleCreation: {
      isCreating: true,
      center,
      radiusMeters: 50,
      tempId: `temp-circle-${Date.now()}`,
    },
  }),
  
  updateCircleRadius: (radiusMeters) => set((state) => ({
    circleCreation: {
      ...state.circleCreation,
      radiusMeters: Math.max(10, radiusMeters),
    },
  })),
  
  finalizeCircle: async () => {
    const state = get();
    const { circleCreation, currentColor, currentOpacity, currentFaction } = state;
    
    if (!circleCreation.center || !circleCreation.isCreating) return;
    
    const id = `circle-zone-${Date.now()}`;
    const feature: DrawingFeature = {
      id,
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: circleCreation.center,
      },
      properties: {
        drawingType: 'circle_zone',
        faction: currentFaction,
        color: currentColor,
        opacity: currentOpacity,
        strokeWidth: 2,
        label: 'Нова зона',
        locked: false,
        tags: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        centerLng: circleCreation.center[0],
        centerLat: circleCreation.center[1],
        radiusMeters: circleCreation.radiusMeters,
        isCircleZone: true,
      },
    };
    
    await state.createDrawing(feature);
    
    set({
      circleCreation: {
        isCreating: false,
        center: null,
        radiusMeters: 50,
        tempId: null,
      },
      drawMode: null,
    });
  },
  
  cancelCircleCreation: () => set({
    circleCreation: {
      isCreating: false,
      center: null,
      radiusMeters: 50,
      tempId: null,
    },
  }),
  
  editingCircleId: null,
  setEditingCircleId: (id) => set({ editingCircleId: id }),
  
  updateCircleZoneRadius: async (id, radiusMeters) => {
    const state = get();
    const feature = state.features.find(f => f.id === id);
    if (!feature) return;
    
    await state.updateDrawing(id, {
      radiusMeters: Math.max(10, radiusMeters),
      updatedAt: new Date().toISOString(),
    });
  },
  
  updateCircleZoneCenter: (id, center, persist = true) => {
    set(state => ({
      features: state.features.map(f => 
        f.id === id 
          ? {
              ...f,
              properties: {
                ...f.properties,
                centerLng: center[0],
                centerLat: center[1],
              }
            }
          : f
      )
    }));
    
    if (persist) {
      get().updateDrawing(id, {
        centerLng: center[0],
        centerLat: center[1],
        updatedAt: new Date().toISOString(),
      });
    }
  },
  
  updateCircleZoneName: async (id, name) => {
    await get().updateDrawing(id, {
      label: name,
      updatedAt: new Date().toISOString(),
    });
  },
  
  currentFaction: 'red',
  setCurrentFaction: (faction) => set({ currentFaction: faction }),
  
  currentColor: '#ef4444',
  setCurrentColor: (color) => set({ currentColor: color }),
  
  currentOpacity: 0.5,
  setCurrentOpacity: (opacity) => set({ currentOpacity: opacity }),
  
  currentStrokeWidth: 2,
  setCurrentStrokeWidth: (width) => set({ currentStrokeWidth: width }),
  
  currentDrawingType: 'occupation',
  setCurrentDrawingType: (type) => set({ currentDrawingType: type }),
  
  currentMarkerIcon: 'pin',
  setCurrentMarkerIcon: (icon) => set({ currentMarkerIcon: icon }),
  
  currentMarkerSize: 1,
  setCurrentMarkerSize: (size) => set({ currentMarkerSize: size }),
  
  undoStack: [],
  redoStack: [],
  
  pushUndo: (entry) => set((state) => ({
    undoStack: [...state.undoStack.slice(-99), entry],
    redoStack: [],
  })),
  
  undo: async () => {
    const { undoStack, features } = get();
    if (undoStack.length === 0) return;
    
    const entry = undoStack[undoStack.length - 1];
    const api = getAPI();
    
    try {
      switch (entry.action) {
        case 'create':
          await api.drawings.delete(entry.feature.id);
          set((state) => ({
            features: state.features.filter(f => f.id !== entry.feature.id),
            undoStack: state.undoStack.slice(0, -1),
            redoStack: [...state.redoStack, entry],
          }));
          break;
          
        case 'update':
          if (entry.previousState) {
            await api.drawings.update(entry.feature.id, {
              ...entry.previousState.properties,
              geometry: entry.previousState.geometry,
            });
            set((state) => ({
              features: state.features.map(f => 
                f.id === entry.feature.id ? entry.previousState! : f
              ),
              undoStack: state.undoStack.slice(0, -1),
              redoStack: [...state.redoStack, entry],
            }));
          }
          break;
          
        case 'delete':
          await api.drawings.create(entry.feature);
          set((state) => ({
            features: [...state.features, entry.feature],
            undoStack: state.undoStack.slice(0, -1),
            redoStack: [...state.redoStack, entry],
          }));
          break;
      }
    } catch (error) {
      console.error('Undo failed:', error);
    }
  },
  
  redo: async () => {
    const { redoStack } = get();
    if (redoStack.length === 0) return;
    
    const entry = redoStack[redoStack.length - 1];
    const api = getAPI();
    
    try {
      switch (entry.action) {
        case 'create':
          await api.drawings.create(entry.feature);
          set((state) => ({
            features: [...state.features, entry.feature],
            redoStack: state.redoStack.slice(0, -1),
            undoStack: [...state.undoStack, entry],
          }));
          break;
          
        case 'update':
          await api.drawings.update(entry.feature.id, {
            ...entry.feature.properties,
            geometry: entry.feature.geometry,
          });
          set((state) => ({
            features: state.features.map(f => 
              f.id === entry.feature.id ? entry.feature : f
            ),
            redoStack: state.redoStack.slice(0, -1),
            undoStack: [...state.undoStack, entry],
          }));
          break;
          
        case 'delete':
          await api.drawings.delete(entry.feature.id);
          set((state) => ({
            features: state.features.filter(f => f.id !== entry.feature.id),
            redoStack: state.redoStack.slice(0, -1),
            undoStack: [...state.undoStack, entry],
          }));
          break;
      }
    } catch (error) {
      console.error('Redo failed:', error);
    }
  },
  
  loadDrawings: async () => {
    try {
      const features = await getAPI().drawings.list();
      set({ features });
    } catch (error: any) {
      console.error('Failed to load drawings:', error?.message || error);
    }
  },
  
  createDrawing: async (feature) => {
    try {
      const created = await getAPI().drawings.create(feature);
      set((state) => ({
        features: [...state.features, created],
      }));
      get().pushUndo({ action: 'create', feature: created });
      return created;
    } catch (error) {
      console.error('Failed to create drawing:', error);
      return null;
    }
  },
  
  updateDrawing: async (id, patch) => {
    const { features, pushUndo } = get();
    const existing = features.find(f => f.id === id);
    if (!existing) return null;
    
    try {
      const updated = await getAPI().drawings.update(id, patch);
      set((state) => ({
        features: state.features.map(f => f.id === id ? updated : f),
      }));
      pushUndo({ action: 'update', feature: updated, previousState: existing });
      return updated;
    } catch (error) {
      console.error('Failed to update drawing:', error);
      return null;
    }
  },
  
  deleteDrawing: async (id) => {
    const { features, pushUndo } = get();
    const existing = features.find(f => f.id === id);
    if (!existing) return false;
    
    try {
      await getAPI().drawings.delete(id);
      set((state) => ({
        features: state.features.filter(f => f.id !== id),
      }));
      pushUndo({ action: 'delete', feature: existing });
      return true;
    } catch (error) {
      console.error('Failed to delete drawing:', error);
      return false;
    }
  },
  
  recalculateBlast: async (blastGroupId, newYieldKt) => {
    const { features, updateDrawing } = get();
    
    const ZONES = [
      { type: 'light_damage', refKm: 1.7, color: '#9ca3af', opacity: 0.25, zIndex: 0 },
      { type: 'thermal_3rd', refKm: 1.2, color: '#f97316', opacity: 0.35, zIndex: 1 },
      { type: 'heavy_damage', refKm: 0.6, color: '#ef4444', opacity: 0.45, zIndex: 2 },
      { type: 'fireball', refKm: 0.07, color: '#facc15', opacity: 0.7, zIndex: 3 },
    ];
    
    // Find all zones in this blast group
    const blastZones = features.filter(
      f => f.properties.drawingType === 'nuclear_zone' && 
           f.properties.blastGroupId === blastGroupId
    );
    
    if (blastZones.length === 0) return;
    
    const firstZone = blastZones[0];
    const centerLng = firstZone.properties.centerLng;
    const centerLat = firstZone.properties.centerLat;
    
    if (centerLng === undefined || centerLat === undefined) return;
    
    for (const zone of blastZones) {
      const zoneType = zone.properties.zoneType;
      const zoneDef = ZONES.find(z => z.type === zoneType);
      if (!zoneDef) continue;
      
      const radiusKm = zoneDef.refKm * Math.cbrt(newYieldKt);
      const radiusMeters = radiusKm * 1000;
      
      const circleCoords = createCirclePolygonFromStore([centerLng, centerLat], radiusMeters);
      
      await updateDrawing(zone.id, {
        geometry: {
          type: 'Polygon',
          coordinates: [circleCoords],
        },
        nuclearYield: newYieldKt,
        radiusMeters: radiusMeters,
        radiusKm: radiusKm.toFixed(2),
      } as any);
    }
  },
  
  deleteBlastGroup: async (blastGroupId) => {
    const { features, deleteDrawing } = get();
    
    const blastZones = features.filter(
      f => f.properties.drawingType === 'nuclear_zone' && 
           f.properties.blastGroupId === blastGroupId
    );
    
    for (const zone of blastZones) {
      await deleteDrawing(zone.id);
    }
  },
  
  getBlastGroups: () => {
    const { features } = get();
    const groups = new Map<string, { centerLng: number; centerLat: number; yieldKt: number; zoneCount: number }>();
    
    for (const f of features) {
      if (f.properties.drawingType !== 'nuclear_zone') continue;
      const groupId = f.properties.blastGroupId;
      if (!groupId) continue;
      
      if (!groups.has(groupId)) {
        groups.set(groupId, {
          centerLng: f.properties.centerLng || 0,
          centerLat: f.properties.centerLat || 0,
          yieldKt: f.properties.nuclearYield || 15,
          zoneCount: 0,
        });
      }
      groups.get(groupId)!.zoneCount++;
    }
    
    return Array.from(groups.entries()).map(([blastGroupId, data]) => ({
      blastGroupId,
      ...data,
    }));
  },
  
  visibleTypes: new Set(['occupation', 'frontline', 'buffer', 'marker', 'note', 'freehand', 'fill', 'arrow', 'attack', 'defense', 'retreat', 'support', 'encirclement', 'bombardment', 'attack_arrow', 'retreat_arrow', 'nuclear_zone']),
  toggleTypeVisibility: (type) => set((state) => {
    const newSet = new Set(state.visibleTypes);
    if (newSet.has(type)) {
      newSet.delete(type);
    } else {
      newSet.add(type);
    }
    return { visibleTypes: newSet };
  }),
  
  visibleFactions: new Set(),
  toggleFactionVisibility: (faction) => set((state) => {
    const newSet = new Set(state.visibleFactions);
    if (newSet.has(faction)) {
      newSet.delete(faction);
    } else {
      newSet.add(faction);
    }
    return { visibleFactions: newSet };
  }),
}));
