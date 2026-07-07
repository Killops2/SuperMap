import * as turf from '@turf/turf';
import type { Feature, LineString, Polygon, Position } from 'geojson';
import { BaseGeometryObject } from './BaseGeometryObject';
import { generateSpline } from '../algorithms/splines';
import { getTangentAtEnd, createArrowhead, createAttackArrowhead, offsetPath } from '../algorithms/tangent';
import type { ArrowOptions, ArrowResult, SplineType } from '../types';

const DEFAULT_ARROW_OPTIONS: ArrowOptions = {
  splineType: 'catmull-rom',
  tension: 0.5,
  arrowheadSize: 0.01, // In degrees (roughly 1km at equator)
  densification: 20,
  color: '#ef4444',
  strokeWidth: 6
};

/**
 * Arrow geometry object with spline-based path
 * Generates smooth curves through control points with proper arrowhead
 */
export class ArrowObject extends BaseGeometryObject<LineString> {
  private _controlPoints: Position[];
  private _options: ArrowOptions;
  private _cachedPath: Position[] | null = null;
  private _cachedArrowhead: Position[] | null = null;

  constructor(
    id: string,
    controlPoints: Position[],
    options: Partial<ArrowOptions> = {}
  ) {
    // Generate initial geometry
    const mergedOptions = { ...DEFAULT_ARROW_OPTIONS, ...options };
    const path = generateSpline(controlPoints, mergedOptions.splineType, {
      tension: mergedOptions.tension,
      segments: mergedOptions.densification
    });

    super(id, {
      type: 'LineString',
      coordinates: path
    }, {
      geometryObjectType: 'arrow',
      controlPoints,
      splineType: mergedOptions.splineType,
      tension: mergedOptions.tension
    });

    this._controlPoints = [...controlPoints];
    this._options = mergedOptions;
    this._cachedPath = path;
  }

  get controlPoints(): Position[] {
    return [...this._controlPoints];
  }

  get options(): ArrowOptions {
    return { ...this._options };
  }

  get splineType(): SplineType {
    return this._options.splineType;
  }

  /**
   * Update control points and regenerate spline
   */
  setControlPoints(points: Position[]): void {
    this._controlPoints = [...points];
    this._cachedPath = null;
    this._cachedArrowhead = null;
    this.regenerate();
    this.markDirty();
  }

  /**
   * Update a single control point
   */
  updateControlPoint(index: number, position: Position): void {
    if (index >= 0 && index < this._controlPoints.length) {
      this._controlPoints[index] = position;
      this._cachedPath = null;
      this._cachedArrowhead = null;
      this.regenerate();
      this.markDirty();
    }
  }

  /**
   * Add a control point
   */
  addControlPoint(position: Position, index?: number): void {
    if (index !== undefined && index >= 0 && index <= this._controlPoints.length) {
      this._controlPoints.splice(index, 0, position);
    } else {
      this._controlPoints.push(position);
    }
    this._cachedPath = null;
    this._cachedArrowhead = null;
    this.regenerate();
    this.markDirty();
  }

  /**
   * Remove a control point
   */
  removeControlPoint(index: number): void {
    if (index >= 0 && index < this._controlPoints.length && this._controlPoints.length > 2) {
      this._controlPoints.splice(index, 1);
      this._cachedPath = null;
      this._cachedArrowhead = null;
      this.regenerate();
      this.markDirty();
    }
  }

  /**
   * Update spline options
   */
  setOptions(options: Partial<ArrowOptions>): void {
    this._options = { ...this._options, ...options };
    this._metadata.splineType = this._options.splineType;
    this._metadata.tension = this._options.tension;
    this._cachedPath = null;
    this._cachedArrowhead = null;
    this.regenerate();
    this.markDirty();
  }

  /**
   * Regenerate the spline geometry from control points
   */
  private regenerate(): void {
    const path = generateSpline(this._controlPoints, this._options.splineType, {
      tension: this._options.tension,
      segments: this._options.densification
    });

    this._geometry = {
      type: 'LineString',
      coordinates: path
    };
    this._cachedPath = path;
    this._metadata.controlPoints = [...this._controlPoints];
  }

  /**
   * Get the densified path
   */
  getPath(): Position[] {
    if (!this._cachedPath) {
      this._cachedPath = generateSpline(this._controlPoints, this._options.splineType, {
        tension: this._options.tension,
        segments: this._options.densification
      });
    }
    return this._cachedPath;
  }

