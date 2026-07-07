import { create } from 'zustand';

interface AppState {
  // UI State
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;
  
  leftPanelOpen: boolean;
  setLeftPanelOpen: (open: boolean) => void;
  
  activeTab: 'layers' | 'legend' | 'filters' | 'terrain';
  setActiveTab: (tab: 'layers' | 'legend' | 'filters' | 'terrain') => void;
  
  // Settings
  settings: {
    imageryMode: 'online' | 'offline';
    onlineImageryUrl: string;
    onlineImageryKey: string;
    pmtilesPath: string;
    autoSave: boolean;
    showCoordinates: boolean;
    // Terrain settings
    terrainEnabled: boolean;
    hillshadeEnabled: boolean;
    terrainExaggeration: number;
    terrainPreset: '2d' | 'tactical' | 'overview';
    demProvider: 'maptiler' | 'aws' | 'custom';
    demCustomUrl: string;
    demApiKey: string;
  };
  updateSettings: (settings: Partial<AppState['settings']>) => void;
  
  // Terrain status
  terrainStatus: 'available' | 'offline' | 'loading' | 'error';
  setTerrainStatus: (status: AppState['terrainStatus']) => void;
  
  // Notifications
  notifications: Array<{
    id: string;
    type: 'info' | 'success' | 'warning' | 'error';
    message: string;
  }>;
  addNotification: (notification: Omit<AppState['notifications'][0], 'id'>) => void;
  removeNotification: (id: string) => void;
}

export const useAppStore = create<AppState>((set) => ({
  // UI State
  commandPaletteOpen: false,
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  
  leftPanelOpen: true,
  setLeftPanelOpen: (open) => set({ leftPanelOpen: open }),
  
  activeTab: 'layers',
  setActiveTab: (tab) => set({ activeTab: tab }),
  
  // Settings
  settings: {
    imageryMode: 'online',
    onlineImageryUrl: '',
    onlineImageryKey: '',
    pmtilesPath: '',
    autoSave: true,
    showCoordinates: true,
    // Terrain defaults
    terrainEnabled: false,
    hillshadeEnabled: false,
    terrainExaggeration: 1.2,
    terrainPreset: '2d',
    demProvider: 'aws',
    demCustomUrl: '',
    demApiKey: '',
  },
  
  // Terrain status
  terrainStatus: 'offline',
  setTerrainStatus: (status) => set({ terrainStatus: status }),
  updateSettings: (newSettings) =>
    set((state) => ({
      settings: { ...state.settings, ...newSettings },
    })),
  
  // Notifications
  notifications: [],
  addNotification: (notification) =>
    set((state) => ({
      notifications: [
        ...state.notifications,
        { ...notification, id: crypto.randomUUID() },
      ],
    })),
  removeNotification: (id) =>
    set((state) => ({
      notifications: state.notifications.filter((n) => n.id !== id),
    })),
}));
