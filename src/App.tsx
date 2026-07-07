import { useEffect, useState } from 'react';
import { MapContainer } from './components/Map/MapContainer';
import { LeftPanel } from './components/Panels/LeftPanel';
import { TopToolbar } from './components/Panels/TopToolbar';
import { RightInspector } from './components/Panels/RightInspector';
import { StatusBar } from './components/Panels/StatusBar';
import { CommandPalette } from './components/CommandPalette';
import { NuclearSimPanel } from './components/Panels/NuclearSimPanel';
import { NuclearTooltip } from './components/Map/NuclearTooltip';
import { SectorZonePanel } from './components/Panels/SectorZonePanel';
import { useAppStore } from './store/appStore';
import { useDrawingStore } from './store/drawingStore';
import { useMapStore } from './store/mapStore';

export default function App() {
  const { commandPaletteOpen, setCommandPaletteOpen } = useAppStore();
  const { loadDrawings, features } = useDrawingStore();
  const { selectedFeatureId } = useMapStore();
  
  const [editingSectorZoneId, setEditingSectorZoneId] = useState<string | null>(null);
  
  const selectedFeature = selectedFeatureId ? features.find(f => f.id === selectedFeatureId) : null;
  const canEditSector = selectedFeature?.properties.drawingType === 'circle_zone';

  useEffect(() => {
    loadDrawings();

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(!commandPaletteOpen);
      }
      if (e.key === 'Escape') {
        setCommandPaletteOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [commandPaletteOpen, setCommandPaletteOpen, loadDrawings]);

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-background">
      <TopToolbar />

      <div className="flex-1 flex overflow-hidden">
        <LeftPanel />

        <div className="flex-1 relative">
          <MapContainer />
        </div>

        {selectedFeatureId && <RightInspector />}
      </div>

      <StatusBar />

      {commandPaletteOpen && <CommandPalette />}
      
      <NuclearSimPanel />
      
      <NuclearTooltip />
      
      {editingSectorZoneId && (
        <SectorZonePanel 
          zoneId={editingSectorZoneId} 
          onClose={() => setEditingSectorZoneId(null)} 
        />
      )}
      
      {canEditSector && selectedFeatureId && !editingSectorZoneId && (
        <button
          onClick={() => setEditingSectorZoneId(selectedFeatureId)}
          className="fixed bottom-16 right-4 z-40 px-4 py-2 bg-primary text-primary-foreground rounded-lg shadow-lg hover:bg-primary/90 flex items-center gap-2 text-sm"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 4a2 2 0 114 0v1a1 1 0 001 1h3a1 1 0 011 1v3a1 1 0 01-1 1h-1a2 2 0 100 4h1a1 1 0 011 1v3a1 1 0 01-1 1h-3a1 1 0 01-1-1v-1a2 2 0 10-4 0v1a1 1 0 01-1 1H7a1 1 0 01-1-1v-3a1 1 0 00-1-1H4a2 2 0 110-4h1a1 1 0 001-1V7a1 1 0 011-1h3a1 1 0 001-1V4z" />
          </svg>
          Розширені налаштування зони
        </button>
      )}
    </div>
  );
}
