import type { Map as MapLibreMap } from 'maplibre-gl';
import { useMapStore } from '../../store/mapStore';

export function setupHoverLayers(map: MapLibreMap) {
  const { setActiveAdminLevel } = useMapStore.getState();

  map.on('zoom', () => {
    const zoom = map.getZoom();
    if (zoom < 6) {
      setActiveAdminLevel('country');
    } else if (zoom < 10) {
      setActiveAdminLevel('region');
    } else {
      setActiveAdminLevel('city');
    }
  });
}

export function getAdminLayerForZoom(zoom: number): string {
  if (zoom < 6) return 'admin-countries-fill';
  if (zoom < 10) return 'admin-regions-fill';
  return 'admin-cities-fill';
}
