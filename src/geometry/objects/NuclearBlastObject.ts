import * as turf from '@turf/turf';
import type { Feature, Polygon, Position } from 'geojson';
import { BaseGeometryObject } from './BaseGeometryObject';
import { ZoneObject } from './ZoneObject';
import type { BlastParams, BlastZone, BlastResult } from '../types';

/**
 * Reference radii for 1 kiloton air burst (approximate values)
 * Based on Glasstone & Dolan "The Effects of Nuclear Weapons"
 * All values in kilometers
 */
const REFERENCE_RADII_1KT = {
  fireball: 0.07,
  overpressure_20psi: 0.23,
  overpressure_5psi: 0.6,
  overpressure_1psi: 1.7,
  thermal_3rd: 0.5,
  thermal_2nd: 0.8,
  radiation_500rem: 0.9,
  radiation_100rem: 1.3
};

/**
 * Ground burst scaling factor (generally smaller radii for ground bursts)
 */
const GROUND_BURST_FACTOR = 0.8;

/**
 * Visual role for semantic rendering
 */
interface VisualRole {
  stroke: 'none' | 'solid' | 'dashed' | 'dotted';
  strokeWeight: number;
  fillOpacity: number;
  zIndex: number;
  isGlow?: boolean;  // For fireball - render as circle-layer with blur
  emoji: string;
}

/**
 * Zone metadata for each blast type with visual roles
 */
const ZONE_METADATA: Record<BlastZone['type'], { 
  description: string; 
  effects: string; 
  color: string; 
  opacity: number;
  visual: VisualRole;
}> = {
  fireball: {
    description: 'Fireball',
    effects: 'Complete vaporization of all matter',
    color: '#ffffff',
    opacity: 0.9,
    visual: {
      stroke: 'none',
      strokeWeight: 0,
      fillOpacity: 0,  // Rendered as glow, not fill
      zIndex: 100,
      isGlow: true,
      emoji: '🔥'
    }
  },
  overpressure_20psi: {
    description: '20 psi Overpressure',
    effects: 'Complete destruction of reinforced concrete structures',
    color: '#dc2626',
    opacity: 0.15,
    visual: {
      stroke: 'solid',
      strokeWeight: 4,
      fillOpacity: 0.15,
      zIndex: 90,
      emoji: '💀'
    }
  },
  overpressure_5psi: {
    description: '5 psi Overpressure',
    effects: 'Complete destruction of most buildings, severe injuries',
    color: '#f97316',
    opacity: 0.12,
    visual: {
      stroke: 'dashed',
      strokeWeight: 3,
      fillOpacity: 0.12,
      zIndex: 80,
      emoji: '🏚️'
    }
  },
  overpressure_1psi: {
    description: '1 psi Overpressure',
    effects: 'Window breakage, light structural damage',
    color: '#fbbf24',
    opacity: 0.08,
    visual: {
      stroke: 'dotted',
      strokeWeight: 2,
      fillOpacity: 0.08,
      zIndex: 70,
      emoji: '🪟'
    }
  },
  thermal_3rd: {
    description: 'Third Degree Burns',
    effects: 'Third degree burns to exposed skin, fires ignited',
    color: '#ef4444',
    opacity: 0.1,
    visual: {
      stroke: 'dashed',
      strokeWeight: 2,
      fillOpacity: 0.1,
      zIndex: 60,
      emoji: '🔥'
    }
  },
  thermal_2nd: {
    description: 'Second Degree Burns',
    effects: 'Second degree burns to exposed skin',
    color: '#fb923c',
    opacity: 0.08,
    visual: {
      stroke: 'dotted',
      strokeWeight: 1,
      fillOpacity: 0.08,
      zIndex: 50,
      emoji: '☀️'
    }
  },
  radiation_500rem: {
    description: '500 rem Radiation',
    effects: 'Lethal radiation dose (LD50)',
    color: '#22c55e',
    opacity: 0.1,
    visual: {
      stroke: 'solid',
      strokeWeight: 2,
      fillOpacity: 0.1,
      zIndex: 40,
      emoji: '☢️'
    }
  },
  radiation_100rem: {
    description: '100 rem Radiation',
    effects: 'Radiation sickness, increased cancer risk',
    color: '#4ade80',
    opacity: 0.05,
    visual: {
      stroke: 'dotted',
      strokeWeight: 1,
      fillOpacity: 0.05,
      zIndex: 30,
      emoji: '⚠️'
    }
  }
};

