import type { Feature, Polygon, MultiPolygon, Position } from 'geojson';
import { ArrowObject } from './objects/ArrowObject';
import { ZoneObject } from './objects/ZoneObject';
import { FrontLineObject } from './objects/FrontLineObject';
import { NuclearBlastObject } from './objects/NuclearBlastObject';
import { dependencyGraph, DependencyGraph } from './dependency/DependencyGraph';
import { booleanOperation, unionAll, differenceAll } from './algorithms/boolean';
import { generateSpline } from './algorithms/splines';
import { createCircle, createConcentricRings } from './algorithms/offsets';
import type {
  ArrowOptions,
  ArrowResult,
  BlastParams,
  BlastResult,
  BooleanOperation,
  FrontLineOptions,
  SplineType
} from './types';

/**
 * GeometryEngine - Main facade for all geometry operations
 * 
 * Design principles:
 * - Pure logic layer - NO UI coupling
 * - Accepts GeoJSON, outputs GeoJSON
 * - All operations are synchronous and deterministic
 * - Side-effect free (doesn't modify inputs)
 */
export class GeometryEngine {
  private arrows: Map<string, ArrowObject> = new Map();
  private zones: Map<string, ZoneObject> = new Map();
  private frontLines: Map<string, FrontLineObject> = new Map();
  private blasts: Map<string, NuclearBlastObject> = new Map();
  private depGraph: DependencyGraph;

  constructor(customDepGraph?: DependencyGraph) {
    this.depGraph = customDepGraph || dependencyGraph;
  }

  // ============================================
  // ARROW OPERATIONS
  // ============================================

  /**
   * Create a new spline-based arrow
   */
  createArrow(
    id: string,
    controlPoints: Position[],
    options?: Partial<ArrowOptions>
  ): ArrowResult {
    const arrow = new ArrowObject(id, controlPoints, options);
    this.arrows.set(id, arrow);
    return arrow.getArrowResult();
  }

  /**
   * Update an existing arrow's control points
   */
  updateArrow(id: string, controlPoints: Position[]): ArrowResult | null {
    const arrow = this.arrows.get(id);
    if (!arrow) return null;

    arrow.setControlPoints(controlPoints);
    return arrow.getArrowResult();
  }

  /**
   * Update a single control point of an arrow
   */
  updateArrowControlPoint(id: string, index: number, position: Position): ArrowResult | null {
    const arrow = this.arrows.get(id);
    if (!arrow) return null;

    arrow.updateControlPoint(index, position);
    return arrow.getArrowResult();
  }

  /**
   * Get arrow result by ID
   */
  getArrow(id: string): ArrowResult | null {
    const arrow = this.arrows.get(id);
    return arrow ? arrow.getArrowResult() : null;
  }

  /**
   * Delete an arrow
   */
  deleteArrow(id: string): boolean {
    return this.arrows.delete(id);
  }

  /**
   * Generate a spline from points (standalone, without creating an object)
   */
  generateSpline(
    points: Position[],
    type: SplineType = 'catmull-rom',
    options?: { tension?: number; segments?: number }
  ): Position[] {
    return generateSpline(points, type, options);
  }

  // ============================================
  // ZONE OPERATIONS
  // ============================================

  /**
   * Create a new zone from geometry
   */
  createZone(id: string, geometry: Polygon | MultiPolygon): ZoneObject {
    const zone = new ZoneObject(id, geometry);
    this.zones.set(id, zone);
    return zone;
  }

  /**
   * Create a zone from a circle
   */
  createCircularZone(id: string, center: Position, radiusKm: number): ZoneObject {
    const zone = ZoneObject.fromCircle(center, radiusKm, id);
    this.zones.set(id, zone);
    return zone;
  }

  /**
   * Get a zone by ID
   */
  getZone(id: string): ZoneObject | undefined {
    return this.zones.get(id);
  }

  /**
   * Delete a zone and its dependents
   */
  deleteZone(id: string): boolean {
    // Remove dependent front lines
    const dependents = this.depGraph.getDependents(id);
    for (const depId of dependents) {
      this.frontLines.delete(depId);
    }
    
    this.depGraph.removeObject(id);
    return this.zones.delete(id);
  }

  /**
   * Perform boolean operation on two zones
   */
  performBoolean(
    operation: BooleanOperation,
    subjectId: string,
    clipId: string
  ): Feature<Polygon | MultiPolygon> | null {
    const subject = this.zones.get(subjectId);
    const clip = this.zones.get(clipId);

    if (!subject || !clip) return null;

    return booleanOperation(operation, subject.toGeoJSON(), clip.toGeoJSON());
  }

  /**
   * Perform boolean on raw GeoJSON features
   */
  performBooleanRaw(
    operation: BooleanOperation,
    subject: Feature<Polygon | MultiPolygon>,
    clip: Feature<Polygon | MultiPolygon>
  ): Feature<Polygon | MultiPolygon> | null {
    return booleanOperation(operation, subject, clip);
  }

  /**
   * Union multiple zones
   */
  unionZones(ids: string[]): Feature<Polygon | MultiPolygon> | null {
    const features = ids
      .map(id => this.zones.get(id))
      .filter((z): z is ZoneObject => z !== undefined)
      .map(z => z.toGeoJSON());

    return unionAll(features);
  }

