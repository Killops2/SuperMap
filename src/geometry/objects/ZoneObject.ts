import * as turf from '@turf/turf';
import type { Feature, Polygon, MultiPolygon, Position } from 'geojson';
import { BaseGeometryObject } from './BaseGeometryObject';
import { 
  booleanOperation, 
  unionAll, 
  differenceAll, 
  polygonsIntersect,
  calculateArea,
  isValidPolygon,
  fixPolygon,
  extractHoles,
  simplifyPolygon
} from '../algorithms/boolean';
import type { BooleanOperation, BooleanHistoryEntry, ZoneObjectData } from '../types';

/**
 * Zone geometry object with boolean operation support
 * Represents occupation zones, buffer zones, and other polygon-based features
 */
export class ZoneObject extends BaseGeometryObject<Polygon | MultiPolygon> {
  private _holes: Position[][];
  private _booleanHistory: BooleanHistoryEntry[];

  constructor(
    id: string,
    geometry: Polygon | MultiPolygon,
    options: { holes?: Position[][]; history?: BooleanHistoryEntry[] } = {}
  ) {
    super(id, geometry, { geometryObjectType: 'zone' });
    
    this._holes = options.holes || [];
    this._booleanHistory = options.history || [];
    
    // Extract holes from geometry if not provided
    if (this._holes.length === 0 && geometry.type === 'Polygon') {
      this._holes = extractHoles({ type: 'Feature', geometry, properties: {} });
    }
  }

  get holes(): Position[][] {
    return [...this._holes];
  }

  get booleanHistory(): BooleanHistoryEntry[] {
    return [...this._booleanHistory];
  }

  /**
   * Get the area in square kilometers
   */
  getArea(): number {
    return calculateArea(this.toGeoJSON());
  }

  /**
   * Perform a boolean union with another zone
   */
  union(other: ZoneObject): ZoneObject | null {
    const result = booleanOperation('union', this.toGeoJSON(), other.toGeoJSON());
    if (!result) return null;

    const newZone = new ZoneObject(
      `${this._id}-union-${Date.now()}`,
      result.geometry as Polygon | MultiPolygon,
      { history: [...this._booleanHistory, { operation: 'union', clipId: other.id, timestamp: new Date().toISOString() }] }
    );

    return newZone;
  }

  /**
   * Subtract another zone from this one
   */
  difference(other: ZoneObject): ZoneObject | null {
    const result = booleanOperation('difference', this.toGeoJSON(), other.toGeoJSON());
    if (!result) return null;

    const newZone = new ZoneObject(
      `${this._id}-diff-${Date.now()}`,
      result.geometry as Polygon | MultiPolygon,
      { history: [...this._booleanHistory, { operation: 'difference', clipId: other.id, timestamp: new Date().toISOString() }] }
    );

    return newZone;
  }

  /**
   * Intersect with another zone
   */
  intersect(other: ZoneObject): ZoneObject | null {
    const result = booleanOperation('intersect', this.toGeoJSON(), other.toGeoJSON());
    if (!result) return null;

    const newZone = new ZoneObject(
      `${this._id}-intersect-${Date.now()}`,
      result.geometry as Polygon | MultiPolygon,
      { history: [...this._booleanHistory, { operation: 'intersect', clipId: other.id, timestamp: new Date().toISOString() }] }
    );

    return newZone;
  }

  /**
   * Check if this zone intersects with another
   */
  intersectsWith(other: ZoneObject): boolean {
    return polygonsIntersect(this.toGeoJSON(), other.toGeoJSON());
  }

  /**
   * Union with multiple zones
   */
  unionWith(others: ZoneObject[]): ZoneObject | null {
    const allFeatures = [this.toGeoJSON(), ...others.map(z => z.toGeoJSON())];
    const result = unionAll(allFeatures);
    if (!result) return null;

    const history = others.map(z => ({
      operation: 'union' as BooleanOperation,
      clipId: z.id,
      timestamp: new Date().toISOString()
    }));

    return new ZoneObject(
      `${this._id}-union-multi-${Date.now()}`,
      result.geometry as Polygon | MultiPolygon,
      { history: [...this._booleanHistory, ...history] }
    );
  }

  /**
   * Subtract multiple zones
   */
  differenceWith(others: ZoneObject[]): ZoneObject | null {
    const clips = others.map(z => z.toGeoJSON());
    const result = differenceAll(this.toGeoJSON(), clips);
    if (!result) return null;

    const history = others.map(z => ({
      operation: 'difference' as BooleanOperation,
      clipId: z.id,
      timestamp: new Date().toISOString()
    }));

    return new ZoneObject(
      `${this._id}-diff-multi-${Date.now()}`,
      result.geometry as Polygon | MultiPolygon,
      { history: [...this._booleanHistory, ...history] }
    );
  }

