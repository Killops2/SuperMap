import { useMapStore } from '../../store/mapStore';
import { useDrawingStore } from '../../store/drawingStore';
import { formatCoordinate } from '../../lib/utils';
import { useI18n } from '../../i18n';

export function StatusBar() {
  const { cursorPosition, zoom, activeAdminLevel, hoveredAdminFeature } = useMapStore();
  const { features, drawMode } = useDrawingStore();
  const { t } = useI18n();

  return (
    <div className="status-bar">
      <div className="flex items-center gap-2">
        <span className="text-muted-foreground">{t.statusBar.coordinates}:</span>
        {cursorPosition ? (
          <span className="font-mono">
            {formatCoordinate(cursorPosition.lat, 5)}°, {formatCoordinate(cursorPosition.lng, 5)}°
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </div>

      <div className="w-px h-4 bg-border" />

      <div className="flex items-center gap-2">
        <span className="text-muted-foreground">{t.statusBar.zoom}:</span>
        <span className="font-mono">{zoom.toFixed(1)}</span>
      </div>

      <div className="w-px h-4 bg-border" />

      <div className="flex items-center gap-2">
        <span className="text-muted-foreground">{t.statusBar.adminLevel}:</span>
        <span className="capitalize">{activeAdminLevel || '—'}</span>
      </div>

      {hoveredAdminFeature && (
        <>
          <div className="w-px h-4 bg-border" />
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground">{t.statusBar.drawMode}:</span>
            <span className="truncate max-w-40">
              {hoveredAdminFeature.properties?.name || hoveredAdminFeature.properties?.NAME || 'Unknown'}
            </span>
          </div>
        </>
      )}

      <div className="flex-1" />

      {drawMode && (
        <div className="flex items-center gap-2 px-2 py-0.5 bg-primary/20 text-primary rounded">
          <span className="capitalize">{drawMode.replace(/_/g, ' ')}</span>
        </div>
      )}

      <div className="flex items-center gap-2">
        <span className="text-muted-foreground">{t.statusBar.features}:</span>
        <span>{features.length}</span>
      </div>
    </div>
  );
}
