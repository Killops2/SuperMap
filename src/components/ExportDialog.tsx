import { useState, useEffect, useCallback } from 'react';
import { X, Download, Square, Maximize, Crosshair } from 'lucide-react';
import { useMapStore } from '../store/mapStore';
import { useDrawingStore } from '../store/drawingStore';
import * as turf from '@turf/turf';

interface ExportDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

type ExportMode = 'viewport' | 'feature' | 'custom';

export function ExportDialog({ isOpen, onClose }: ExportDialogProps) {
  const { map, fitBounds } = useMapStore();
  const { features } = useDrawingStore();
  
  const [exportMode, setExportMode] = useState<ExportMode>('viewport');
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(null);
  const [isSelectingArea, setIsSelectingArea] = useState(false);
  const [customBounds, setCustomBounds] = useState<[[number, number], [number, number]] | null>(null);
  const [filename, setFilename] = useState(`map-${new Date().toISOString().split('T')[0]}`);
  const [format, setFormat] = useState<'png' | 'jpeg'>('png');
  const [quality, setQuality] = useState(0.92);
  
  const [startPoint, setStartPoint] = useState<[number, number] | null>(null);

  const handleMapClick = useCallback((e: any) => {
    if (!isSelectingArea) return;
    
    const lngLat: [number, number] = [e.lngLat.lng, e.lngLat.lat];
    
    if (!startPoint) {
      setStartPoint(lngLat);
    } else {
      const bounds: [[number, number], [number, number]] = [
        [Math.min(startPoint[0], lngLat[0]), Math.min(startPoint[1], lngLat[1])],
        [Math.max(startPoint[0], lngLat[0]), Math.max(startPoint[1], lngLat[1])]
      ];
      setCustomBounds(bounds);
      setExportMode('custom');
      setIsSelectingArea(false);
      setStartPoint(null);
      
      try {
        if (map?.getLayer('export-selection-rect')) map.removeLayer('export-selection-rect');
        if (map?.getLayer('export-selection-outline')) map.removeLayer('export-selection-outline');
        if (map?.getSource('export-selection')) map.removeSource('export-selection');
      } catch (e) {
      }
      
      fitBounds(bounds, { padding: 50 });
    }
  }, [isSelectingArea, startPoint, map, fitBounds]);

  const handleMapMouseMove = useCallback((e: any) => {
    if (!isSelectingArea || !startPoint || !map) return;
    
    const lngLat: [number, number] = [e.lngLat.lng, e.lngLat.lat];
    
    const coordinates = [
      [startPoint[0], startPoint[1]],
      [lngLat[0], startPoint[1]],
      [lngLat[0], lngLat[1]],
      [startPoint[0], lngLat[1]],
      [startPoint[0], startPoint[1]]
    ];
    
    const source = map.getSource('export-selection') as any;
    if (source) {
      source.setData({
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: [coordinates] }
      });
    }
  }, [isSelectingArea, startPoint, map]);

  useEffect(() => {
    if (!map) return;
    
    if (isSelectingArea) {
      map.getCanvas().style.cursor = 'crosshair';
      map.on('click', handleMapClick);
      map.on('mousemove', handleMapMouseMove);
      
      if (!map.getSource('export-selection')) {
        map.addSource('export-selection', {
          type: 'geojson',
          data: { type: 'Feature', geometry: { type: 'Polygon', coordinates: [[]] }, properties: {} }
        });
        map.addLayer({
          id: 'export-selection-rect',
          type: 'fill',
          source: 'export-selection',
          paint: {
            'fill-color': '#3b82f6',
            'fill-opacity': 0.2
          }
        });
        map.addLayer({
          id: 'export-selection-outline',
          type: 'line',
          source: 'export-selection',
          paint: {
            'line-color': '#3b82f6',
            'line-width': 2,
            'line-dasharray': [2, 2]
          }
        });
      }
    } else {
      map.getCanvas().style.cursor = '';
      map.off('click', handleMapClick);
      map.off('mousemove', handleMapMouseMove);
    }
    
    return () => {
      if (map) {
        map.getCanvas().style.cursor = '';
        map.off('click', handleMapClick);
        map.off('mousemove', handleMapMouseMove);
      }
    };
  }, [map, isSelectingArea, handleMapClick, handleMapMouseMove]);

  useEffect(() => {
    return () => {
      if (map) {
        if (map.getLayer('export-selection-rect')) map.removeLayer('export-selection-rect');
        if (map.getLayer('export-selection-outline')) map.removeLayer('export-selection-outline');
        if (map.getSource('export-selection')) map.removeSource('export-selection');
      }
    };
  }, [map]);

  if (!isOpen && !isSelectingArea) return null;

  const polygonFeatures = features.filter(f => 
    f.geometry.type === 'Polygon' || f.geometry.type === 'MultiPolygon'
  );

  const cleanupSelectionLayers = () => {
    if (!map) return;
    try {
      if (map.getLayer('export-selection-rect')) map.removeLayer('export-selection-rect');
      if (map.getLayer('export-selection-outline')) map.removeLayer('export-selection-outline');
      if (map.getSource('export-selection')) map.removeSource('export-selection');
    } catch (e) {
    }
  };

  const handleExport = async () => {
    if (!map) return;

    cleanupSelectionLayers();
    await new Promise(resolve => setTimeout(resolve, 300));

    let exportBounds: [[number, number], [number, number]] | null = null;

    if (exportMode === 'feature' && selectedFeatureId) {
      const feature = features.find(f => f.id === selectedFeatureId);
      if (feature) {
        const bbox = turf.bbox(feature);
        exportBounds = [[bbox[0], bbox[1]], [bbox[2], bbox[3]]];
      }
    } else if (exportMode === 'custom' && customBounds) {
      exportBounds = customBounds;
    }

    if (exportBounds) {
      fitBounds(exportBounds, { padding: 0 });
      await new Promise(resolve => setTimeout(resolve, 1500));
    }

    const mapCanvas = map.getCanvas();
    if (!mapCanvas) {
      alert('Не вдалося отримати canvas карти');
      return;
    }

    const pixelRatio = window.devicePixelRatio || 1;
    let exportCanvas: HTMLCanvasElement;
    let ctx: CanvasRenderingContext2D | null;

    if (exportBounds) {
      const sw = map.project([exportBounds[0][0], exportBounds[0][1]]);
      const ne = map.project([exportBounds[1][0], exportBounds[1][1]]);
      
      const cropX = Math.min(sw.x, ne.x) * pixelRatio;
      const cropY = Math.min(sw.y, ne.y) * pixelRatio;
      const cropWidth = Math.abs(ne.x - sw.x) * pixelRatio;
      const cropHeight = Math.abs(ne.y - sw.y) * pixelRatio;

      exportCanvas = document.createElement('canvas');
      exportCanvas.width = cropWidth;
      exportCanvas.height = cropHeight;
      ctx = exportCanvas.getContext('2d');
      if (!ctx) return;

      ctx.drawImage(
        mapCanvas, 
        cropX, cropY, cropWidth, cropHeight,
        0, 0, cropWidth, cropHeight
      );
    } else {
      exportCanvas = document.createElement('canvas');
      exportCanvas.width = mapCanvas.width;
      exportCanvas.height = mapCanvas.height;
      ctx = exportCanvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(mapCanvas, 0, 0);
    }

    const fontSize = 14 * pixelRatio;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(10, exportCanvas.height - 35 * pixelRatio, 220 * pixelRatio, 25 * pixelRatio);
    ctx.fillStyle = '#ffffff';
    ctx.font = `${fontSize}px sans-serif`;
    ctx.fillText(`Експорт: ${new Date().toLocaleDateString('uk-UA')}`, 15, exportCanvas.height - 15 * pixelRatio);

    const mimeType = format === 'png' ? 'image/png' : 'image/jpeg';
    const dataUrl = exportCanvas.toDataURL(mimeType, quality);
    
    const link = document.createElement('a');
    link.download = `${filename}.${format}`;
    link.href = dataUrl;
    link.click();

    onClose();
  };

  if (isSelectingArea) {
    return (
      <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-card border border-primary rounded-lg shadow-xl px-6 py-4">
        <div className="text-center">
          <Crosshair className="w-8 h-8 mx-auto mb-2 text-primary" />
          <p className="font-medium mb-1">
            {!startPoint ? 'Клікніть на початкову точку області' : 'Клікніть на кінцеву точку'}
          </p>
          <p className="text-sm text-muted-foreground mb-3">
            {!startPoint ? 'Виберіть лівий верхній кут' : 'Виберіть правий нижній кут'}
          </p>
          <button
            onClick={() => {
              setIsSelectingArea(false);
              setStartPoint(null);
              if (map) {
                if (map.getLayer('export-selection-rect')) map.removeLayer('export-selection-rect');
                if (map.getLayer('export-selection-outline')) map.removeLayer('export-selection-outline');
                if (map.getSource('export-selection')) map.removeSource('export-selection');
              }
            }}
            className="px-4 py-1 text-sm rounded border border-border hover:bg-secondary"
          >
            Скасувати
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-card border border-border rounded-lg shadow-xl w-[480px] max-h-[90vh] overflow-auto">
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h2 className="text-lg font-semibold">Експорт зображення</h2>
          <button onClick={onClose} className="p-1 hover:bg-secondary rounded">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div>
            <label className="block text-sm font-medium mb-2">Область експорту</label>
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={() => setExportMode('viewport')}
                className={`p-3 rounded border text-center text-sm ${
                  exportMode === 'viewport' 
                    ? 'border-primary bg-primary/10 text-primary' 
                    : 'border-border hover:bg-secondary'
                }`}
              >
                <Maximize className="w-5 h-5 mx-auto mb-1" />
                Поточний вид
              </button>
              <button
                onClick={() => setExportMode('feature')}
                className={`p-3 rounded border text-center text-sm ${
                  exportMode === 'feature' 
                    ? 'border-primary bg-primary/10 text-primary' 
                    : 'border-border hover:bg-secondary'
                }`}
              >
                <Square className="w-5 h-5 mx-auto mb-1" />
                По зоні
              </button>
              <button
                onClick={() => {
                  setCustomBounds(null);
                  setIsSelectingArea(true);
                }}
                className={`p-3 rounded border text-center text-sm ${
                  exportMode === 'custom' 
                    ? 'border-primary bg-primary/10 text-primary' 
                    : 'border-border hover:bg-secondary'
                }`}
              >
                <Crosshair className="w-5 h-5 mx-auto mb-1" />
                Виділити
              </button>
            </div>
            {customBounds && exportMode === 'custom' && (
              <p className="text-xs text-muted-foreground mt-2">
                ✓ Область вибрано
              </p>
            )}
          </div>

          {exportMode === 'feature' && (
            <div>
              <label className="block text-sm font-medium mb-2">Виберіть зону</label>
              {polygonFeatures.length === 0 ? (
                <p className="text-sm text-muted-foreground">Немає намальованих зон</p>
              ) : (
                <select
                  value={selectedFeatureId || ''}
                  onChange={(e) => {
                    setSelectedFeatureId(e.target.value);
                    const feature = features.find(f => f.id === e.target.value);
                    if (feature) {
                      const bbox = turf.bbox(feature) as [number, number, number, number];
                      fitBounds([[bbox[0], bbox[1]], [bbox[2], bbox[3]]], { padding: 50 });
                    }
                  }}
                  className="w-full p-2 bg-secondary border border-border rounded text-sm"
                >
                  <option value="">-- Виберіть зону --</option>
                  {polygonFeatures.map(f => (
                    <option key={f.id} value={f.id}>
                      {f.properties.drawingType === 'occupation' ? 'Зона окупації' : 
                       f.properties.drawingType === 'buffer' ? 'Буферна зона' : 
                       f.properties.drawingType} - {f.properties.faction}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium mb-2">Назва файлу</label>
            <input
              type="text"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              className="w-full p-2 bg-secondary border border-border rounded text-sm"
              placeholder="map-export"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-2">Формат</label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as 'png' | 'jpeg')}
                className="w-full p-2 bg-secondary border border-border rounded text-sm"
              >
                <option value="png">PNG (без втрат)</option>
                <option value="jpeg">JPEG (менший розмір)</option>
              </select>
            </div>
            {format === 'jpeg' && (
              <div>
                <label className="block text-sm font-medium mb-2">Якість: {Math.round(quality * 100)}%</label>
                <input
                  type="range"
                  min="0.5"
                  max="1"
                  step="0.05"
                  value={quality}
                  onChange={(e) => setQuality(parseFloat(e.target.value))}
                  className="w-full"
                />
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2 p-4 border-t border-border">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded hover:bg-secondary text-sm"
          >
            Скасувати
          </button>
          <button
            onClick={handleExport}
            disabled={exportMode === 'feature' && !selectedFeatureId}
            className="px-4 py-2 bg-primary text-primary-foreground rounded hover:bg-primary/90 text-sm flex items-center gap-2 disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            Експортувати
          </button>
        </div>
      </div>
    </div>
  );
}
