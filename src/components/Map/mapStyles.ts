import type { StyleSpecification } from 'maplibre-gl';

interface Settings {
  imageryMode: 'online' | 'offline';
  onlineImageryUrl: string;
  onlineImageryKey: string;
  pmtilesPath: string;
}

export function getMapStyle(
  baseLayerStyle: 'satellite' | 'streets' | 'hybrid',
  _settings: Settings
): StyleSpecification {
  if (baseLayerStyle === 'satellite' || baseLayerStyle === 'hybrid') {
    const sources: StyleSpecification['sources'] = {
      'satellite': {
        type: 'raster',
        tiles: ['/satellite/{z}/{y}/{x}'],
        tileSize: 256,
        maxzoom: 19,
        attribution: '© Esri, Maxar, Earthstar Geographics',
      },
      'google-hybrid': {
        type: 'raster',
        tiles: ['/google-hybrid?lyrs=h&x={x}&y={y}&z={z}&hl=uk'],
        tileSize: 256,
        attribution: '© Google',
      },
    };

    const layers: StyleSpecification['layers'] = [
      {
        id: 'satellite-layer',
        type: 'raster',
        source: 'satellite',
        minzoom: 0,
        maxzoom: 22,
      },
      {
        id: 'hybrid-layer',
        type: 'raster',
        source: 'google-hybrid',
        minzoom: 0,
        maxzoom: 22,
      },
    ];

    return { version: 8, sources, layers };
  }

  return {
    version: 8,
    sources: {
      'streets': {
        type: 'raster',
        tiles: [
          'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
          'https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
        ],
        tileSize: 256,
        attribution: '© CARTO © OpenStreetMap',
      },
    },
    layers: [
      {
        id: 'streets-layer',
        type: 'raster',
        source: 'streets',
        minzoom: 0,
        maxzoom: 22,
      },
    ],
  };
}

export const ADMIN_LAYER_CONFIG = {
  country: {
    sourceLayer: 'countries',
    minZoom: 0,
    maxZoom: 6,
    fillLayerId: 'admin-countries-fill',
    highlightLayerId: 'admin-countries-highlight',
  },
  region: {
    sourceLayer: 'admin',
    minZoom: 6,
    maxZoom: 10,
    fillLayerId: 'admin-regions-fill',
    highlightLayerId: 'admin-regions-highlight',
  },
  city: {
    sourceLayer: 'places',
    minZoom: 10,
    maxZoom: 22,
    fillLayerId: 'admin-cities-fill',
    highlightLayerId: 'admin-cities-highlight',
  },
} as const;
