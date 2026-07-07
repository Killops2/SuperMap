import type { Feature, Geometry, Position } from 'geojson';
import type { GeometryObjectMetadata } from '../types';

/**
 * Abstract base class for all geometry objects
 * Provides common interface for geometry manipulation
 */
export abstract class BaseGeometryObject<G extends Geometry = Geometry> {
  protected _id: string;
  protected _geometry: G;
  protected _metadata: GeometryObjectMetadata;
  protected _isDirty: boolean = false;

  constructor(id: string, geometry: G, metadata: GeometryObjectMetadata = {}) {
    this._id = id;
    this._geometry = geometry;
    this._metadata = metadata;
  }

  get id(): string {
    return this._id;
  }

  get geometry(): G {
    return this._geometry;
  }

  get metadata(): GeometryObjectMetadata {
    return this._metadata;
  }

  get isDirty(): boolean {
    return this._isDirty;
  }

  /**
   * Mark the object as needing recalculation
   */
  markDirty(): void {
    this._isDirty = true;
  }

  /**
   * Mark the object as up-to-date
   */
  markClean(): void {
    this._isDirty = false;
  }

  /**
   * Convert to GeoJSON Feature for rendering/storage
   */
  abstract toGeoJSON(): Feature<G>;

  /**
   * Update the geometry
   */
  abstract updateGeometry(geometry: G): void;

  /**
   * Get dependencies (IDs of objects this depends on)
   */
  getDependencies(): string[] {
    return this._metadata.dependencies || [];
  }

  /**
   * Check if this object depends on another
   */
  dependsOn(id: string): boolean {
    return this.getDependencies().includes(id);
  }

  /**
   * Add a dependency
   */
  addDependency(id: string): void {
    if (!this._metadata.dependencies) {
      this._metadata.dependencies = [];
    }
    if (!this._metadata.dependencies.includes(id)) {
      this._metadata.dependencies.push(id);
    }
  }

  /**
   * Remove a dependency
   */
  removeDependency(id: string): void {
    if (this._metadata.dependencies) {
      this._metadata.dependencies = this._metadata.dependencies.filter(d => d !== id);
    }
  }

  /**
   * Clone the object
   */
  abstract clone(): BaseGeometryObject<G>;

  /**
   * Validate the geometry
   */
  abstract isValid(): boolean;

  /**
   * Get the centroid of the geometry
   */
  abstract getCentroid(): Position;

  /**
   * Get bounding box [minX, minY, maxX, maxY]
   */
  abstract getBoundingBox(): [number, number, number, number];
}

/**
 * Type guard to check if an object is a BaseGeometryObject
 */
export function isGeometryObject(obj: unknown): obj is BaseGeometryObject {
  return obj instanceof BaseGeometryObject;
}
