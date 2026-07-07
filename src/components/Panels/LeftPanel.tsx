import { useState } from 'react';
import { 
  Layers, 
  MapPin, 
  Minus, 
  Circle, 
  CircleDot,
  StickyNote, 
  Pencil,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  ChevronRight,
  ChevronDown,
  Filter,
  Mountain,
  PaintBucket,
  MoveRight,
  MoveLeft,
  Swords,
  Shield,
  Truck,
  Bomb,
  ArrowBigRight,
  Radiation
} from 'lucide-react';
import { useDrawingStore } from '../../store/drawingStore';
import { useAppStore } from '../../store/appStore';
import { useMapStore } from '../../store/mapStore';
import { useTranslatedConfig } from '../../i18n/useTranslatedConfig';
import type { DrawingFeature } from '../../types';
import { cn } from '../../lib/utils';
import { TerrainPanel } from './TerrainPanel';

const TYPE_ICONS = {
  occupation: MapPin,
  frontline: Minus,
  buffer: Circle,
  marker: MapPin,
  note: StickyNote,
  freehand: Pencil,
  fill: PaintBucket,
  arrow: MoveRight,
  attack: Swords,
  defense: Shield,
  retreat: MoveLeft,
  support: Truck,
  encirclement: Circle,
  bombardment: Bomb,
  attack_arrow: ArrowBigRight,
  retreat_arrow: MoveLeft,
  nuclear_zone: Radiation,
  circle_zone: CircleDot,
};

