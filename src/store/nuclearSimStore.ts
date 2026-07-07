import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Position } from 'geojson';
import { geometryEngine } from '../geometry';
import type { BlastResult, BlastZone } from '../geometry/types';

/**
 * Nuclear Simulation Input Parameters
 * These are the only values that need to be persisted
 */
export interface NuclearSimParams {
  id: string;
  yieldKt: number;
  burstType: 'air' | 'ground';
  position: Position;
  altitude?: number; // meters, for air burst
  label?: string;
}

/**
 * Preset weapons with known yields
 */
export interface WeaponPreset {
  id: string;
  name: string;
  nameUk: string;
  yieldKt: number;
  country: string;
  category: 'tactical' | 'historical' | 'strategic' | 'megaton';
}

export const WEAPON_PRESETS: WeaponPreset[] = [
  // Tactical
  { id: 'w54', name: 'W54 Davy Crockett', nameUk: 'W54 Дейві Крокетт', yieldKt: 0.02, country: 'США', category: 'tactical' },
  { id: 'b61_min', name: 'B61 (minimum)', nameUk: 'B61 (мінімум)', yieldKt: 0.3, country: 'США', category: 'tactical' },
  { id: 'tactical_1kt', name: 'Tactical 1kt', nameUk: 'Тактична 1 кт', yieldKt: 1, country: '-', category: 'tactical' },
  { id: 'tactical_5kt', name: 'Tactical 5kt', nameUk: 'Тактична 5 кт', yieldKt: 5, country: '-', category: 'tactical' },
  { id: 'iskander_nuke', name: 'Iskander (nuclear)', nameUk: 'Іскандер (ядерний)', yieldKt: 50, country: 'Росія', category: 'tactical' },
  
  // Historical
  { id: 'little_boy', name: 'Little Boy (Hiroshima)', nameUk: 'Little Boy (Хіросіма)', yieldKt: 15, country: 'США', category: 'historical' },
  { id: 'fat_man', name: 'Fat Man (Nagasaki)', nameUk: 'Fat Man (Нагасакі)', yieldKt: 21, country: 'США', category: 'historical' },
  
  // Strategic
  { id: 'w76', name: 'W76 (Trident)', nameUk: 'W76 (Трайдент)', yieldKt: 100, country: 'США', category: 'strategic' },
  { id: 'w87', name: 'W87 (Minuteman III)', nameUk: 'W87 (Мінітмен III)', yieldKt: 300, country: 'США', category: 'strategic' },
  { id: 'w88', name: 'W88 (Trident II)', nameUk: 'W88 (Трайдент II)', yieldKt: 475, country: 'США', category: 'strategic' },
  { id: 'topol_m', name: 'Topol-M warhead', nameUk: 'Тополь-М (боєголовка)', yieldKt: 550, country: 'Росія', category: 'strategic' },
  { id: 'sarmat', name: 'RS-28 Sarmat warhead', nameUk: 'РС-28 Сармат (боєголовка)', yieldKt: 750, country: 'Росія', category: 'strategic' },
  { id: 'b83', name: 'B83 (maximum)', nameUk: 'B83 (максимум)', yieldKt: 1200, country: 'США', category: 'strategic' },
  
  // Megaton
  { id: 'b53', name: 'B53 (retired)', nameUk: 'B53 (знята)', yieldKt: 9000, country: 'США', category: 'megaton' },
  { id: 'castle_bravo', name: 'Castle Bravo', nameUk: 'Касл Браво', yieldKt: 15000, country: 'США', category: 'megaton' },
  { id: 'tsar_bomba', name: 'Tsar Bomba', nameUk: 'Цар-бомба', yieldKt: 50000, country: 'СРСР', category: 'megaton' },
];

interface NuclearSimState {
  // Current editing state
  isPlacingDetonation: boolean;
  setIsPlacingDetonation: (placing: boolean) => void;
  
  // Pending yield for next placement
  pendingYield: number;
  setPendingYield: (yieldKt: number) => void;
  pendingBurstType: 'air' | 'ground';
  setPendingBurstType: (burstType: 'air' | 'ground') => void;
  
  // Current parameters (for the panel)
  currentParams: NuclearSimParams | null;
  setCurrentParams: (params: NuclearSimParams | null) => void;
  updateCurrentParams: (updates: Partial<NuclearSimParams>) => void;
  
  // All simulations
  simulations: NuclearSimParams[];
  addSimulation: (params: NuclearSimParams) => void;
  updateSimulation: (id: string, updates: Partial<NuclearSimParams>) => void;
  deleteSimulation: (id: string) => void;
  
  // Computed results (not persisted)
  getBlastResult: (id: string) => BlastResult | null;
  getAllBlastResults: () => Map<string, BlastResult>;
  
  // UI state
  selectedSimId: string | null;
  setSelectedSimId: (id: string | null) => void;
  liveUpdate: boolean;
  setLiveUpdate: (live: boolean) => void;
  showAllZones: boolean;
  setShowAllZones: (show: boolean) => void;
  visibleZoneTypes: Set<BlastZone['type']>;
  toggleZoneTypeVisibility: (type: BlastZone['type']) => void;
  
