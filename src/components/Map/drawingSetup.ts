import MapboxDraw from '@mapbox/mapbox-gl-draw';
import type { Map as MapLibreMap } from 'maplibre-gl';
import '@mapbox/mapbox-gl-draw/dist/mapbox-gl-draw.css';

const FreehandMode: any = {
  onSetup(this: any) {
    this.map.dragPan.disable();
    
    const polygon = this.newFeature({
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'Polygon',
        coordinates: [[]],
      },
    });
    this.addFeature(polygon);
    
    return {
      polygon,
      currentVertexPosition: 0,
    };
  },

  onStop(this: any) {
    this.map.dragPan.enable();
  },

  onDrag(this: any, state: any, e: any) {
    state.polygon.updateCoordinate(
      `0.${state.currentVertexPosition}`,
      e.lngLat.lng,
      e.lngLat.lat
    );
    state.currentVertexPosition++;
    this.updateUIClasses({ mouse: 'add' });
  },

  onMouseUp(this: any, state: any, _e: any) {
    if (state.currentVertexPosition > 3) {
      simplifyPolygon(state.polygon);
      this.map.fire('draw.create', {
        features: [state.polygon.toGeoJSON()],
      });
      this.changeMode('simple_select', { featureIds: [state.polygon.id] });
    } else if (state.currentVertexPosition > 0) {
      state.polygon.setCoordinates([[]]);
      state.currentVertexPosition = 0;
    }
  },

  onClick(this: any, _state: any, _e: any) {
    return false;
  },

  onTap(this: any, _state: any, _e: any) {
    return false;
  },

  onKeyUp(this: any, state: any, e: any) {
    if (e.keyCode === 27) {
      this.deleteFeature([state.polygon.id], { silent: true });
      this.changeMode('simple_select');
    }
  },

  toDisplayFeatures(this: any, _state: any, geojson: any, display: any) {
    display(geojson);
  },
};

const FreehandLineMode: any = {
  onSetup(this: any) {
    this.map.dragPan.disable();
    
    const line = this.newFeature({
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'LineString',
        coordinates: [],
      },
    });
    this.addFeature(line);
    
    return {
      line,
      currentVertexPosition: 0,
    };
  },

  onStop(this: any) {
    this.map.dragPan.enable();
  },

  onDrag(this: any, state: any, e: any) {
    state.line.updateCoordinate(
      state.currentVertexPosition,
      e.lngLat.lng,
      e.lngLat.lat
    );
    state.currentVertexPosition++;
    this.updateUIClasses({ mouse: 'add' });
  },

  onMouseUp(this: any, state: any, _e: any) {
    if (state.currentVertexPosition > 1) {
      simplifyLine(state.line);
      this.map.fire('draw.create', {
        features: [state.line.toGeoJSON()],
      });
      this.changeMode('simple_select', { featureIds: [state.line.id] });
    } else {
      this.deleteFeature([state.line.id], { silent: true });
      this.changeMode('simple_select');
    }
  },

  onClick(this: any, _state: any, _e: any) {
    return false;
  },

  onTap(this: any, _state: any, _e: any) {
    return false;
  },

  onKeyUp(this: any, state: any, e: any) {
    if (e.keyCode === 27) {
      this.deleteFeature([state.line.id], { silent: true });
      this.changeMode('simple_select');
    }
  },

  toDisplayFeatures(this: any, _state: any, geojson: any, display: any) {
    display(geojson);
  },
};

function simplifyLine(line: any) {
  const coordinates = line.getCoordinates();
  if (coordinates.length < 3) return;

  const tolerance = 0.0001;
  const simplified = simplifyCoordinates(coordinates, tolerance);
  
  line.setCoordinates(simplified);
}

function simplifyPolygon(polygon: any) {
  const coordinates = polygon.getCoordinates()[0];
  if (coordinates.length < 4) return;

  const tolerance = 0.0001;
  const simplified = simplifyCoordinates(coordinates, tolerance);
  
  if (simplified.length > 0) {
    simplified.push(simplified[0]);
  }
  
  polygon.setCoordinates([simplified]);
}

function simplifyCoordinates(coords: number[][], tolerance: number): number[][] {
  if (coords.length <= 2) return coords;

  let maxDist = 0;
  let maxIndex = 0;

  const first = coords[0];
  const last = coords[coords.length - 1];

  for (let i = 1; i < coords.length - 1; i++) {
    const dist = perpendicularDistance(coords[i], first, last);
    if (dist > maxDist) {
      maxDist = dist;
      maxIndex = i;
    }
  }

  if (maxDist > tolerance) {
    const left = simplifyCoordinates(coords.slice(0, maxIndex + 1), tolerance);
    const right = simplifyCoordinates(coords.slice(maxIndex), tolerance);
    return [...left.slice(0, -1), ...right];
  }

  return [first, last];
}

function perpendicularDistance(point: number[], lineStart: number[], lineEnd: number[]): number {
  const [x, y] = point;
  const [x1, y1] = lineStart;
  const [x2, y2] = lineEnd;

  const A = x - x1;
  const B = y - y1;
  const C = x2 - x1;
  const D = y2 - y1;

  const dot = A * C + B * D;
  const lenSq = C * C + D * D;
  let param = -1;

  if (lenSq !== 0) param = dot / lenSq;

  let xx, yy;

  if (param < 0) {
    xx = x1;
    yy = y1;
  } else if (param > 1) {
    xx = x2;
    yy = y2;
  } else {
    xx = x1 + param * C;
    yy = y1 + param * D;
  }

  const dx = x - xx;
  const dy = y - yy;

  return Math.sqrt(dx * dx + dy * dy);
}

