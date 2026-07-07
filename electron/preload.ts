import { contextBridge, ipcRenderer } from 'electron';

export interface DrawingFeature {
  id: string;
  type: 'Feature';
  geometry: GeoJSON.Geometry;
  properties: {
    drawingType: 'occupation' | 'frontline' | 'buffer' | 'marker' | 'note' | 'freehand' | 'fill' | 'arrow' | 'attack' | 'defense' | 'retreat' | 'support' | 'encirclement' | 'bombardment' | 'attack_arrow' | 'retreat_arrow' | 'nuclear_zone' | 'circle_zone';
    faction: string;
    color: string;
    opacity: number;
    strokeWidth: number;
    dash?: number[];
    note?: string;
    label?: string;
    locked: boolean;
    tags: string[];
    createdAt: string;
    updatedAt: string;
    controlPoints?: [number, number][];
    tipLng?: number;
    tipLat?: number;
    heading?: number;
    splineType?: 'catmull-rom' | 'bezier';
    tension?: number;
    nuclearYield?: number;
    nuclearWeaponId?: string;
    centerLng?: number;
    centerLat?: number;
    radiusMeters?: number;
  };
}

export interface EventRecord {
  id: string;
  entityId: string;
  action: 'create' | 'update' | 'delete';
  payload: string;
  timestamp: string;
}

const electronAPI = {
  drawings: {
    create: (feature: DrawingFeature) => ipcRenderer.invoke('drawings:create', feature),
    update: (id: string, patch: Partial<DrawingFeature['properties']>) => 
      ipcRenderer.invoke('drawings:update', id, patch),
    delete: (id: string) => ipcRenderer.invoke('drawings:delete', id),
    list: (filters?: Record<string, unknown>) => ipcRenderer.invoke('drawings:list', filters),
    get: (id: string) => ipcRenderer.invoke('drawings:get', id),
    bulkUpdate: (updates: Array<{ id: string; patch: Partial<DrawingFeature['properties']> }>) =>
      ipcRenderer.invoke('drawings:bulk-update', updates),
  },

  events: {
    list: (entityId?: string, limit?: number) => ipcRenderer.invoke('events:list', entityId, limit),
    getStateAt: (timestamp: string) => ipcRenderer.invoke('events:get-state-at', timestamp),
  },

  export: {
    geojson: () => ipcRenderer.invoke('export:geojson'),
    png: (imageData: string) => ipcRenderer.invoke('export:png', imageData),
  },
  import: {
    geojson: () => ipcRenderer.invoke('import:geojson'),
  },

  settings: {
    get: (key: string) => ipcRenderer.invoke('settings:get', key),
    set: (key: string, value: unknown) => ipcRenderer.invoke('settings:set', key, value),
    getAll: () => ipcRenderer.invoke('settings:get-all'),
  },

  dialog: {
    openPMTiles: () => ipcRenderer.invoke('dialog:open-pmtiles'),
  },

  shell: {
    openPath: (filePath: string) => ipcRenderer.invoke('shell:open-path', filePath),
  },

  app: {
    getPath: (name: string) => ipcRenderer.invoke('app:get-path', name),
    getVersion: () => ipcRenderer.invoke('app:get-version'),
  },
};

contextBridge.exposeInMainWorld('electronAPI', electronAPI);

export type ElectronAPI = typeof electronAPI;