  /**
   * Simplify the zone geometry
   */
  simplify(tolerance: number = 0.001): void {
    const simplified = simplifyPolygon(this.toGeoJSON(), tolerance);
    this._geometry = simplified.geometry as Polygon | MultiPolygon;
    this.markDirty();
  }

  /**
   * Try to fix invalid geometry
   */
  fix(): boolean {
    if (this.isValid()) return true;

    const fixed = fixPolygon(this.toGeoJSON());
    if (isValidPolygon(fixed)) {
      this._geometry = fixed.geometry as Polygon | MultiPolygon;
      this.markDirty();
      return true;
    }

    return false;
  }

  /**
   * Create a buffer around the zone
   */
  buffer(distance: number, units: 'kilometers' | 'meters' = 'kilometers'): ZoneObject | null {
    try {
      const buffered = turf.buffer(this.toGeoJSON(), distance, { units });
      if (!buffered) return null;

      return new ZoneObject(
        `${this._id}-buffer-${Date.now()}`,
        buffered.geometry as Polygon | MultiPolygon
      );
    } catch (e) {
      console.error('Buffer operation failed:', e);
      return null;
    }
  }

  /**
   * Get the boundary as a line
   */
  getBoundary(): Feature<import('geojson').LineString | import('geojson').MultiLineString> | null {
    try {
      return turf.polygonToLine(this.toGeoJSON()) as Feature<import('geojson').LineString | import('geojson').MultiLineString>;
    } catch {
      return null;
    }
  }

  // BaseGeometryObject implementation

  toGeoJSON(): Feature<Polygon | MultiPolygon> {
    return {
      type: 'Feature',
      id: this._id,
      geometry: this._geometry,
      properties: {
        geometryObjectType: 'zone',
        holes: this._holes,
        booleanHistory: this._booleanHistory
      }
    };
  }

  updateGeometry(geometry: Polygon | MultiPolygon): void {
    this._geometry = geometry;
    
    // Re-extract holes
    if (geometry.type === 'Polygon') {
      this._holes = extractHoles({ type: 'Feature', geometry, properties: {} });
    }
    
    this.markDirty();
  }

  clone(): ZoneObject {
    return new ZoneObject(
      `${this._id}-clone`,
      JSON.parse(JSON.stringify(this._geometry)),
      { holes: [...this._holes], history: [...this._booleanHistory] }
    );
  }

  isValid(): boolean {
    return isValidPolygon(this.toGeoJSON());
  }

  getCentroid(): Position {
    try {
      const centroid = turf.centroid(this.toGeoJSON());
      return centroid.geometry.coordinates;
    } catch {
      if (this._geometry.type === 'Polygon') {
        return this._geometry.coordinates[0][0];
      }
      return this._geometry.coordinates[0][0][0];
    }
  }

  getBoundingBox(): [number, number, number, number] {
    return turf.bbox(this.toGeoJSON()) as [number, number, number, number];
  }

  /**
   * Get zone data for serialization
   */
  getData(): ZoneObjectData {
    return {
      id: this._id,
      geometry: this._geometry,
      holes: this._holes,
      booleanHistory: this._booleanHistory
    };
  }

  /**
   * Static factory method to create from GeoJSON
   */
  static fromGeoJSON(feature: Feature<Polygon | MultiPolygon>): ZoneObject | null {
    if (feature.geometry.type !== 'Polygon' && feature.geometry.type !== 'MultiPolygon') {
      return null;
    }

    const props = feature.properties || {};

    return new ZoneObject(
      (feature.id as string) || `zone-${Date.now()}`,
      feature.geometry,
      {
        holes: props.holes,
        history: props.booleanHistory
      }
    );
  }

  /**
   * Create a zone from a circle
   */
  static fromCircle(center: Position, radiusKm: number, id?: string): ZoneObject {
    const circle = turf.circle(center, radiusKm, { units: 'kilometers', steps: 64 });
    return new ZoneObject(id || `zone-circle-${Date.now()}`, circle.geometry);
  }

  /**
   * Create a zone from a bounding box
   */
  static fromBBox(bbox: [number, number, number, number], id?: string): ZoneObject {
    const polygon = turf.bboxPolygon(bbox);
    return new ZoneObject(id || `zone-bbox-${Date.now()}`, polygon.geometry);
  }
}