export function LeftPanel() {
  const { leftPanelOpen, activeTab, setActiveTab } = useAppStore();
  const { features, visibleTypes, toggleTypeVisibility } = useDrawingStore();
  const { setSelectedFeatureId, selectedFeatureId, flyTo } = useMapStore();
  const { t, drawingTypeConfig, factions } = useTranslatedConfig();
  
  const [expandedTypes, setExpandedTypes] = useState<Set<string>>(new Set(['occupation', 'frontline']));

  if (!leftPanelOpen) return null;

  const groupedFeatures = features.reduce((acc, feature) => {
    const type = feature.properties.drawingType;
    if (!acc[type]) acc[type] = [];
    acc[type].push(feature);
    return acc;
  }, {} as Record<string, DrawingFeature[]>);

  const toggleExpanded = (type: string) => {
    const newSet = new Set(expandedTypes);
    if (newSet.has(type)) {
      newSet.delete(type);
    } else {
      newSet.add(type);
    }
    setExpandedTypes(newSet);
  };

  const handleFeatureClick = (feature: DrawingFeature) => {
    setSelectedFeatureId(feature.id);
    
    if (feature.geometry.type === 'Point') {
      const coords = feature.geometry.coordinates as [number, number];
      flyTo({ center: coords, zoom: 12 });
    } else if (feature.geometry.type === 'Polygon' || feature.geometry.type === 'MultiPolygon' || feature.geometry.type === 'LineString') {
      let coords: number[][];
      if (feature.geometry.type === 'Polygon') {
        coords = (feature.geometry.coordinates as number[][][])[0];
      } else if (feature.geometry.type === 'MultiPolygon') {
        coords = (feature.geometry.coordinates as number[][][][])[0][0];
      } else {
        coords = feature.geometry.coordinates as number[][];
      }
      
      const center = coords.reduce(
        (acc, coord) => [acc[0] + coord[0], acc[1] + coord[1]],
        [0, 0]
      ).map(v => v / coords.length) as [number, number];
      
      flyTo({ center, zoom: 10 });
    }
  };

  return (
    <div className="w-72 bg-card border-r border-border flex flex-col panel-slide-in">
      <div className="flex border-b border-border">
        <button
          onClick={() => setActiveTab('layers')}
          className={cn(
            'flex-1 px-4 py-2 text-sm font-medium transition-colors',
            activeTab === 'layers' 
              ? 'text-primary border-b-2 border-primary' 
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          <Layers className="w-4 h-4 inline-block mr-1" />
          {t.panels.layers}
        </button>
        <button
          onClick={() => setActiveTab('legend')}
          className={cn(
            'flex-1 px-4 py-2 text-sm font-medium transition-colors',
            activeTab === 'legend' 
              ? 'text-primary border-b-2 border-primary' 
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          {t.panels.legend}
        </button>
        <button
          onClick={() => setActiveTab('filters')}
          className={cn(
            'flex-1 px-4 py-2 text-sm font-medium transition-colors',
            activeTab === 'filters' 
              ? 'text-primary border-b-2 border-primary' 
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          <Filter className="w-4 h-4 inline-block mr-1" />
          {t.panels.filters}
        </button>
        <button
          onClick={() => setActiveTab('terrain')}
          className={cn(
            'flex-1 px-4 py-2 text-sm font-medium transition-colors',
            activeTab === 'terrain' 
              ? 'text-primary border-b-2 border-primary' 
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          <Mountain className="w-4 h-4 inline-block mr-1" />
          3D
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2">
        {activeTab === 'layers' && (
          <div className="space-y-1">
            {Object.entries(drawingTypeConfig).map(([type, config]) => {
              const Icon = TYPE_ICONS[type as keyof typeof TYPE_ICONS];
              const typeFeatures = groupedFeatures[type] || [];
              const isExpanded = expandedTypes.has(type);
              const isVisible = visibleTypes.has(type as DrawingFeature['properties']['drawingType']);

              return (
                <div key={type} className="rounded-lg overflow-hidden">
                  <div 
                    className="flex items-center gap-2 p-2 hover:bg-secondary/50 cursor-pointer"
                    onClick={() => toggleExpanded(type)}
                  >
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleTypeVisibility(type as DrawingFeature['properties']['drawingType']);
                      }}
                      className="p-1 hover:bg-secondary rounded"
                    >
                      {isVisible ? (
                        <Eye className="w-4 h-4 text-muted-foreground" />
                      ) : (
                        <EyeOff className="w-4 h-4 text-muted-foreground" />
                      )}
                    </button>
                    
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-muted-foreground" />
                    )}
                    
                    <Icon className="w-4 h-4" style={{ color: config.defaultColor }} />
                    <span className="flex-1 text-sm font-medium">{config.label}</span>
                    <span className="text-xs text-muted-foreground bg-secondary px-1.5 py-0.5 rounded">
                      {typeFeatures.length}
                    </span>
                  </div>

                  {isExpanded && typeFeatures.length > 0 && (
                    <div className="ml-6 border-l border-border">
                      {typeFeatures.map((feature) => (
                        <div
                          key={feature.id}
                          onClick={() => handleFeatureClick(feature)}
                          className={cn(
                            'layer-item ml-2',
                            selectedFeatureId === feature.id && 'selected'
                          )}
                        >
                          <div
                            className="w-3 h-3 rounded-sm"
                            style={{ backgroundColor: feature.properties.color }}
                          />
                          <span className="flex-1 text-sm truncate">
                            {feature.properties.note || feature.properties.faction || feature.id.slice(0, 8)}
                          </span>
                          {feature.properties.locked && (
                            <Lock className="w-3 h-3 text-muted-foreground" />
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {activeTab === 'legend' && (
          <div className="space-y-4 p-2">
            <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
              {t.panels.type}
            </h3>
            {Object.entries(drawingTypeConfig).map(([type, config]) => {
              const Icon = TYPE_ICONS[type as keyof typeof TYPE_ICONS];
              return (
                <div key={type} className="flex items-center gap-3">
                  <div
                    className="w-6 h-6 rounded flex items-center justify-center"
                    style={{ backgroundColor: config.defaultColor, opacity: config.defaultOpacity }}
                  >
                    <Icon className="w-4 h-4 text-white" />
                  </div>
                  <span className="text-sm">{config.label}</span>
                </div>
              );
            })}

            <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mt-6">
              {t.panels.faction}
            </h3>
            {factions.map((faction) => (
              <div key={faction.id} className="flex items-center gap-3">
                <div
                  className="w-6 h-6 rounded"
                  style={{ backgroundColor: faction.color }}
                />
                <span className="text-sm">{faction.name}</span>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'filters' && (
          <div className="space-y-4 p-2">
            <div>
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                {t.panels.type}
              </h3>
              {Object.entries(drawingTypeConfig).map(([type, config]) => {
                const isVisible = visibleTypes.has(type as DrawingFeature['properties']['drawingType']);
                return (
                  <label key={type} className="flex items-center gap-2 p-2 hover:bg-secondary/50 rounded cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isVisible}
                      onChange={() => toggleTypeVisibility(type as DrawingFeature['properties']['drawingType'])}
                      className="rounded border-border"
                    />
                    <span className="text-sm">{config.label}</span>
                  </label>
                );
              })}
            </div>

            <div>
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                {t.panels.faction}
              </h3>
              {factions.map((faction) => (
                <label key={faction.id} className="flex items-center gap-2 p-2 hover:bg-secondary/50 rounded cursor-pointer">
                  <input
                    type="checkbox"
                    defaultChecked
                    className="rounded border-border"
                  />
                  <div
                    className="w-3 h-3 rounded"
                    style={{ backgroundColor: faction.color }}
                  />
                  <span className="text-sm">{faction.name}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'terrain' && (
          <TerrainPanel />
        )}
      </div>

      <div className="border-t border-border p-3 text-xs text-muted-foreground">
        <div className="flex justify-between">
          <span>{t.statusBar.features}:</span>
          <span className="font-medium">{features.length}</span>
        </div>
      </div>
    </div>
  );
}
