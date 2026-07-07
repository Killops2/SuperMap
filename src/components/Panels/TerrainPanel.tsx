import { Mountain, Layers, Eye, EyeOff, Map, Globe2, Compass } from 'lucide-react';
import { useAppStore } from '@/store/appStore';
import { useMapStore } from '@/store/mapStore';
import { 
  applyTerrain, 
  disableTerrain, 
  setExaggeration, 
  toggleHillshade,
  applyPreset,
  TERRAIN_PRESETS,
  DEM_PROVIDERS,
  checkDEMAvailability,
  type DEMConfig 
} from '@/lib/terrain';
import { useEffect, useCallback } from 'react';

export function TerrainPanel() {
  const { settings, updateSettings, terrainStatus, setTerrainStatus } = useAppStore();
  const { map } = useMapStore();
  
  const {
    terrainEnabled,
    hillshadeEnabled,
    terrainExaggeration,
    terrainPreset,
    demProvider,
    demCustomUrl,
    demApiKey,
  } = settings;

  // Get current DEM config
  const getDEMConfig = useCallback((): DEMConfig | null => {
    if (demProvider === 'custom') {
      if (!demCustomUrl) return null;
      return {
        url: demCustomUrl,
        attribution: 'Custom DEM',
        tileSize: 512,
        encoding: 'mapbox',
      };
    }
    
    const provider = DEM_PROVIDERS[demProvider];
    if (!provider) return null;
    
    // Replace API key placeholder if needed
    let url = provider.url;
    if (url.includes('{key}') && demApiKey) {
      url = url.replace('{key}', demApiKey);
    } else if (url.includes('{key}') && !demApiKey) {
      return null; // Need API key
    }
    
    return { ...provider, url };
  }, [demProvider, demCustomUrl, demApiKey]);

  // Check DEM availability on mount and provider change
  useEffect(() => {
    const checkAvailability = async () => {
      const config = getDEMConfig();
      if (!config || !config.url) {
        setTerrainStatus('offline');
        return;
      }
      
      // Known providers (aws, maptiler) are assumed available
      // Only check custom URLs
      if (demProvider !== 'custom') {
        setTerrainStatus('available');
        return;
      }
      
      // For custom URLs, try to verify
      setTerrainStatus('loading');
      const available = await checkDEMAvailability(config.url);
      setTerrainStatus(available ? 'available' : 'offline');
    };
    
    checkAvailability();
  }, [demProvider, demCustomUrl, demApiKey, getDEMConfig, setTerrainStatus]);

  // Apply terrain changes
  useEffect(() => {
    console.log('Terrain useEffect:', { map: !!map, terrainEnabled, terrainStatus, terrainExaggeration });
    
    if (!map) {
      console.log('No map instance available');
      return;
    }
    
    const config = getDEMConfig();
    console.log('DEM config:', config);
    
    if (terrainEnabled && config && terrainStatus === 'available') {
      console.log('Applying terrain...');
      applyTerrain(map, config, terrainExaggeration);
    } else {
      console.log('Disabling terrain');
      disableTerrain(map);
    }
  }, [map, terrainEnabled, terrainExaggeration, terrainStatus, getDEMConfig]);

  // Apply hillshade changes
  useEffect(() => {
    if (!map) return;
    toggleHillshade(map, hillshadeEnabled && terrainEnabled);
  }, [map, hillshadeEnabled, terrainEnabled]);

  const handleTerrainToggle = () => {
    if (!terrainEnabled && terrainStatus !== 'available') {
      // Can't enable terrain if DEM not available
      return;
    }
    updateSettings({ terrainEnabled: !terrainEnabled });
  };

  const handleHillshadeToggle = () => {
    updateSettings({ hillshadeEnabled: !hillshadeEnabled });
  };

  const handleExaggerationChange = (value: number) => {
    updateSettings({ terrainExaggeration: value });
    if (map && terrainEnabled) {
      setExaggeration(map, value);
    }
  };

  const handlePresetChange = (preset: '2d' | 'tactical' | 'overview') => {
    updateSettings({ terrainPreset: preset });
    
    if (!map) return;
    
    const presetConfig = TERRAIN_PRESETS[preset];
    const demConfig = getDEMConfig();
    
    if (preset === '2d') {
      updateSettings({ 
        terrainEnabled: false, 
        hillshadeEnabled: false,
        terrainExaggeration: 0,
      });
    } else {
      updateSettings({ 
        terrainEnabled: true, 
        hillshadeEnabled: presetConfig.hillshade,
        terrainExaggeration: presetConfig.exaggeration,
      });
    }
    
    applyPreset(map, presetConfig, demConfig || undefined);
  };

  const handleProviderChange = (provider: 'maptiler' | 'aws' | 'custom') => {
    updateSettings({ demProvider: provider });
  };

  const statusColor = {
    available: 'text-green-500',
    offline: 'text-yellow-500',
    loading: 'text-blue-500',
    error: 'text-red-500',
  };

  const statusText = {
    available: 'Online',
    offline: 'Offline',
    loading: 'Loading...',
    error: 'Error',
  };

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center gap-2 mb-4">
        <Mountain className="w-5 h-5" />
        <h3 className="font-semibold">3D Terrain</h3>
        <span className={`text-xs ml-auto ${statusColor[terrainStatus]}`}>
          ● {statusText[terrainStatus]}
        </span>
      </div>

      {/* Presets */}
      <div className="space-y-2">
        <label className="text-sm text-gray-400">Quick Presets</label>
        <div className="flex gap-2">
          <button
            onClick={() => handlePresetChange('2d')}
            className={`flex-1 px-3 py-2 rounded text-sm flex items-center justify-center gap-1 ${
              terrainPreset === '2d' 
                ? 'bg-blue-600 text-white' 
                : 'bg-gray-700 hover:bg-gray-600'
            }`}
          >
            <Map className="w-4 h-4" />
            2D
          </button>
          <button
            onClick={() => handlePresetChange('tactical')}
            disabled={terrainStatus !== 'available'}
            className={`flex-1 px-3 py-2 rounded text-sm flex items-center justify-center gap-1 ${
              terrainPreset === 'tactical' 
                ? 'bg-blue-600 text-white' 
                : 'bg-gray-700 hover:bg-gray-600'
            } ${terrainStatus !== 'available' ? 'opacity-50 cursor-not-allowed' : ''}`}
          >
            <Compass className="w-4 h-4" />
            Tactical
          </button>
          <button
            onClick={() => handlePresetChange('overview')}
            disabled={terrainStatus !== 'available'}
            className={`flex-1 px-3 py-2 rounded text-sm flex items-center justify-center gap-1 ${
              terrainPreset === 'overview' 
                ? 'bg-blue-600 text-white' 
                : 'bg-gray-700 hover:bg-gray-600'
            } ${terrainStatus !== 'available' ? 'opacity-50 cursor-not-allowed' : ''}`}
          >
            <Globe2 className="w-4 h-4" />
            Overview
          </button>
        </div>
      </div>

      {/* Terrain Toggle */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-gray-400" />
          <span className="text-sm">3D Terrain</span>
        </div>
        <button
          onClick={handleTerrainToggle}
          disabled={terrainStatus !== 'available'}
          className={`w-12 h-6 rounded-full transition-colors ${
            terrainEnabled && terrainStatus === 'available'
              ? 'bg-blue-600' 
              : 'bg-gray-600'
          } ${terrainStatus !== 'available' ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          <div
            className={`w-5 h-5 rounded-full bg-white shadow transform transition-transform ${
              terrainEnabled ? 'translate-x-6' : 'translate-x-0.5'
            }`}
          />
        </button>
      </div>

      {/* Hillshade Toggle */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {hillshadeEnabled ? (
            <Eye className="w-4 h-4 text-gray-400" />
          ) : (
            <EyeOff className="w-4 h-4 text-gray-400" />
          )}
          <span className="text-sm">Hillshade</span>
        </div>
        <button
          onClick={handleHillshadeToggle}
          disabled={!terrainEnabled}
          className={`w-12 h-6 rounded-full transition-colors ${
            hillshadeEnabled && terrainEnabled
              ? 'bg-blue-600' 
              : 'bg-gray-600'
          } ${!terrainEnabled ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          <div
            className={`w-5 h-5 rounded-full bg-white shadow transform transition-transform ${
              hillshadeEnabled ? 'translate-x-6' : 'translate-x-0.5'
            }`}
          />
        </button>
      </div>

      {/* Exaggeration Slider */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-sm text-gray-400">Exaggeration</label>
          <span className="text-sm font-mono">{terrainExaggeration.toFixed(1)}x</span>
        </div>
        <input
          type="range"
          min="0"
          max="2.5"
          step="0.1"
          value={terrainExaggeration}
          onChange={(e) => handleExaggerationChange(parseFloat(e.target.value))}
          disabled={!terrainEnabled}
          className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer disabled:opacity-50"
        />
      </div>

      {/* DEM Provider */}
      <div className="space-y-2 pt-2 border-t border-gray-700">
        <label className="text-sm text-gray-400">DEM Provider</label>
        <select
          value={demProvider}
          onChange={(e) => handleProviderChange(e.target.value as 'maptiler' | 'aws' | 'custom')}
          className="w-full px-3 py-2 bg-gray-700 rounded text-sm"
        >
          <option value="aws">AWS Terrain Tiles (Free)</option>
          <option value="maptiler">MapTiler (API Key)</option>
          <option value="custom">Custom URL</option>
        </select>
      </div>

      {/* API Key for MapTiler */}
      {demProvider === 'maptiler' && (
        <div className="space-y-2">
          <label className="text-sm text-gray-400">MapTiler API Key</label>
          <input
            type="text"
            value={demApiKey}
            onChange={(e) => updateSettings({ demApiKey: e.target.value })}
            placeholder="Enter your API key"
            className="w-full px-3 py-2 bg-gray-700 rounded text-sm"
          />
        </div>
      )}

      {/* Custom URL */}
      {demProvider === 'custom' && (
        <div className="space-y-2">
          <label className="text-sm text-gray-400">DEM Tile URL</label>
          <input
            type="text"
            value={demCustomUrl}
            onChange={(e) => updateSettings({ demCustomUrl: e.target.value })}
            placeholder="https://.../{z}/{x}/{y}.png"
            className="w-full px-3 py-2 bg-gray-700 rounded font-mono text-xs"
          />
          <p className="text-xs text-gray-500">
            Use {'{z}'}, {'{x}'}, {'{y}'} placeholders
          </p>
        </div>
      )}

      {/* Offline notice */}
      {terrainStatus === 'offline' && (
        <div className="p-3 bg-yellow-900/30 border border-yellow-700 rounded text-sm">
          <p className="text-yellow-400">
            Terrain data unavailable. Check your internet connection or DEM provider settings.
          </p>
        </div>
      )}
    </div>
  );
}
