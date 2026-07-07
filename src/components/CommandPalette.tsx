import { useState, useEffect, useRef } from 'react';
import { 
  Search, 
  Pentagon, 
  Minus, 
  MapPin, 
  Pencil, 
  Download, 
  Upload, 
  Undo2, 
  Redo2,
  Settings,
  Layers,
  Trash2,
  Eye,
  EyeOff
} from 'lucide-react';
import { useAppStore } from '../store/appStore';
import { useDrawingStore } from '../store/drawingStore';
import { useMapStore } from '../store/mapStore';

interface Command {
  id: string;
  label: string;
  shortcut?: string;
  icon: React.ComponentType<{ className?: string }>;
  action: () => void;
  category: string;
}

export function CommandPalette() {
  const { setCommandPaletteOpen } = useAppStore();
  const { setDrawMode, undo, redo, loadDrawings } = useDrawingStore();
  const { setBaseLayerStyle } = useMapStore();
  
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const commands: Command[] = [
    { id: 'draw-polygon', label: 'Draw Polygon', icon: Pentagon, action: () => { setDrawMode('draw_polygon'); setCommandPaletteOpen(false); }, category: 'Drawing' },
    { id: 'draw-line', label: 'Draw Line', icon: Minus, action: () => { setDrawMode('draw_line_string'); setCommandPaletteOpen(false); }, category: 'Drawing' },
    { id: 'draw-marker', label: 'Draw Marker', icon: MapPin, action: () => { setDrawMode('draw_point'); setCommandPaletteOpen(false); }, category: 'Drawing' },
    { id: 'draw-freehand', label: 'Freehand Draw', icon: Pencil, action: () => { setDrawMode('freehand'); setCommandPaletteOpen(false); }, category: 'Drawing' },
    
    { id: 'undo', label: 'Undo', shortcut: 'Ctrl+Z', icon: Undo2, action: () => { undo(); setCommandPaletteOpen(false); }, category: 'Edit' },
    { id: 'redo', label: 'Redo', shortcut: 'Ctrl+Shift+Z', icon: Redo2, action: () => { redo(); setCommandPaletteOpen(false); }, category: 'Edit' },
    
    { 
      id: 'export-png', 
      label: 'Export PNG', 
      icon: Download, 
      action: async () => { 
        const mapCanvas = document.querySelector('.maplibregl-canvas') as HTMLCanvasElement;
        if (mapCanvas) {
          const dataUrl = mapCanvas.toDataURL('image/png');
          if (window.electronAPI?.export?.png) {
            await window.electronAPI.export.png(dataUrl);
          } else {
            const link = document.createElement('a');
            link.download = `strategic-map-${new Date().toISOString().split('T')[0]}.png`;
            link.href = dataUrl;
            link.click();
          }
        }
        setCommandPaletteOpen(false); 
      }, 
      category: 'Export' 
    },
    { 
      id: 'export-geojson', 
      label: 'Export GeoJSON', 
      icon: Download, 
      action: async () => { 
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
        setCommandPaletteOpen(false); 
      }, 
      category: 'Export' 
    },
    { 
      id: 'import-geojson', 
      label: 'Import GeoJSON', 
      icon: Upload, 
      action: async () => { 
        if (window.electronAPI?.import?.geojson) {
          await window.electronAPI.import.geojson();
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
              }
            }
          };
          input.click();
        }
        loadDrawings();
        setCommandPaletteOpen(false); 
      }, 
      category: 'Import' 
    },
    
    { id: 'style-satellite', label: 'Satellite View', icon: Layers, action: () => { setBaseLayerStyle('satellite'); setCommandPaletteOpen(false); }, category: 'View' },
    { id: 'style-hybrid', label: 'Hybrid View', icon: Layers, action: () => { setBaseLayerStyle('hybrid'); setCommandPaletteOpen(false); }, category: 'View' },
    { id: 'style-streets', label: 'Streets View', icon: Layers, action: () => { setBaseLayerStyle('streets'); setCommandPaletteOpen(false); }, category: 'View' },
  ];

  const filteredCommands = query
    ? commands.filter(cmd => 
        cmd.label.toLowerCase().includes(query.toLowerCase()) ||
        cmd.category.toLowerCase().includes(query.toLowerCase())
      )
    : commands;

  const groupedCommands = filteredCommands.reduce((acc, cmd) => {
    if (!acc[cmd.category]) acc[cmd.category] = [];
    acc[cmd.category].push(cmd);
    return acc;
  }, {} as Record<string, Command[]>);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCommandPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setCommandPaletteOpen]);

  return (
    <>
      <div 
        className="command-palette-backdrop"
        onClick={() => setCommandPaletteOpen(false)}
      />
      
      <div className="command-palette">
        <div className="flex items-center gap-2 p-3 border-b border-border">
          <Search className="w-4 h-4 text-muted-foreground" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command..."
            className="flex-1 bg-transparent outline-none text-sm"
          />
          <kbd className="px-1.5 py-0.5 text-xs bg-secondary rounded">ESC</kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {Object.entries(groupedCommands).map(([category, cmds]) => (
            <div key={category} className="mb-2">
              <div className="px-2 py-1 text-xs text-muted-foreground uppercase tracking-wide">
                {category}
              </div>
              {cmds.map((cmd) => (
                <button
                  key={cmd.id}
                  onClick={cmd.action}
                  className="w-full flex items-center gap-3 px-2 py-2 rounded hover:bg-secondary text-left transition-colors"
                >
                  <cmd.icon className="w-4 h-4 text-muted-foreground" />
                  <span className="flex-1 text-sm">{cmd.label}</span>
                  {cmd.shortcut && (
                    <kbd className="px-1.5 py-0.5 text-xs bg-secondary rounded">{cmd.shortcut}</kbd>
                  )}
                </button>
              ))}
            </div>
          ))}
          
          {filteredCommands.length === 0 && (
            <div className="text-center text-muted-foreground py-8 text-sm">
              No commands found
            </div>
          )}
        </div>
      </div>
    </>
  );
}
