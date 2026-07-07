import { useState, useEffect } from 'react';
import { 
  X, 
  PieChart, 
  Globe, 
  Eraser, 
  RotateCcw,
  Check,
  Trash2,
  Loader2
} from 'lucide-react';
import { useSectorZoneStore } from '../../store/sectorZoneStore';
import { useDrawingStore } from '../../store/drawingStore';
import { cn } from '../../lib/utils';
import { sectorizeZone, type CountrySector } from '../../lib/sectorizedZone';

// Helper to get country flag emoji from ISO code
function getCountryFlag(countryCode: string): string {
  if (!countryCode || countryCode.length !== 2) return '🌍';
  const codePoints = countryCode
    .toUpperCase()
    .split('')
    .map(char => 127397 + char.charCodeAt(0));
  return String.fromCodePoint(...codePoints);
}

interface SectorZonePanelProps {
  zoneId: string;
  onClose: () => void;
}

export function SectorZonePanel({ zoneId, onClose }: SectorZonePanelProps) {
  const { features, updateDrawing } = useDrawingStore();
  const {
    sectorEditing,
    startSectorEditing,
    updateSectorAngles,
    finishSectorEditing,
    cancelSectorEditing,
    eraser,
    setEraserActive,
    setEraserBrushRadius,
  } = useSectorZoneStore();
  
  const [activeTab, setActiveTab] = useState<'sector' | 'countries' | 'eraser'>('sector');
  const [isLoading, setIsLoading] = useState(false);
  const [localSectors, setLocalSectors] = useState<CountrySector[]>([]);
  
  const zone = features.find(f => f.id === zoneId);
  
  if (!zone || zone.properties.drawingType !== 'circle_zone') {
    return null;
  }
  
  const props = zone.properties;
  
  // Initialize sector editing if not already
  useEffect(() => {
    if (activeTab === 'sector' && !sectorEditing) {
      startSectorEditing(zone);
    }
  }, [activeTab, sectorEditing, zone]);
  
  // Load existing sectors or initialize from zone
  useEffect(() => {
    if (props.isSectorized && props.sectors) {
      setLocalSectors(props.sectors);
    }
  }, [props.isSectorized, props.sectors]);
  
  // Sectorize zone by country borders
  const handleSectorize = async () => {
    if (!props.centerLng || !props.centerLat || !props.radiusMeters) return;
    
    setIsLoading(true);
    try {
      const result = await sectorizeZone({
        center: [props.centerLng, props.centerLat],
        radiusMeters: props.radiusMeters,
        angleEnabled: props.sectorEnabled,
        startAngle: props.sectorStartAngle,
        endAngle: props.sectorEndAngle,
        zoneId: zoneId,
      });
      
      setLocalSectors(result.sectors);
      
      // Save to store
      await updateDrawing(zoneId, {
        isSectorized: true,
        sectors: result.sectors,
        updatedAt: new Date().toISOString(),
      });
    } catch (e) {
      console.error('Failed to sectorize zone:', e);
    } finally {
      setIsLoading(false);
    }
  };
  
  // Toggle individual sector enabled state
  const handleToggleSector = async (sectorId: string) => {
    const newSectors = localSectors.map(s =>
      s.id === sectorId ? { ...s, enabled: !s.enabled } : s
    );
    setLocalSectors(newSectors);
    
    await updateDrawing(zoneId, {
      sectors: newSectors,
      updatedAt: new Date().toISOString(),
    });
  };
  
  // Clear sectorization (back to simple circle)
  const handleClearSectorization = async () => {
    setLocalSectors([]);
    await updateDrawing(zoneId, {
      isSectorized: false,
      sectors: undefined,
      updatedAt: new Date().toISOString(),
    });
  };
  
  // Handle sector save
  const handleSaveSector = async () => {
    const result = finishSectorEditing();
    if (result) {
      await updateDrawing(zoneId, {
        sectorEnabled: true,
        sectorStartAngle: result.startAngle,
        sectorEndAngle: result.endAngle,
        updatedAt: new Date().toISOString(),
      });
    }
    onClose();
  };
  
  // Handle disable sector (back to full circle)
  const handleDisableSector = async () => {
    cancelSectorEditing();
    await updateDrawing(zoneId, {
      sectorEnabled: false,
      sectorStartAngle: undefined,
      sectorEndAngle: undefined,
      updatedAt: new Date().toISOString(),
    });
    onClose();
  };
  
  
  return (
    <div className="fixed right-4 top-20 z-40 w-80 bg-card text-card-foreground rounded-lg shadow-xl border border-border overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between p-3 border-b border-border bg-muted/50">
        <h3 className="font-semibold flex items-center gap-2">
          <PieChart className="w-4 h-4" />
          Розширена зона
        </h3>
        <button
          onClick={onClose}
          className="p-1 hover:bg-secondary rounded"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      
      {/* Tab buttons */}
      <div className="flex border-b border-border">
        <button
          onClick={() => setActiveTab('sector')}
          className={cn(
            "flex-1 p-2 text-sm flex items-center justify-center gap-1",
            activeTab === 'sector' ? "bg-primary text-primary-foreground" : "hover:bg-muted"
          )}
        >
          <PieChart className="w-3 h-3" />
          Сектор
        </button>
        <button
          onClick={() => setActiveTab('countries')}
          className={cn(
            "flex-1 p-2 text-sm flex items-center justify-center gap-1",
            activeTab === 'countries' ? "bg-primary text-primary-foreground" : "hover:bg-muted"
          )}
        >
          <Globe className="w-3 h-3" />
          Країни
        </button>
        <button
          onClick={() => setActiveTab('eraser')}
          className={cn(
            "flex-1 p-2 text-sm flex items-center justify-center gap-1",
            activeTab === 'eraser' ? "bg-primary text-primary-foreground" : "hover:bg-muted"
          )}
        >
          <Eraser className="w-3 h-3" />
          Гумка
        </button>
      </div>
      
      {/* Content */}
      <div className="p-3 space-y-3 max-h-96 overflow-y-auto">
        {/* Sector Tab */}
        {activeTab === 'sector' && sectorEditing && (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Перетягуйте маркери на карті або введіть кути вручну.
              0° = Північ, 90° = Схід.
            </p>
            
            {/* Angle inputs */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-muted-foreground">Початок (°)</label>
                <input
                  type="number"
                  min="0"
                  max="360"
                  value={Math.round(sectorEditing.startAngle)}
                  onChange={(e) => updateSectorAngles(
                    Number(e.target.value),
                    sectorEditing.endAngle
                  )}
                  className="w-full p-2 bg-secondary border border-border rounded text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Кінець (°)</label>
                <input
                  type="number"
                  min="0"
                  max="360"
                  value={Math.round(sectorEditing.endAngle)}
                  onChange={(e) => updateSectorAngles(
                    sectorEditing.startAngle,
                    Number(e.target.value)
                  )}
                  className="w-full p-2 bg-secondary border border-border rounded text-sm"
                />
              </div>
            </div>
            
            {/* Angle presets */}
            <div className="flex flex-wrap gap-1">
              <button
                onClick={() => updateSectorAngles(0, 90)}
                className="px-2 py-1 text-xs bg-secondary rounded hover:bg-muted"
              >
                Пн-Сх
              </button>
              <button
                onClick={() => updateSectorAngles(90, 180)}
                className="px-2 py-1 text-xs bg-secondary rounded hover:bg-muted"
              >
                Сх-Пд
              </button>
              <button
                onClick={() => updateSectorAngles(180, 270)}
                className="px-2 py-1 text-xs bg-secondary rounded hover:bg-muted"
              >
                Пд-Зх
              </button>
              <button
                onClick={() => updateSectorAngles(270, 360)}
                className="px-2 py-1 text-xs bg-secondary rounded hover:bg-muted"
              >
                Зх-Пн
              </button>
              <button
                onClick={() => updateSectorAngles(0, 180)}
                className="px-2 py-1 text-xs bg-secondary rounded hover:bg-muted"
              >
                Пн 180°
              </button>
              <button
                onClick={() => updateSectorAngles(45, 135)}
                className="px-2 py-1 text-xs bg-secondary rounded hover:bg-muted"
              >
                Сх 90°
              </button>
            </div>
            
            {/* Actions */}
            <div className="flex gap-2 pt-2">
              <button
                onClick={handleDisableSector}
                className="flex-1 p-2 text-sm bg-secondary hover:bg-muted rounded flex items-center justify-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                Повне коло
              </button>
              <button
                onClick={handleSaveSector}
                className="flex-1 p-2 text-sm bg-primary text-primary-foreground hover:bg-primary/90 rounded flex items-center justify-center gap-1"
              >
                <Check className="w-3 h-3" />
                Зберегти
              </button>
            </div>
          </div>
        )}
        
        {/* Countries Tab */}
        {activeTab === 'countries' && (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Розбийте зону по кордонах країн. Кожен фрагмент можна вмикати/вимикати окремо.
            </p>
            
            {/* Sectorize button - if not yet sectorized */}
            {!props.isSectorized && (
              <button
                onClick={handleSectorize}
                disabled={isLoading}
                className="w-full p-3 bg-primary text-primary-foreground rounded flex items-center justify-center gap-2 hover:bg-primary/90 disabled:opacity-50"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Розбиття...
                  </>
                ) : (
                  <>
                    <Globe className="w-4 h-4" />
                    Розбити по кордонах країн
                  </>
                )}
              </button>
            )}
            
            {/* Sector list - if sectorized */}
            {props.isSectorized && localSectors.length > 0 && (
              <>
                <div className="space-y-1 max-h-48 overflow-y-auto">
                  {localSectors.map((sector) => (
                    <button
                      key={sector.id}
                      onClick={() => handleToggleSector(sector.id)}
                      className={cn(
                        "w-full p-2 text-sm rounded flex items-center justify-between transition-colors",
                        sector.enabled
                          ? "bg-green-500/20 border border-green-500/50 text-green-700 dark:text-green-300"
                          : "bg-muted border border-border text-muted-foreground line-through opacity-60"
                      )}
                    >
                      <span className="flex items-center gap-2">
                        <span className="text-lg">{getCountryFlag(sector.countryCode)}</span>
                        {sector.countryName}
                      </span>
                      <span className="text-xs opacity-70">
                        {sector.countryCode}
                      </span>
                    </button>
                  ))}
                </div>
                
                <div className="text-xs text-muted-foreground">
                  Активних: {localSectors.filter(s => s.enabled).length} / {localSectors.length}
                </div>
                
                {/* Actions */}
                <div className="flex gap-2 pt-2">
                  <button
                    onClick={handleClearSectorization}
                    className="flex-1 p-2 text-sm bg-secondary hover:bg-muted rounded flex items-center justify-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    Скинути
                  </button>
                  <button
                    onClick={handleSectorize}
                    disabled={isLoading}
                    className="flex-1 p-2 text-sm bg-primary text-primary-foreground hover:bg-primary/90 rounded flex items-center justify-center gap-1 disabled:opacity-50"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Оновити
                  </button>
                </div>
              </>
            )}
            
            {props.isSectorized && localSectors.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-4">
                Зона не перетинає жодної країни
              </p>
            )}
          </div>
        )}
        
        {/* Eraser Tab */}
        {activeTab === 'eraser' && (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Гумка видаляє частини зони без знищення всього об'єкта.
              Всі операції можна скасувати.
            </p>
            
            {/* Brush size */}
            <div>
              <label className="text-xs text-muted-foreground flex items-center justify-between">
                <span>Розмір пензля</span>
                <span>{(eraser.brushRadius / 1000).toFixed(1)} км</span>
              </label>
              <input
                type="range"
                min="100"
                max="50000"
                step="100"
                value={eraser.brushRadius}
                onChange={(e) => setEraserBrushRadius(Number(e.target.value))}
                className="w-full"
              />
            </div>
            
            {/* Eraser toggle */}
            <button
              onClick={() => setEraserActive(!eraser.isActive)}
              className={cn(
                "w-full p-3 rounded flex items-center justify-center gap-2",
                eraser.isActive
                  ? "bg-red-500 text-white"
                  : "bg-secondary hover:bg-muted"
              )}
            >
              <Eraser className="w-4 h-4" />
              {eraser.isActive ? "Гумка активна" : "Активувати гумку"}
            </button>
            
            {eraser.isActive && (
              <p className="text-xs text-center text-muted-foreground">
                Малюйте на карті щоб видалити частини зони
              </p>
            )}
            
            {/* Subtractions list */}
            {props.subtractions && props.subtractions.length > 0 && (
              <div className="space-y-1">
                <div className="text-xs text-muted-foreground">
                  Видалені частини: {props.subtractions.length}
                </div>
                <button
                  onClick={async () => {
                    await updateDrawing(zoneId, {
                      subtractions: [],
                      updatedAt: new Date().toISOString(),
                    });
                  }}
                  className="w-full p-2 text-sm bg-secondary hover:bg-muted rounded flex items-center justify-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  Відновити всі частини
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      
      {/* Footer info */}
      <div className="p-2 border-t border-border bg-muted/30 text-xs text-muted-foreground">
        Зона: {props.label || zone.id.substring(0, 8)}
        {props.radiusMeters && (
          <span className="ml-2">
            R: {(props.radiusMeters / 1000).toFixed(1)} км
          </span>
        )}
      </div>
    </div>
  );
}