interface DrawingCallbacks {
  onCreate: (e: { features: GeoJSON.Feature[] }) => void;
  onUpdate: (e: { features: GeoJSON.Feature[] }) => void;
  onDelete: (e: { features: GeoJSON.Feature[] }) => void;
}

export function setupDrawing(map: MapLibreMap, callbacks: DrawingCallbacks): MapboxDraw {
  const draw = new MapboxDraw({
    displayControlsDefault: false,
    controls: {},
    modes: {
      ...MapboxDraw.modes,
      freehand: FreehandMode,
      freehand_line: FreehandLineMode,
    },
    styles: getDrawStyles(),
  });

  // @ts-expect-error MapLibre compatibility
  map.addControl(draw, 'top-left');

  map.on('draw.create', callbacks.onCreate);
  map.on('draw.update', callbacks.onUpdate);
  map.on('draw.delete', callbacks.onDelete);

  return draw;
}

function getDrawStyles() {
  return [
    {
      id: 'gl-draw-polygon-fill-active',
      type: 'fill',
      filter: ['all', ['==', '$type', 'Polygon'], ['==', 'active', 'true']],
      paint: {
        'fill-color': '#000000',
        'fill-opacity': 0,
      },
    },
    {
      id: 'gl-draw-polygon-fill-drawing',
      type: 'fill',
      filter: ['all', ['==', '$type', 'Polygon'], ['!=', 'mode', 'static'], ['!has', 'user_inactive']],
      paint: {
        'fill-color': '#000000',
        'fill-opacity': 0,
      },
    },
    {
      id: 'gl-draw-polygon-fill-inactive',
      type: 'fill',
      filter: ['all', ['==', '$type', 'Polygon'], ['==', 'active', 'false']],
      paint: {
        'fill-color': '#000000',
        'fill-opacity': 0,
      },
    },
    {
      id: 'gl-draw-polygon-stroke-active',
      type: 'line',
      filter: ['all', ['==', '$type', 'Polygon'], ['==', 'active', 'true']],
      layout: {
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': '#000000',
        'line-width': 0,
        'line-opacity': 0,
      },
    },
    {
      id: 'gl-draw-polygon-stroke-drawing',
      type: 'line',
      filter: ['all', ['==', '$type', 'Polygon'], ['!=', 'mode', 'static'], ['!has', 'user_inactive']],
      layout: {
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': '#000000',
        'line-width': 0,
        'line-opacity': 0,
      },
    },
    {
      id: 'gl-draw-polygon-stroke-inactive',
      type: 'line',
      filter: ['all', ['==', '$type', 'Polygon'], ['==', 'active', 'false']],
      layout: {
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': '#000000',
        'line-width': 0,
        'line-opacity': 0,
      },
    },
    {
      id: 'gl-draw-line-all',
      type: 'line',
      filter: ['==', '$type', 'LineString'],
      layout: {
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': '#000000',
        'line-width': 0,
        'line-opacity': 0,
      },
    },
    {
      id: 'gl-draw-point',
      type: 'circle',
      filter: ['all', ['==', '$type', 'Point'], ['!=', 'meta', 'vertex']],
      paint: {
        'circle-radius': 0,
        'circle-color': 'transparent',
        'circle-stroke-color': 'transparent',
        'circle-stroke-width': 0,
        'circle-opacity': 0,
      },
    },
    {
      id: 'gl-draw-point-stroke-active',
      type: 'circle',
      filter: ['all', ['==', '$type', 'Point'], ['!=', 'meta', 'vertex']],
      paint: {
        'circle-radius': 0,
        'circle-opacity': 0,
      },
    },
    {
      id: 'gl-draw-point-inactive',
      type: 'circle',
      filter: ['all', ['==', '$type', 'Point'], ['!=', 'meta', 'vertex']],
      paint: {
        'circle-radius': 0,
        'circle-opacity': 0,
      },
    },
    {
      id: 'gl-draw-point-active',
      type: 'circle',
      filter: ['all', ['==', '$type', 'Point'], ['!=', 'meta', 'vertex']],
      paint: {
        'circle-radius': 0,
        'circle-opacity': 0,
      },
    },
    {
      id: 'gl-draw-polygon-midpoint',
      type: 'circle',
      filter: ['all', ['==', 'meta', 'midpoint']],
      paint: {
        'circle-radius': 4,
        'circle-color': '#ffffff',
        'circle-stroke-color': '#3b82f6',
        'circle-stroke-width': 1,
        'circle-opacity': 0.8,
      },
    },
    {
      id: 'gl-draw-polygon-and-line-vertex-active',
      type: 'circle',
      filter: ['all', ['==', 'meta', 'vertex'], ['==', '$type', 'Point']],
      paint: {
        'circle-radius': 5,
        'circle-color': '#ffffff',
        'circle-stroke-color': '#3b82f6',
        'circle-stroke-width': 2,
      },
    },
  ];
}
