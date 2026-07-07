import * as turf from '@turf/turf';
import type { Feature, LineString, Polygon, MultiPolygon, Position } from 'geojson';
import { BaseGeometryObject } from './BaseGeometryObject';
import { inwardOffsetBoundary, extractBoundaryLine } from '../algorithms/offsets';
import type { FrontLineOptions, FrontLineResult } from '../types';

const DEFAULT_FRONTLINE_OPTIONS: FrontLineOptions = {
  offsetDistance: 0,
  units: 'kilometers',
  style: 'solid'
};

/**
 * Front Line geometry object - DERIVED from zone geometry
 * Front lines are never persisted; they are recalculated from parent zones
 */
export class FrontLineObject extends BaseGeometryObject<LineString> {
  private _parentZoneId: string;
  private _options: FrontLineOptions;

  constructor(
    id: string,
    parentZoneId: string,
    geometry: LineString,
    options: Partial<FrontLineOptions> = {}
  ) {
    super(id, geometry, {
      geometryObjectType: 'frontline',
      isDerived: true,
      dependencies: [parentZoneId]
    });

    this._parentZoneId = parentZoneId;
    this._options = { ...DEFAULT_FRONTLINE_OPTIONS, ...options };
  }

  get parentZoneId(): string {
    return this._parentZoneId;
  }

  get options(): FrontLineOptions {
    return { ...this._options };
  }

  get isDerived(): boolean {
    return true;
  }

  /**
   * Recalculate the front line from a parent zone
   * Called automatically when parent zone changes
   */
  recalculate(parentZone: Feature<Polygon | MultiPolygon>): void {
    let newGeometry: Feature<LineString> | null;

    if (this._options.offsetDistance > 0) {
      // Inward offset
      newGeometry = inwardOffsetBoundary(
        parentZone,
        this._options.offsetDistance,
        this._options.units
      );
    } else {
      // Just extract boundary
      newGeometry = extractBoundaryLine(parentZone);
    }

    if (newGeometry) {
      this._geometry = newGeometry.geometry;
    }

    this.markDirty();
  }

  /**
   * Update the offset distance and recalculate
   */
  setOffsetDistance(distance: number, parentZone?: Feature<Polygon | MultiPolygon>): void {
    this._options.offsetDistance = distance;
    if (parentZone) {
      this.recalculate(parentZone);
    }
    this.markDirty();
  }

  /**
   * Update style options
   */
  setStyle(style: FrontLineOptions['style']): void {
    this._options.style = style;
    this.markDirty();
  }

  /**
   * Get dash array for rendering based on style
   */
  getDashArray(): number[] {
    switch (this._options.style) {
      case 'dashed':
        return [10, 5];
      case 'dotted':
        return [2, 4];
      case 'solid':
      default:
        return [];
    }
  }

  /**
   * Get the length of the front line in kilometers
   */
  getLength(): number {
    try {
      return turf.length(this.toGeoJSON(), { units: 'kilometers' });
    } catch {
      return 0;
    }
  }

  /**
   * Get the result object for rendering
   */
  getResult(): FrontLineResult {
    return {
      line: this.toGeoJSON(),
      parentZoneId: this._parentZoneId,
      isDerived: true
    };
  }

  // BaseGeometryObject implementation

  toGeoJSON(): Feature<LineString> {
    return {
      type: 'Feature',
      id: this._id,
      geometry: this._geometry,
      properties: {
        geometryObjectType: 'frontline',
        isDerived: true,
        parentZoneId: this._parentZoneId,
        offsetDistance: this._options.offsetDistance,
        style: this._options.style,
        dashArray: this.getDashArray()
      }
    };
  }

  updateGeometry(geometry: LineString): void {
    this._geometry = geometry;
    this.markDirty();
  }

  clone(): FrontLineObject {
    return new FrontLineObject(
      `${this._id}-clone`,
      this._parentZoneId,
      JSON.parse(JSON.stringify(this._geometry)),
      { ...this._options }
    );
  }

  isValid(): boolean {
    return this._geometry.coordinates.length >= 2;
  }

  getCentroid(): Position {
    const coords = this._geometry.coordinates;
    if (coords.length === 0) return [0, 0];

    let sumX = 0, sumY = 0;
    for (const p of coords) {
      sumX += p[0];
      sumY += p[1];
    }
    return [sumX / coords.length, sumY / coords.length];
  }

  getBoundingBox(): [number, number, number, number] {
    return turf.bbox(this.toGeoJSON()) as [number, number, number, number];
  }

  /**
   * Create a front line from a zone
   * Static factory method
   */
  static fromZone(
    zone: Feature<Polygon | MultiPolygon>,
    id?: string,
    options: Partial<FrontLineOptions> = {}
  ): FrontLineObject | null {
    const zoneId = (zone.id as string) || 'unknown';
    const mergedOptions = { ...DEFAULT_FRONTLINE_OPTIONS, ...options };

    let lineFeature: Feature<LineString> | null;

    if (mergedOptions.offsetDistance > 0) {
      lineFeature = inwardOffsetBoundary(zone, mergedOptions.offsetDistance, mergedOptions.units);
    } else {
      lineFeature = extractBoundaryLine(zone);
    }

    if (!lineFeature) return null;

    return new FrontLineObject(
      id || `frontline-${zoneId}-${Date.now()}`,
      zoneId,
      lineFeature.geometry,
      mergedOptions
    );
  }
}
