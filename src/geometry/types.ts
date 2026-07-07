import type { Feature, Polygon, MultiPolygon, LineString, Position } from 'geojson';

export type SplineType = 'catmull-rom' | 'bezier';

export interface ArrowOptions {
  splineType: SplineType;
  tension: number;
  arrowheadSize: number;
  densification: number;
  color: string;
  strokeWidth: number;
}

export interface ArrowResult {
  path: Feature<LineString>;
  arrowhead: Feature<Polygon>;
  controlPoints: Position[];
  tangentAngle: number;
}

export interface BlastParams {
  yieldKt: number;
  burstType: 'air' | 'ground';
  position: Position;
  altitude?: number;
}

export interface BlastZoneVisual {
  stroke: 'none' | 'solid' | 'dashed' | 'dotted';
  strokeWeight: number;
  fillOpacity: number;
  zIndex: number;
  isGlow?: boolean;
  emoji: string;
}

export interface BlastZone {
  type: 'fireball' | 'overpressure_20psi' | 'overpressure_5psi' | 'overpressure_1psi' | 'thermal_3rd' | 'thermal_2nd' | 'radiation_500rem' | 'radiation_100rem';
  radiusKm: number;
  geometry: Feature<Polygon>;
  metadata: {
    description: string;
    effects: string;
    color: string;
    opacity: number;
    visual: BlastZoneVisual;
  };
}

export interface BlastResult {
  zones: BlastZone[];
  groundZero: Position;
  yieldKt: number;
}

export type BooleanOperation = 'union' | 'difference' | 'intersect';

export interface ZoneObjectData {
  id: string;
  geometry: Polygon | MultiPolygon;
  holes: Position[][];
  booleanHistory: BooleanHistoryEntry[];
}

export interface BooleanHistoryEntry {
  operation: BooleanOperation;
  clipId: string;
  timestamp: string;
}

export interface FrontLineOptions {
  offsetDistance: number;
  units: 'kilometers' | 'meters';
  style: 'solid' | 'dashed' | 'dotted';
}

export interface FrontLineResult {
  line: Feature<LineString>;
  parentZoneId: string;
  isDerived: true;
}

export interface DependencyEntry {
  childId: string;
  parentId: string;
  type: 'frontline' | 'blast' | 'derived';
}

export interface GeometryObjectMetadata {
  geometryObjectType?: 'arrow' | 'zone' | 'frontline' | 'blast';
  controlPoints?: Position[];
  splineType?: SplineType;
  tension?: number;
  dependencies?: string[];
  isDerived?: boolean;
  blastParams?: BlastParams;
}
