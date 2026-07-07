import { useState, useEffect } from 'react';
import { X, Lock, Unlock, Trash2, Focus, Tag, Copy } from 'lucide-react';
import { useMapStore } from '../../store/mapStore';
import { useDrawingStore } from '../../store/drawingStore';
import { DEFAULT_FACTIONS, DRAWING_TYPE_CONFIG } from '../../types';
import type { DrawingFeature } from '../../types';
import { formatTimestamp } from '../../lib/utils';
import * as turf from '@turf/turf';

const PRESET_COLORS = [
  '#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6',
  '#3b82f6', '#8b5cf6', '#ec4899', '#6b7280', '#000000',
];

export function RightInspector() {
  const { selectedFeatureId, setSelectedFeatureId, fitBounds } = useMapStore();
  const { features, updateDrawing, deleteDrawing } = useDrawingStore();
  
  const feature = features.find(f => f.id === selectedFeatureId);
  const [editingNote, setEditingNote] = useState(false);
  const [noteValue, setNoteValue] = useState(feature?.properties.note || '');
  const [labelValue, setLabelValue] = useState(feature?.properties.label || '');
  const [newTag, setNewTag] = useState('');

  useEffect(() => {
    setNoteValue(feature?.properties.note || '');
    setLabelValue(feature?.properties.label || '');
  }, [feature?.id]);

  if (!feature) return null;

  const handleClose = () => {
    setSelectedFeatureId(null);
  };

  const handleToggleLock = async () => {
    await updateDrawing(feature.id, { locked: !feature.properties.locked });
  };

  const handleDelete = async () => {
    if (feature.properties.locked) return;
    if (confirm('Delete this feature?')) {
      await deleteDrawing(feature.id);
      setSelectedFeatureId(null);
    }
  };

  const handleFitToFeature = () => {
    try {
      const bbox = turf.bbox(feature) as [number, number, number, number];
      fitBounds([[bbox[0], bbox[1]], [bbox[2], bbox[3]]], { padding: 50 });
    } catch (e) {
      console.error('Failed to fit to feature:', e);
    }
  };

  const handleSaveNote = async () => {
    await updateDrawing(feature.id, { note: noteValue });
    setEditingNote(false);
  };

  const handleAddTag = async () => {
    if (!newTag.trim()) return;
    const tags = [...feature.properties.tags, newTag.trim()];
    await updateDrawing(feature.id, { tags });
    setNewTag('');
  };

  const handleRemoveTag = async (tag: string) => {
    const tags = feature.properties.tags.filter(t => t !== tag);
    await updateDrawing(feature.id, { tags });
  };

  const handleColorChange = async (color: string) => {
    await updateDrawing(feature.id, { color, strokeColor: color });
  };

  const handleOpacityChange = async (opacity: number) => {
    await updateDrawing(feature.id, { opacity });
  };

  const handleFactionChange = async (faction: string) => {
    const factionData = DEFAULT_FACTIONS.find(f => f.id === faction);
    const newColor = factionData?.color || feature.properties.color;
    await updateDrawing(feature.id, { 
      faction,
      color: newColor,
      strokeColor: newColor,
    });
  };

  const handleTypeChange = async (newType: DrawingFeature['properties']['drawingType']) => {
    const typeConfig = DRAWING_TYPE_CONFIG[newType];
    await updateDrawing(feature.id, { 
      drawingType: newType,
      color: typeConfig.defaultColor,
      strokeColor: typeConfig.defaultColor,
      opacity: typeConfig.defaultOpacity,
    });
  };

  const handleStrokeWidthChange = async (width: number) => {
    await updateDrawing(feature.id, { strokeWidth: width });
  };

  const handleStrokeColorChange = async (strokeColor: string) => {
    await updateDrawing(feature.id, { strokeColor });
  };

  const handleMarkerSizeChange = async (markerSize: number) => {
    await updateDrawing(feature.id, { markerSize });
  };

  const handleDuplicateFeature = async () => {
    console.log('Duplicate feature:', feature.id);
  };

  return (
    <div className="w-80 bg-card border-l border-border flex flex-col panel-slide-in">
      <div className="flex items-center justify-between p-3 border-b border-border">
        <div className="flex items-center gap-2">
          <div 
            className="w-4 h-4 rounded"
            style={{ backgroundColor: feature.properties.color, opacity: feature.properties.opacity }}
          />
          <h3 className="font-semibold text-sm">
            {DRAWING_TYPE_CONFIG[feature.properties.drawingType]?.label || 'Feature'}
          </h3>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={handleToggleLock}
            className="p-1.5 rounded hover:bg-secondary transition-colors"
            title={feature.properties.locked ? 'Розблокувати' : 'Заблокувати'}
          >
            {feature.properties.locked ? (
              <Lock className="w-4 h-4 text-yellow-500" />
            ) : (
              <Unlock className="w-4 h-4 text-muted-foreground" />
            )}
          </button>
          <button
            onClick={handleClose}
            className="p-1.5 rounded hover:bg-secondary transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        <div>
          <label className="text-xs text-muted-foreground uppercase tracking-wide">Назва</label>
          <input
            type="text"
            value={labelValue}
            onChange={(e) => setLabelValue(e.target.value)}
            onBlur={() => updateDrawing(feature.id, { label: labelValue || undefined })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                updateDrawing(feature.id, { label: labelValue || undefined });
              }
            }}
            placeholder="Введіть назву..."
            disabled={feature.properties.locked}
            className="w-full mt-1 h-9 px-2 bg-secondary border border-border rounded text-sm disabled:opacity-50"
          />
        </div>

        <div>
          <label className="text-xs text-muted-foreground uppercase tracking-wide">Тип</label>
          <select
            value={feature.properties.drawingType}
            onChange={(e) => handleTypeChange(e.target.value as DrawingFeature['properties']['drawingType'])}
            disabled={feature.properties.locked}
            className="w-full mt-1 h-9 px-2 bg-secondary border border-border rounded text-sm disabled:opacity-50"
          >
            {Object.entries(DRAWING_TYPE_CONFIG).map(([type, config]) => (
              <option key={type} value={type}>{config.label}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-xs text-muted-foreground uppercase tracking-wide">Фракція</label>
          <select
            value={feature.properties.faction}
            onChange={(e) => handleFactionChange(e.target.value)}
            disabled={feature.properties.locked}
            className="w-full mt-1 h-9 px-2 bg-secondary border border-border rounded text-sm disabled:opacity-50"
          >
            {DEFAULT_FACTIONS.map((faction) => (
              <option key={faction.id} value={faction.id}>{faction.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-xs text-muted-foreground uppercase tracking-wide">Колір</label>
          <div className="mt-1 space-y-2">
            <div className="flex flex-wrap gap-1">
              {PRESET_COLORS.map((color) => (
                <button
                  key={color}
                  onClick={() => !feature.properties.locked && handleColorChange(color)}
                  disabled={feature.properties.locked}
                  className={`w-6 h-6 rounded border-2 transition-all ${
                    feature.properties.color === color ? 'border-white scale-110' : 'border-transparent'
                  } disabled:opacity-50`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={feature.properties.color}
                onChange={(e) => handleColorChange(e.target.value)}
                disabled={feature.properties.locked}
                className="w-10 h-8 rounded border border-border cursor-pointer disabled:opacity-50"
              />
              <input
                type="text"
                value={feature.properties.color}
                onChange={(e) => handleColorChange(e.target.value)}
                disabled={feature.properties.locked}
                className="flex-1 h-8 px-2 bg-secondary border border-border rounded text-sm font-mono disabled:opacity-50"
              />
            </div>
          </div>
        </div>

        {(feature.geometry.type === 'Polygon' || feature.geometry.type === 'MultiPolygon' || feature.geometry.type === 'LineString') && (
          <div>
            <label className="text-xs text-muted-foreground uppercase tracking-wide">Колір обводки</label>
            <div className="mt-1 flex items-center gap-2">
              <input
                type="color"
                value={feature.properties.strokeColor || feature.properties.color}
                onChange={(e) => handleStrokeColorChange(e.target.value)}
                disabled={feature.properties.locked}
                className="w-10 h-8 rounded border border-border cursor-pointer disabled:opacity-50"
              />
              <input
                type="text"
                value={feature.properties.strokeColor || feature.properties.color}
                onChange={(e) => handleStrokeColorChange(e.target.value)}
                disabled={feature.properties.locked}
                className="flex-1 h-8 px-2 bg-secondary border border-border rounded text-sm font-mono disabled:opacity-50"
              />
              {feature.properties.strokeColor && (
                <button
                  onClick={() => updateDrawing(feature.id, { strokeColor: undefined })}
                  disabled={feature.properties.locked}
                  className="h-8 px-2 text-xs bg-secondary border border-border rounded hover:bg-muted disabled:opacity-50"
                  title="Скинути до кольору заливки"
                >
                  ↺
                </button>
              )}
            </div>
          </div>
        )}

        <div>
          <label className="text-xs text-muted-foreground uppercase tracking-wide">
            Прозорість: {Math.round(feature.properties.opacity * 100)}%
          </label>
          <input
            type="range"
            min="0.1"
            max="1"
            step="0.05"
            value={feature.properties.opacity}
            onChange={(e) => handleOpacityChange(parseFloat(e.target.value))}
            disabled={feature.properties.locked}
            className="w-full mt-1 accent-primary disabled:opacity-50"
          />
        </div>

        <div>
          <label className="text-xs text-muted-foreground uppercase tracking-wide">
            Товщина лінії: {feature.properties.strokeWidth}px
          </label>
          <input
            type="range"
            min="1"
            max="10"
            step="1"
            value={feature.properties.strokeWidth}
            onChange={(e) => handleStrokeWidthChange(parseInt(e.target.value))}
            disabled={feature.properties.locked}
            className="w-full mt-1 accent-primary disabled:opacity-50"
          />
        </div>

        {feature.geometry.type === 'Point' && (
          <div>
            <label className="text-xs text-muted-foreground uppercase tracking-wide">
              Розмір маркера: {Math.round((feature.properties.markerSize || 1) * 100)}%
            </label>
            <input
              type="range"
              min="0.3"
              max="3"
              step="0.1"
              value={feature.properties.markerSize || 1}
              onChange={(e) => handleMarkerSizeChange(parseFloat(e.target.value))}
              disabled={feature.properties.locked}
              className="w-full mt-1 accent-primary disabled:opacity-50"
            />
          </div>
        )}

        <div>
          <label className="text-xs text-muted-foreground uppercase tracking-wide">Нотатка</label>
          {editingNote ? (
            <div className="mt-1 space-y-2">
              <textarea
                value={noteValue}
                onChange={(e) => setNoteValue(e.target.value)}
                className="w-full h-24 p-2 bg-secondary border border-border rounded text-sm resize-none"
                placeholder="Додайте нотатку..."
                autoFocus
              />
              <div className="flex gap-2">
                <button
                  onClick={handleSaveNote}
                  className="px-3 py-1.5 bg-primary text-primary-foreground rounded text-sm font-medium"
                >
                  Зберегти
                </button>
                <button
                  onClick={() => { setEditingNote(false); setNoteValue(feature.properties.note || ''); }}
                  className="px-3 py-1.5 bg-secondary rounded text-sm"
                >
                  Скасувати
                </button>
              </div>
            </div>
          ) : (
            <p 
              onClick={() => !feature.properties.locked && setEditingNote(true)}
              className="text-sm mt-1 p-2 bg-secondary/50 rounded cursor-pointer hover:bg-secondary min-h-[2.5rem]"
            >
              {feature.properties.note || <span className="text-muted-foreground italic">Натисніть щоб додати...</span>}
            </p>
          )}
        </div>

        <div>
          <label className="text-xs text-muted-foreground uppercase tracking-wide flex items-center gap-1">
            <Tag className="w-3 h-3" /> Теги
          </label>
          <div className="flex flex-wrap gap-1 mt-1">
            {feature.properties.tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 px-2 py-0.5 bg-primary/20 text-primary rounded text-xs"
              >
                {tag}
                {!feature.properties.locked && (
                  <button onClick={() => handleRemoveTag(tag)} className="hover:text-destructive">
                    <X className="w-3 h-3" />
                  </button>
                )}
              </span>
            ))}
          </div>
          {!feature.properties.locked && (
            <div className="flex gap-1 mt-2">
              <input
                type="text"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleAddTag()}
                placeholder="Додати тег..."
                className="flex-1 h-8 px-2 bg-secondary border border-border rounded text-sm"
              />
              <button
                onClick={handleAddTag}
                className="px-3 bg-primary text-primary-foreground rounded text-sm font-medium"
              >
                +
              </button>
            </div>
          )}
        </div>

        <div className="pt-2 border-t border-border space-y-1 text-xs text-muted-foreground">
          <p className="font-mono truncate">ID: {feature.id}</p>
          <p>Створено: {formatTimestamp(feature.properties.createdAt)}</p>
          <p>Оновлено: {formatTimestamp(feature.properties.updatedAt)}</p>
        </div>
      </div>

      <div className="border-t border-border p-3 space-y-2">
        <div className="flex gap-2">
          <button
            onClick={handleFitToFeature}
            className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-secondary hover:bg-secondary/80 rounded text-sm transition-colors"
          >
            <Focus className="w-4 h-4" /> Фокус
          </button>
          <button
            onClick={handleDuplicateFeature}
            disabled={feature.properties.locked}
            className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-secondary hover:bg-secondary/80 rounded text-sm transition-colors disabled:opacity-50"
          >
            <Copy className="w-4 h-4" /> Копія
          </button>
        </div>
        <button
          onClick={handleDelete}
          disabled={feature.properties.locked}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-destructive/10 hover:bg-destructive/20 text-destructive rounded text-sm transition-colors disabled:opacity-50"
        >
          <Trash2 className="w-4 h-4" /> Видалити
        </button>
      </div>
    </div>
  );
}