  /**
   * Subtract multiple zones from a subject
   */
  differenceZones(subjectId: string, clipIds: string[]): Feature<Polygon | MultiPolygon> | null {
    const subject = this.zones.get(subjectId);
    if (!subject) return null;

    const clips = clipIds
      .map(id => this.zones.get(id))
      .filter((z): z is ZoneObject => z !== undefined)
      .map(z => z.toGeoJSON());

    return differenceAll(subject.toGeoJSON(), clips);
  }

  // ============================================
  // FRONT LINE OPERATIONS
  // ============================================

  /**
   * Create a front line derived from a zone
   */
  createFrontLine(
    id: string,
    zoneId: string,
    options?: Partial<FrontLineOptions>
  ): FrontLineObject | null {
    const zone = this.zones.get(zoneId);
    if (!zone) return null;

    const frontLine = FrontLineObject.fromZone(zone.toGeoJSON(), id, options);
    if (!frontLine) return null;

    this.frontLines.set(id, frontLine);
    this.depGraph.register(id, zoneId, 'frontline');

    return frontLine;
  }

  /**
   * Get a front line by ID
   */
  getFrontLine(id: string): FrontLineObject | undefined {
    return this.frontLines.get(id);
  }

  /**
   * Delete a front line
   */
  deleteFrontLine(id: string): boolean {
    this.depGraph.removeObject(id);
    return this.frontLines.delete(id);
  }

  /**
   * Recalculate all front lines derived from a zone
   */
  recalculateFrontLines(zoneId: string): void {
    const zone = this.zones.get(zoneId);
    if (!zone) return;

    const dependents = this.depGraph.getDependents(zoneId);
    for (const depId of dependents) {
      const frontLine = this.frontLines.get(depId);
      if (frontLine) {
        frontLine.recalculate(zone.toGeoJSON());
      }
    }
  }

  // ============================================
  // NUCLEAR BLAST OPERATIONS
  // ============================================

  /**
   * Create a nuclear blast model
   */
  createBlast(id: string, params: BlastParams): BlastResult {
    const blast = new NuclearBlastObject(id, params);
    this.blasts.set(id, blast);
    return blast.getResult();
  }

  /**
   * Update blast parameters
   */
  updateBlast(id: string, params: Partial<BlastParams>): BlastResult | null {
    const blast = this.blasts.get(id);
    if (!blast) return null;

    if (params.yieldKt !== undefined) {
      blast.setYield(params.yieldKt);
    }
    if (params.position !== undefined) {
      blast.setPosition(params.position);
    }
    if (params.burstType !== undefined) {
      blast.setBurstType(params.burstType);
    }

    return blast.getResult();
  }

  /**
   * Get blast result by ID
   */
  getBlast(id: string): BlastResult | null {
    const blast = this.blasts.get(id);
    return blast ? blast.getResult() : null;
  }

  /**
   * Get blast zone features for rendering
   */
  getBlastZoneFeatures(id: string): Feature<Polygon>[] {
    const blast = this.blasts.get(id);
    return blast ? blast.getZoneFeatures() : [];
  }

  /**
   * Delete a blast
   */
  deleteBlast(id: string): boolean {
    return this.blasts.delete(id);
  }

  /**
   * Create a preset blast
   */
  createPresetBlast(preset: 'tactical' | 'hiroshima' | 'strategic' | 'tsar', position: Position): BlastResult {
    const blast = NuclearBlastObject.createPreset(preset, position);
    this.blasts.set(blast.id, blast);
    return blast.getResult();
  }

  // ============================================
  // UTILITY OPERATIONS
  // ============================================

  /**
   * Create a circle polygon
   */
  createCircle(center: Position, radiusKm: number): Feature<Polygon> {
    return createCircle(center, radiusKm);
  }

  /**
   * Create concentric rings
   */
  createRings(center: Position, radii: number[]): Feature<Polygon>[] {
    return createConcentricRings(center, radii);
  }

  /**
   * Clear all geometry objects
   */
  clear(): void {
    this.arrows.clear();
    this.zones.clear();
    this.frontLines.clear();
    this.blasts.clear();
    this.depGraph.clear();
  }

  /**
   * Get dependency graph statistics
   */
  getStats(): {
    arrows: number;
    zones: number;
    frontLines: number;
    blasts: number;
    dependencies: { nodes: number; edges: number; maxDepth: number };
  } {
    return {
      arrows: this.arrows.size,
      zones: this.zones.size,
      frontLines: this.frontLines.size,
      blasts: this.blasts.size,
      dependencies: this.depGraph.getStats()
    };
  }

  /**
   * Export all objects as GeoJSON FeatureCollection
   */
  exportAll(): GeoJSON.FeatureCollection {
    const features: GeoJSON.Feature[] = [];

    for (const arrow of this.arrows.values()) {
      features.push(arrow.toGeoJSON());
    }

    for (const zone of this.zones.values()) {
      features.push(zone.toGeoJSON());
    }

    for (const frontLine of this.frontLines.values()) {
      features.push(frontLine.toGeoJSON());
    }

    for (const blast of this.blasts.values()) {
      features.push(blast.toGeoJSON());
    }

    return {
      type: 'FeatureCollection',
      features
    };
  }
}

// Default singleton instance
export const geometryEngine = new GeometryEngine();

// Re-export types and objects for convenience
export { ArrowObject } from './objects/ArrowObject';
export { ZoneObject } from './objects/ZoneObject';
export { FrontLineObject } from './objects/FrontLineObject';
export { NuclearBlastObject } from './objects/NuclearBlastObject';
export { DependencyGraph, dependencyGraph } from './dependency/DependencyGraph';
export * from './types';