  // Panel state
  panelOpen: boolean;
  setPanelOpen: (open: boolean) => void;
  
  // Hover tooltip state (for cursor-following tooltip)
  hoveredZone: {
    x: number;
    y: number;
    zone: {
      zoneType: string;
      label: string;
      color: string;
      radiusMeters: number;
      nuclearYield: number;
      blastGroupId: string;
    };
  } | null;
  setHoveredZone: (data: NuclearSimState['hoveredZone']) => void;
}

export const useNuclearSimStore = create<NuclearSimState>()(
  persist(
    (set, get) => ({
      // Placement mode
      isPlacingDetonation: false,
      setIsPlacingDetonation: (placing) => set({ isPlacingDetonation: placing }),
      
      // Pending yield and burst type for next placement
      pendingYield: 15,
      setPendingYield: (yieldKt) => set({ pendingYield: yieldKt }),
      pendingBurstType: 'air' as const,
      setPendingBurstType: (burstType) => set({ pendingBurstType: burstType }),
      
      // Current params
      currentParams: null,
      setCurrentParams: (params) => set({ currentParams: params }),
      updateCurrentParams: (updates) => set((state) => ({
        currentParams: state.currentParams 
          ? { ...state.currentParams, ...updates }
          : null
      })),
      
      // Simulations
      simulations: [],
      addSimulation: (params) => {
        // Create in geometry engine
        geometryEngine.createBlast(params.id, {
          yieldKt: params.yieldKt,
          burstType: params.burstType,
          position: params.position,
          altitude: params.altitude
        });
        
        set((state) => ({
          simulations: [...state.simulations, params],
          currentParams: params,
          selectedSimId: params.id
        }));
      },
      
      updateSimulation: (id, updates) => {
        const state = get();
        const sim = state.simulations.find(s => s.id === id);
        if (!sim) return;
        
        const updated = { ...sim, ...updates };
        
        // Update in geometry engine
        geometryEngine.updateBlast(id, {
          yieldKt: updated.yieldKt,
          burstType: updated.burstType,
          position: updated.position
        });
        
        set((state) => ({
          simulations: state.simulations.map(s => s.id === id ? updated : s),
          currentParams: state.currentParams?.id === id ? updated : state.currentParams
        }));
      },
      
      deleteSimulation: (id) => {
        geometryEngine.deleteBlast(id);
        
        set((state) => ({
          simulations: state.simulations.filter(s => s.id !== id),
          selectedSimId: state.selectedSimId === id ? null : state.selectedSimId,
          currentParams: state.currentParams?.id === id ? null : state.currentParams
        }));
      },
      
      // Computed results
      getBlastResult: (id) => geometryEngine.getBlast(id),
      
      getAllBlastResults: () => {
        const results = new Map<string, BlastResult>();
        const { simulations } = get();
        
        for (const sim of simulations) {
          const result = geometryEngine.getBlast(sim.id);
          if (result) {
            results.set(sim.id, result);
          }
        }
        
        return results;
      },
      
      // UI state
      selectedSimId: null,
      setSelectedSimId: (id) => {
        const state = get();
        const sim = state.simulations.find(s => s.id === id);
        set({ 
          selectedSimId: id,
          currentParams: sim || null
        });
      },
      
      liveUpdate: true,
      setLiveUpdate: (live) => set({ liveUpdate: live }),
      
      showAllZones: true,
      setShowAllZones: (show) => set({ showAllZones: show }),
      
      visibleZoneTypes: new Set([
        'fireball',
        'overpressure_20psi',
        'overpressure_5psi',
        'overpressure_1psi',
        'thermal_3rd',
        'radiation_500rem'
      ] as BlastZone['type'][]),
      
      toggleZoneTypeVisibility: (type) => set((state) => {
        const newSet = new Set(state.visibleZoneTypes);
        if (newSet.has(type)) {
          newSet.delete(type);
        } else {
          newSet.add(type);
        }
        return { visibleZoneTypes: newSet };
      }),
      
      // Panel
      panelOpen: false,
      setPanelOpen: (open) => set({ panelOpen: open }),
      
      // Hover tooltip (not persisted)
      hoveredZone: null,
      setHoveredZone: (data) => set({ hoveredZone: data })
    }),
    {
      name: 'nuclear-sim-storage',
      partialize: (state) => ({
        // Only persist input parameters, not computed results
        simulations: state.simulations,
        visibleZoneTypes: Array.from(state.visibleZoneTypes),
        liveUpdate: state.liveUpdate,
        showAllZones: state.showAllZones
      })
    }
  )
);

/**
 * Format yield for display
 */
export function formatYield(yieldKt: number): string {
  if (yieldKt >= 1000) {
    return `${(yieldKt / 1000).toFixed(1)} Мт`;
  }
  if (yieldKt < 1) {
    return `${(yieldKt * 1000).toFixed(0)} т`;
  }
  return `${yieldKt.toFixed(1)} кт`;
}

/**
 * Get weapon preset by ID
 */
export function getWeaponPreset(id: string): WeaponPreset | undefined {
  return WEAPON_PRESETS.find(w => w.id === id);
}