  /**
   * Get arrowhead coordinates
   */
  getArrowhead(): Position[] {
    if (!this._cachedArrowhead) {
      const path = this.getPath();
      if (path.length < 2) {
        this._cachedArrowhead = [];
      } else {
        const tip = path[path.length - 1];
        const angle = getTangentAtEnd(path);
        this._cachedArrowhead = createArrowhead(tip, angle, this._options.arrowheadSize);
      }
    }
    return this._cachedArrowhead;
  }

  /**
   * Get military-style attack arrowhead (wider)
   */
  getAttackArrowhead(width: number): Position[] {
    const path = this.getPath();
    if (path.length < 2) return [];

    const tip = path[path.length - 1];
    const angle = getTangentAtEnd(path);
    const length = this._options.arrowheadSize * 1.5;

    return createAttackArrowhead(tip, angle, width, length);
  }

  /**
   * Get the full arrow result (path + arrowhead)
   */
  getArrowResult(): ArrowResult {
    const path = this.getPath();
    const arrowhead = this.getArrowhead();

    return {
      path: {
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: path
        },
        properties: {
          color: this._options.color,
          strokeWidth: this._options.strokeWidth
        }
      },
      arrowhead: {
        type: 'Feature',
        geometry: {
          type: 'Polygon',
          coordinates: [arrowhead]
        },
        properties: {
          color: this._options.color
        }
      },
      controlPoints: this._controlPoints,
      tangentAngle: getTangentAtEnd(path)
    };
  }

  /**
   * Create a filled arrow body (for attack arrows)
   * Returns a polygon representing the arrow body with varying width
   */
  getFilledArrowBody(baseWidth: number, _tipWidth: number = 0): Feature<Polygon> {
    const path = this.getPath();
    if (path.length < 2) {
      return turf.polygon([[]]);
    }

    // Create offset paths on both sides
    const leftPath = offsetPath(path, baseWidth / 2);
    const rightPath = offsetPath(path, -baseWidth / 2);

    // Reverse right path to create closed polygon
    const closedCoords = [
      ...leftPath,
      ...rightPath.reverse(),
      leftPath[0] // Close the polygon
    ];

    return turf.polygon([closedCoords], {
      color: this._options.color
    });
  }

  // BaseGeometryObject implementation

  toGeoJSON(): Feature<LineString> {
    return {
      type: 'Feature',
      id: this._id,
      geometry: this._geometry,
      properties: {
        geometryObjectType: 'arrow',
        controlPoints: this._controlPoints,
        splineType: this._options.splineType,
        tension: this._options.tension,
        color: this._options.color,
        strokeWidth: this._options.strokeWidth
      }
    };
  }

  updateGeometry(geometry: LineString): void {
    // For arrows, updating geometry directly is not recommended
    // Instead, extract control points and regenerate
    this._geometry = geometry;
    this._cachedPath = geometry.coordinates;
    this.markDirty();
  }

  clone(): ArrowObject {
    return new ArrowObject(
      `${this._id}-clone`,
      [...this._controlPoints],
      { ...this._options }
    );
  }

  isValid(): boolean {
    return this._controlPoints.length >= 2;
  }

  getCentroid(): Position {
    const path = this.getPath();
    if (path.length === 0) return [0, 0];

    let sumX = 0, sumY = 0;
    for (const p of path) {
      sumX += p[0];
      sumY += p[1];
    }
    return [sumX / path.length, sumY / path.length];
  }

  getBoundingBox(): [number, number, number, number] {
    const path = this.getPath();
    if (path.length === 0) return [0, 0, 0, 0];

    let minX = Infinity, minY = Infinity;
    let maxX = -Infinity, maxY = -Infinity;

    for (const p of path) {
      minX = Math.min(minX, p[0]);
      minY = Math.min(minY, p[1]);
      maxX = Math.max(maxX, p[0]);
      maxY = Math.max(maxY, p[1]);
    }

    return [minX, minY, maxX, maxY];
  }

  /**
   * Get the total length of the arrow path in kilometers
   */
  getLength(): number {
    const path = this.getPath();
    const line = turf.lineString(path);
    return turf.length(line, { units: 'kilometers' });
  }

  /**
   * Static factory method to create from GeoJSON
   */
  static fromGeoJSON(feature: Feature<LineString>): ArrowObject | null {
    if (feature.geometry.type !== 'LineString') return null;

    const props = feature.properties || {};
    const controlPoints = props.controlPoints || feature.geometry.coordinates;

    return new ArrowObject(
      (feature.id as string) || `arrow-${Date.now()}`,
      controlPoints,
      {
        splineType: props.splineType || 'catmull-rom',
        tension: props.tension || 0.5,
        color: props.color || '#ef4444',
        strokeWidth: props.strokeWidth || 6,
        arrowheadSize: props.arrowheadSize || 0.01,
        densification: props.densification || 20
      }
    );
  }
}