/**
 * Nuclear Blast geometry object
 * Calculates multiple concentric zones based on yield and burst type
 * Uses public scaling laws (Glasstone & Dolan)
 */
export class NuclearBlastObject extends BaseGeometryObject<Polygon> {
  private _params: BlastParams;
  private _zones: BlastZone[];
  private _zoneObjects: ZoneObject[];

  constructor(id: string, params: BlastParams) {
    // Create the outermost zone as the main geometry
    const outerRadius = calculateRadius(params.yieldKt, REFERENCE_RADII_1KT.overpressure_1psi, params.burstType);
    const outerCircle = turf.circle(params.position, outerRadius, { units: 'kilometers', steps: 64 });

    super(id, outerCircle.geometry, {
      geometryObjectType: 'blast',
      blastParams: params
    });

    this._params = { ...params };
    this._zones = [];
    this._zoneObjects = [];

    this.calculateAllZones();
  }

  get params(): BlastParams {
    return { ...this._params };
  }

  get zones(): BlastZone[] {
    return [...this._zones];
  }

  get zoneObjects(): ZoneObject[] {
    return [...this._zoneObjects];
  }

  get yieldKt(): number {
    return this._params.yieldKt;
  }

  get position(): Position {
    return [...this._params.position] as Position;
  }

  /**
   * Calculate radius based on yield scaling
   * Radius scales with the cube root of yield
   */
  private calculateRadius(referenceRadius: number): number {
    return calculateRadius(this._params.yieldKt, referenceRadius, this._params.burstType);
  }

  /**
   * Calculate all blast zones
   */
  private calculateAllZones(): void {
    this._zones = [];
    this._zoneObjects = [];

    const zoneTypes: BlastZone['type'][] = [
      'fireball',
      'overpressure_20psi',
      'overpressure_5psi',
      'overpressure_1psi',
      'thermal_3rd',
      'thermal_2nd',
      'radiation_500rem',
      'radiation_100rem'
    ];

    for (const type of zoneTypes) {
      const zone = this.calculateZone(type);
      if (zone) {
        this._zones.push(zone);
        this._zoneObjects.push(
          new ZoneObject(`${this._id}-${type}`, zone.geometry.geometry)
        );
      }
    }

    // Sort by radius (smallest first for rendering order)
    this._zones.sort((a, b) => a.radiusKm - b.radiusKm);
  }

  /**
   * Calculate a specific zone type
   */
  private calculateZone(type: BlastZone['type']): BlastZone | null {
    const referenceRadius = REFERENCE_RADII_1KT[type];
    if (!referenceRadius) return null;

    const radius = this.calculateRadius(referenceRadius);
    const metadata = ZONE_METADATA[type];

    const circle = turf.circle(this._params.position, radius, {
      units: 'kilometers',
      steps: 64
    });

    return {
      type,
      radiusKm: radius,
      geometry: circle,
      metadata
    };
  }

  /**
   * Update yield and recalculate all zones
   */
  setYield(yieldKt: number): void {
    this._params.yieldKt = yieldKt;
    this._metadata.blastParams = { ...this._params };
    this.calculateAllZones();
    this.updateMainGeometry();
    this.markDirty();
  }

  /**
   * Update position and recalculate all zones
   */
  setPosition(position: Position): void {
    this._params.position = position;
    this._metadata.blastParams = { ...this._params };
    this.calculateAllZones();
    this.updateMainGeometry();
    this.markDirty();
  }

  /**
   * Update burst type and recalculate all zones
   */
  setBurstType(burstType: 'air' | 'ground'): void {
    this._params.burstType = burstType;
    this._metadata.blastParams = { ...this._params };
    this.calculateAllZones();
    this.updateMainGeometry();
    this.markDirty();
  }

