import { 
  Pentagon, 
  Minus, 
  MapPin, 
  Pencil,
  MousePointer,
  Eraser,
  Undo2,
  Redo2,
  Download,
  Upload,
  Settings,
  Image,
  FileJson,
  PanelLeftClose,
  PanelLeft,
  Map,
  Satellite,
  Layers,
  PaintBucket,
  MoveRight,
  MoveLeft,
  Swords,
  Shield,
  Truck,
  Circle,
  CircleDot,
  Bomb,
  ArrowBigRight,
  Radiation,
  Globe
} from 'lucide-react';
import { useDrawingStore } from '../../store/drawingStore';
import { useAppStore } from '../../store/appStore';
import { useMapStore } from '../../store/mapStore';
import { cn } from '../../lib/utils';
import { useState } from 'react';
import { ExportDialog } from '../ExportDialog';
import { useTranslatedConfig } from '../../i18n/useTranslatedConfig';
import { useI18n } from '../../i18n';

export function TopToolbar() {
  const { 
    drawMode, 
    setDrawMode, 
    currentColor, 
    setCurrentColor,
    currentOpacity,
    setCurrentOpacity,
    currentDrawingType,
    setCurrentDrawingType,
    currentFaction,
    setCurrentFaction,
    currentMarkerIcon,
    setCurrentMarkerIcon,
    currentMarkerSize,
    setCurrentMarkerSize,
    undo,
    redo,
    undoStack,
    redoStack
  } = useDrawingStore();
  
  const { leftPanelOpen, setLeftPanelOpen, setCommandPaletteOpen } = useAppStore();
  const { baseLayerStyle, setBaseLayerStyle } = useMapStore();
  const { t, language, factions, drawingTypeConfig, markerIcons } = useTranslatedConfig();
  const { setLanguage } = useI18n();
  
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showStyleMenu, setShowStyleMenu] = useState(false);
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [showLangMenu, setShowLangMenu] = useState(false);

  const handleExportPNG = () => {
    setShowExportMenu(false);
    setShowExportDialog(true);
  };

  const handleExportGeoJSON = async () => {
    setShowExportMenu(false);
    if (window.electronAPI?.export?.geojson) {
      await window.electronAPI.export.geojson();
    } else {
      const data = localStorage.getItem('strategic-map-drawings') || '[]';
      const blob = new Blob([JSON.stringify({ type: 'FeatureCollection', features: JSON.parse(data) }, null, 2)], { type: 'application/json' });
      const link = document.createElement('a');
      link.download = `strategic-map-${new Date().toISOString().split('T')[0]}.geojson`;
      link.href = URL.createObjectURL(blob);
      link.click();
    }
  };

  const handleImportGeoJSON = async () => {
    if (window.electronAPI?.import?.geojson) {
      const result = await window.electronAPI.import.geojson();
      if (result) {
        useDrawingStore.getState().loadDrawings();
      }
    } else {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.geojson,.json';
      input.onchange = async (e) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (file) {
          const text = await file.text();
          const geojson = JSON.parse(text);
          if (geojson.features) {
            localStorage.setItem('strategic-map-drawings', JSON.stringify(geojson.features));
            useDrawingStore.getState().loadDrawings();
          }
        }
      };
      input.click();
    }
  };

  const tools = [
    { id: 'simple_select', icon: MousePointer, label: t.toolbar.select },
    { id: 'eraser', icon: Eraser, label: t.toolbar.eraser },
    { id: 'draw_polygon', icon: Pentagon, label: t.toolbar.polygon },
    { id: 'draw_line_string', icon: Minus, label: t.toolbar.line },
    { id: 'draw_point', icon: MapPin, label: t.toolbar.marker },
    { id: 'freehand', icon: Pencil, label: t.toolbar.freehand },
    { id: 'fill', icon: PaintBucket, label: t.toolbar.fill },
    { id: 'arrow', icon: MoveRight, label: t.drawingTypes.arrow },
    { id: 'attack', icon: Swords, label: t.drawingTypes.attack },
    { id: 'defense', icon: Shield, label: t.drawingTypes.defense },
    { id: 'retreat', icon: MoveLeft, label: t.drawingTypes.retreat },
    { id: 'support', icon: Truck, label: t.drawingTypes.support },
    { id: 'encirclement', icon: Circle, label: t.drawingTypes.encirclement },
    { id: 'bombardment', icon: Bomb, label: t.drawingTypes.bombardment },
    { id: 'attack_arrow', icon: ArrowBigRight, label: t.toolbar.attackArrow },
    { id: 'retreat_arrow', icon: MoveLeft, label: t.toolbar.retreatArrow },
    { id: 'circle_zone', icon: CircleDot, label: t.toolbar.circleZone },
  ] as const;
  
  const rightTools = [
    { id: 'nuclear_zone', icon: Radiation, label: t.toolbar.nuclear },
  ] as const;

  return (
    <div className="h-12 bg-card border-b border-border flex items-center px-2 gap-2">
      <button
        onClick={() => setLeftPanelOpen(!leftPanelOpen)}
        className="p-2 rounded hover:bg-secondary transition-colors"
        title={leftPanelOpen ? 'Hide panel' : 'Show panel'}
      >
        {leftPanelOpen ? (
          <PanelLeftClose className="w-4 h-4" />
        ) : (
          <PanelLeft className="w-4 h-4" />
        )}
      </button>

      <div className="w-px h-6 bg-border" />

      <div className="drawing-toolbar">
        {tools.map((tool) => (
          <button
            key={tool.id}
            onClick={() => setDrawMode(drawMode === tool.id ? null : tool.id)}
            className={cn(drawMode === tool.id && 'active')}
            title={tool.label}
          >
            <tool.icon className="w-4 h-4" />
          </button>
        ))}
      </div>

      <div className="w-px h-6 bg-border" />

      <select
        value={currentDrawingType}
        onChange={(e) => setCurrentDrawingType(e.target.value as typeof currentDrawingType)}
        className="h-8 px-2 bg-secondary border border-border rounded text-sm"
      >
        {Object.entries(drawingTypeConfig).map(([type, config]) => (
          <option key={type} value={type}>{config.label}</option>
        ))}
      </select>

      <select
        value={currentFaction}
        onChange={(e) => {
          setCurrentFaction(e.target.value);
          const faction = factions.find(f => f.id === e.target.value);
          if (faction) setCurrentColor(faction.color);
        }}
        className="h-8 px-2 bg-secondary border border-border rounded text-sm"
      >
        {factions.map((faction) => (
          <option key={faction.id} value={faction.id}>{faction.name}</option>
        ))}
      </select>

      {(currentDrawingType === 'marker' || drawMode === 'draw_point') && (
        <div className="flex items-center gap-2">
          <select
            value={currentMarkerIcon}
            onChange={(e) => setCurrentMarkerIcon(e.target.value as typeof currentMarkerIcon)}
            className="h-8 px-2 bg-secondary border border-border rounded text-sm"
            title="Тип маркера"
          >
            {markerIcons.map((icon) => (
              <option key={icon.id} value={icon.id}>
                {icon.emoji} {icon.label}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1">
            <span className="text-xs text-muted-foreground">{language === 'uk' ? 'Розмір:' : 'Size:'}</span>
            <input
              type="range"
              min="0.5"
              max="2"
              step="0.1"
              value={currentMarkerSize}
              onChange={(e) => setCurrentMarkerSize(parseFloat(e.target.value))}
              className="w-16"
              title={`Розмір: ${Math.round(currentMarkerSize * 100)}%`}
            />
            <span className="text-xs w-8">{Math.round(currentMarkerSize * 100)}%</span>
          </div>
        </div>
      )}

      <div className="flex items-center gap-1">
        <input
          type="color"
          value={currentColor}
          onChange={(e) => setCurrentColor(e.target.value)}
          className="w-8 h-8 rounded border border-border cursor-pointer"
          title="Color"
        />
        <input
          type="range"
          min="0.1"
          max="1"
          step="0.1"
          value={currentOpacity}
          onChange={(e) => setCurrentOpacity(parseFloat(e.target.value))}
          className="w-16"
          title={`Opacity: ${Math.round(currentOpacity * 100)}%`}
        />
      </div>

      <div className="w-px h-6 bg-border" />

      <div className="flex gap-1">
        <button
          onClick={() => undo()}
          disabled={undoStack.length === 0}
          className="p-2 rounded hover:bg-secondary transition-colors disabled:opacity-50"
          title={`${t.toolbar.undo} (Ctrl+Z)`}
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          onClick={() => redo()}
          disabled={redoStack.length === 0}
          className="p-2 rounded hover:bg-secondary transition-colors disabled:opacity-50"
          title={`${t.toolbar.redo} (Ctrl+Shift+Z)`}
        >
          <Redo2 className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1" />
      
      <div className="drawing-toolbar">
        {rightTools.map((tool) => (
          <button
            key={tool.id}
            onClick={() => setDrawMode(drawMode === tool.id ? null : tool.id)}
            className={cn(drawMode === tool.id && 'active')}
            title={tool.label}
          >
            <tool.icon className="w-4 h-4" />
          </button>
        ))}
      </div>
      
      <div className="w-px h-6 bg-border" />

      <div className="relative">
        <button
          onClick={() => setShowStyleMenu(!showStyleMenu)}
          className="p-2 rounded hover:bg-secondary transition-colors flex items-center gap-1"
          title={language === 'uk' ? 'Стиль карти' : 'Map style'}
        >
          <Layers className="w-4 h-4" />
        </button>
        {showStyleMenu && (
          <div className="absolute right-0 top-full mt-1 bg-card border border-border rounded-lg shadow-lg py-1 z-50 min-w-32">
            <button
              onClick={() => { setBaseLayerStyle('satellite'); setShowStyleMenu(false); }}
              className={cn(
                'w-full px-3 py-2 text-left text-sm hover:bg-secondary flex items-center gap-2',
                baseLayerStyle === 'satellite' && 'bg-secondary'
              )}
            >
              <Satellite className="w-4 h-4" /> {t.toolbar.satellite}
            </button>
            <button
              onClick={() => { setBaseLayerStyle('hybrid'); setShowStyleMenu(false); }}
              className={cn(
                'w-full px-3 py-2 text-left text-sm hover:bg-secondary flex items-center gap-2',
                baseLayerStyle === 'hybrid' && 'bg-secondary'
              )}
            >
              <Layers className="w-4 h-4" /> {t.toolbar.hybrid}
            </button>
            <button
              onClick={() => { setBaseLayerStyle('streets'); setShowStyleMenu(false); }}
              className={cn(
                'w-full px-3 py-2 text-left text-sm hover:bg-secondary flex items-center gap-2',
                baseLayerStyle === 'streets' && 'bg-secondary'
              )}
            >
              <Map className="w-4 h-4" /> {t.toolbar.streets}
            </button>
          </div>
        )}
      </div>

      <div className="relative">
        <button
          onClick={() => setShowExportMenu(!showExportMenu)}
          className="p-2 rounded hover:bg-secondary transition-colors"
          title={`${t.toolbar.export}/${t.toolbar.import}`}
        >
          <Download className="w-4 h-4" />
        </button>
        {showExportMenu && (
          <div className="absolute right-0 top-full mt-1 bg-card border border-border rounded-lg shadow-lg py-1 z-50 min-w-40">
            <button
              onClick={handleExportPNG}
              className="w-full px-3 py-2 text-left text-sm hover:bg-secondary flex items-center gap-2"
            >
              <Image className="w-4 h-4" /> {t.toolbar.exportPng}
            </button>
            <button
              onClick={handleExportGeoJSON}
              className="w-full px-3 py-2 text-left text-sm hover:bg-secondary flex items-center gap-2"
            >
              <FileJson className="w-4 h-4" /> {t.toolbar.exportGeoJson}
            </button>
            <div className="border-t border-border my-1" />
            <button
              onClick={handleImportGeoJSON}
              className="w-full px-3 py-2 text-left text-sm hover:bg-secondary flex items-center gap-2"
            >
              <Upload className="w-4 h-4" /> {t.toolbar.importGeoJson}
            </button>
          </div>
        )}
      </div>

      <button
        onClick={() => setCommandPaletteOpen(true)}
        className="px-2 py-1 rounded bg-secondary hover:bg-secondary/80 transition-colors text-xs text-muted-foreground"
        title="Command palette (Ctrl+K)"
      >
        ⌘K
      </button>

      <div className="relative">
        <button
          onClick={() => setShowLangMenu(!showLangMenu)}
          className="p-2 rounded hover:bg-secondary transition-colors flex items-center gap-1"
          title={t.common.language}
        >
          <Globe className="w-4 h-4" />
          <span className="text-xs">{language.toUpperCase()}</span>
        </button>
        {showLangMenu && (
          <div className="absolute right-0 top-full mt-1 bg-card border border-border rounded-lg shadow-lg py-1 z-50 min-w-24">
            <button
              onClick={() => { setLanguage('uk'); setShowLangMenu(false); }}
              className={cn(
                'w-full px-3 py-2 text-left text-sm hover:bg-secondary',
                language === 'uk' && 'bg-secondary'
              )}
            >
              🇺🇦 Українська
            </button>
            <button
              onClick={() => { setLanguage('en'); setShowLangMenu(false); }}
              className={cn(
                'w-full px-3 py-2 text-left text-sm hover:bg-secondary',
                language === 'en' && 'bg-secondary'
              )}
            >
              🇬🇧 English
            </button>
          </div>
        )}
      </div>

      <button
        onClick={() => {}}
        className="p-2 rounded hover:bg-secondary transition-colors"
        title={t.toolbar.settings}
      >
        <Settings className="w-4 h-4" />
      </button>

      <ExportDialog 
        isOpen={showExportDialog} 
        onClose={() => setShowExportDialog(false)} 
      />
    </div>
  );
}