  /**
   * Update the main geometry to match outermost zone
   */
  private updateMainGeometry(): void {
    const outerRadius = this.calculateRadius(REFERENCE_RADII_1KT.overpressure_1psi);
    const outerCircle = turf.circle(this._params.position, outerRadius, { units: 'kilometers', steps: 64 });
    this._geometry = outerCircle.geometry;
  }

  /**
   * Get all zone geometries for rendering
   */
  getZoneFeatures(): Feature<Polygon>[] {
    return this._zones.map(zone => ({
      type: 'Feature' as const,
      id: `${this._id}-${zone.type}`,
      geometry: zone.geometry.geometry,
      properties: {
        type: zone.type,
        radiusKm: zone.radiusKm,
        ...zone.metadata
      }
    }));
  }

  /**
   * Get the blast result for rendering
   */
  getResult(): BlastResult {
    return {
      zones: this._zones,
      groundZero: this._params.position,
      yieldKt: this._params.yieldKt
    };
  }

  /**
   * Get a specific zone by type
   */
  getZone(type: BlastZone['type']): BlastZone | undefined {
    return this._zones.find(z => z.type === type);
  }

  /**
   * Get zones for rendering (ordered from largest to smallest for correct layering)
   */
  getRenderOrder(): BlastZone[] {
    return [...this._zones].sort((a, b) => b.radiusKm - a.radiusKm);
  }

  // BaseGeometryObject implementation

  toGeoJSON(): Feature<Polygon> {
    return {
      type: 'Feature',
      id: this._id,
      geometry: this._geometry,
      properties: {
        geometryObjectType: 'blast',
        blastParams: this._params,
        zones: this._zones.map(z => ({
          type: z.type,
          radiusKm: z.radiusKm,
          ...z.metadata
        }))
      }
    };
  }

  updateGeometry(geometry: Polygon): void {
    this._geometry = geometry;
    this.markDirty();
  }

  clone(): NuclearBlastObject {
    return new NuclearBlastObject(
      `${this._id}-clone`,
      { ...this._params }
    );
  }

  isValid(): boolean {
    return this._params.yieldKt > 0 && this._zones.length > 0;
  }

  getCentroid(): Position {
    return [...this._params.position] as Position;
  }

  getBoundingBox(): [number, number, number, number] {
    return turf.bbox(this.toGeoJSON()) as [number, number, number, number];
  }

  /**
   * Get total affected area in square kilometers
   */
  getTotalArea(): number {
    const outerZone = this._zones.find(z => z.type === 'overpressure_1psi');
    if (!outerZone) return 0;
    return Math.PI * outerZone.radiusKm * outerZone.radiusKm;
  }

  /**
   * Get lethal area (500rem radiation or 5psi overpressure, whichever is larger)
   */
  getLethalArea(): number {
    const radiation = this._zones.find(z => z.type === 'radiation_500rem');
    const overpressure = this._zones.find(z => z.type === 'overpressure_5psi');

    const radiationRadius = radiation?.radiusKm || 0;
    const overpressureRadius = overpressure?.radiusKm || 0;
    const maxRadius = Math.max(radiationRadius, overpressureRadius);

    return Math.PI * maxRadius * maxRadius;
  }

  /**
   * Static factory to create common yield presets
   */
  static createPreset(preset: 'tactical' | 'hiroshima' | 'strategic' | 'tsar', position: Position): NuclearBlastObject {
    const yields: Record<string, number> = {
      tactical: 0.3,      // 0.3 kt - small tactical
      hiroshima: 15,      // 15 kt - Little Boy
      strategic: 500,     // 500 kt - typical ICBM warhead
      tsar: 50000         // 50 Mt - Tsar Bomba
    };

    return new NuclearBlastObject(`blast-${preset}-${Date.now()}`, {
      yieldKt: yields[preset] || 15,
      burstType: 'air',
      position
    });
  }
}

/**
 * Calculate radius based on yield scaling
 * Radius scales with the cube root of yield: R = R0 * (Y/Y0)^(1/3)
 */
function calculateRadius(yieldKt: number, referenceRadius: number, burstType: 'air' | 'ground'): number {
  const scaledRadius = referenceRadius * Math.pow(yieldKt, 1 / 3);
  return burstType === 'ground' ? scaledRadius * GROUND_BURST_FACTOR : scaledRadius;
}
