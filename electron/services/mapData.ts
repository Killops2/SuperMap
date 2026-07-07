import { DatabaseService } from './database';
import { v4 as uuidv4 } from 'uuid';
import * as turf from '@turf/turf';
import fs from 'fs/promises';

export interface DrawingFeature {
  id: string;
  type: 'Feature';
  geometry: GeoJSON.Geometry;
  properties: {
    drawingType: 'occupation' | 'frontline' | 'buffer' | 'marker' | 'note' | 'freehand';
    faction: string;
    color: string;
    opacity: number;
    strokeWidth: number;
    dash?: number[];
    note?: string;
    locked: boolean;
    tags: string[];
    createdAt: string;
    updatedAt: string;
  };
}

interface DrawingRow {
  id: string;
  geometry_type: string;
  geometry: string;
  drawing_type: string;
  faction: string;
  color: string;
  opacity: number;
  stroke_width: number;
  dash: string | null;
  note: string | null;
  locked: number;
  tags: string;
  bbox_min_x: number;
  bbox_min_y: number;
  bbox_max_x: number;
  bbox_max_y: number;
  created_at: string;
  updated_at: string;
}

export class MapDataService {
  private db: DatabaseService;

  constructor(db: DatabaseService) {
    this.db = db;
  }

  private calculateBbox(geometry: GeoJSON.Geometry): [number, number, number, number] {
    try {
      const feature: GeoJSON.Feature = { type: 'Feature', geometry, properties: {} };
      const bbox = turf.bbox(feature);
      return bbox as [number, number, number, number];
    } catch {
      return [-180, -90, 180, 90];
    }
  }

  private rowToFeature(row: DrawingRow): DrawingFeature {
    return {
      id: row.id,
      type: 'Feature',
      geometry: JSON.parse(row.geometry),
      properties: {
        drawingType: row.drawing_type as DrawingFeature['properties']['drawingType'],
        faction: row.faction,
        color: row.color,
        opacity: row.opacity,
        strokeWidth: row.stroke_width,
        dash: row.dash ? JSON.parse(row.dash) : undefined,
        note: row.note || undefined,
        locked: Boolean(row.locked),
        tags: JSON.parse(row.tags),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      },
    };
  }

  private featureToRow(feature: DrawingFeature): Record<string, unknown> {
    const bbox = this.calculateBbox(feature.geometry);
    const now = new Date().toISOString();

    return {
      id: feature.id,
      geometry_type: feature.geometry.type,
      geometry: JSON.stringify(feature.geometry),
      drawing_type: feature.properties.drawingType,
      faction: feature.properties.faction || '',
      color: feature.properties.color || '#ef4444',
      opacity: feature.properties.opacity ?? 0.5,
      stroke_width: feature.properties.strokeWidth ?? 2,
      dash: feature.properties.dash ? JSON.stringify(feature.properties.dash) : null,
      note: feature.properties.note || null,
      locked: feature.properties.locked ? 1 : 0,
      tags: JSON.stringify(feature.properties.tags || []),
      bbox_min_x: bbox[0],
      bbox_min_y: bbox[1],
      bbox_max_x: bbox[2],
      bbox_max_y: bbox[3],
      created_at: feature.properties.createdAt || now,
      updated_at: now,
    };
  }

  async createDrawing(feature: DrawingFeature): Promise<DrawingFeature> {
    const id = feature.id || uuidv4();
    const now = new Date().toISOString();
    
    const completeFeature: DrawingFeature = {
      ...feature,
      id,
      properties: {
        ...feature.properties,
        createdAt: now,
        updatedAt: now,
      },
    };

    const row = this.featureToRow(completeFeature);
    const stmt = this.db.prepareInsertDrawing();
    stmt.run(row);

    this.logEvent(id, 'create', completeFeature);

    return completeFeature;
  }

  async updateDrawing(id: string, patch: Partial<DrawingFeature['properties']> & { geometry?: GeoJSON.Geometry }): Promise<DrawingFeature | null> {
    const existing = await this.getDrawing(id);
    if (!existing) return null;

    const updated: DrawingFeature = {
      ...existing,
      geometry: patch.geometry || existing.geometry,
      properties: {
        ...existing.properties,
        ...patch,
        updatedAt: new Date().toISOString(),
      },
    };

    const row = this.featureToRow(updated);
    const stmt = this.db.prepareUpdateDrawing();
    stmt.run(row);

    this.logEvent(id, 'update', { before: existing, after: updated });

    return updated;
  }

  async deleteDrawing(id: string): Promise<boolean> {
    const existing = await this.getDrawing(id);
    if (!existing) return false;

    const stmt = this.db.prepareDeleteDrawing();
    const result = stmt.run(id);

    this.logEvent(id, 'delete', existing);

    return result.changes > 0;
  }

  async getDrawing(id: string): Promise<DrawingFeature | null> {
    const row = this.db.getDb().prepare('SELECT * FROM drawings WHERE id = ?').get(id) as DrawingRow | undefined;
    if (!row) return null;
    return this.rowToFeature(row);
  }

  async listDrawings(filters?: {
    bounds?: [number, number, number, number];
    drawingType?: string;
    faction?: string;
    tags?: string[];
  }): Promise<DrawingFeature[]> {
    let query = 'SELECT * FROM drawings WHERE 1=1';
    const params: unknown[] = [];

    if (filters?.bounds) {
      const [minX, minY, maxX, maxY] = filters.bounds;
      query += ` AND bbox_max_x >= ? AND bbox_min_x <= ? AND bbox_max_y >= ? AND bbox_min_y <= ?`;
      params.push(minX, maxX, minY, maxY);
    }

    if (filters?.drawingType) {
      query += ` AND drawing_type = ?`;
      params.push(filters.drawingType);
    }

    if (filters?.faction) {
      query += ` AND faction = ?`;
      params.push(filters.faction);
    }

    query += ' ORDER BY created_at DESC';

    const rows = this.db.getDb().prepare(query).all(...params) as DrawingRow[];
    let features = rows.map(row => this.rowToFeature(row));

    if (filters?.tags && filters.tags.length > 0) {
      features = features.filter(f => 
        filters.tags!.some(tag => f.properties.tags.includes(tag))
      );
    }

    return features;
  }

  async bulkUpdateDrawings(updates: Array<{ id: string; patch: Record<string, unknown> }>): Promise<number> {
    const db = this.db.getDb();
    let count = 0;

    const transaction = db.transaction(() => {
      for (const { id, patch } of updates) {
        const existing = db.prepare('SELECT * FROM drawings WHERE id = ?').get(id) as DrawingRow | undefined;
        if (!existing) continue;

        const feature = this.rowToFeature(existing);
        const updated: DrawingFeature = {
          ...feature,
          geometry: (patch.geometry as GeoJSON.Geometry) || feature.geometry,
          properties: {
            ...feature.properties,
            ...(patch as Partial<DrawingFeature['properties']>),
            updatedAt: new Date().toISOString(),
          },
        };

        const row = this.featureToRow(updated);
        this.db.prepareUpdateDrawing().run(row);
        count++;
      }
    });

    transaction();
    return count;
  }

  private logEvent(entityId: string, action: 'create' | 'update' | 'delete', payload: unknown): void {
    const stmt = this.db.prepareInsertEvent();
    stmt.run({
      id: uuidv4(),
      entity_id: entityId,
      action,
      payload: JSON.stringify(payload),
      timestamp: new Date().toISOString(),
    });
  }

  async listEvents(entityId?: string, limit = 100): Promise<Array<{
    id: string;
    entityId: string;
    action: string;
    payload: unknown;
    timestamp: string;
  }>> {
    let query = 'SELECT * FROM events';
    const params: unknown[] = [];

    if (entityId) {
      query += ' WHERE entity_id = ?';
      params.push(entityId);
    }

    query += ' ORDER BY timestamp DESC LIMIT ?';
    params.push(limit);

    const rows = this.db.getDb().prepare(query).all(...params) as Array<{
      id: string;
      entity_id: string;
      action: string;
      payload: string;
      timestamp: string;
    }>;

    return rows.map(row => ({
      id: row.id,
      entityId: row.entity_id,
      action: row.action,
      payload: JSON.parse(row.payload),
      timestamp: row.timestamp,
    }));
  }

  async getStateAtTime(timestamp: string): Promise<DrawingFeature[]> {
    const events = this.db.getDb().prepare(`
      SELECT * FROM events 
      WHERE timestamp <= ? 
      ORDER BY timestamp ASC
    `).all(timestamp) as Array<{
      id: string;
      entity_id: string;
      action: string;
      payload: string;
      timestamp: string;
    }>;

    const state = new Map<string, DrawingFeature>();

    for (const event of events) {
      const payload = JSON.parse(event.payload);
      
      switch (event.action) {
        case 'create':
          state.set(event.entity_id, payload);
          break;
        case 'update':
          if (payload.after) {
            state.set(event.entity_id, payload.after);
          }
          break;
        case 'delete':
          state.delete(event.entity_id);
          break;
      }
    }

    return Array.from(state.values());
  }

  async exportToGeoJSON(filePath: string): Promise<void> {
    const features = await this.listDrawings();
    const geojson: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: features.map(f => ({
        type: 'Feature',
        id: f.id,
        geometry: f.geometry,
        properties: f.properties,
      })),
    };

    await fs.writeFile(filePath, JSON.stringify(geojson, null, 2), 'utf-8');
  }

  async importFromGeoJSON(filePath: string): Promise<number> {
    const content = await fs.readFile(filePath, 'utf-8');
    const geojson = JSON.parse(content) as GeoJSON.FeatureCollection;

    let count = 0;
    const db = this.db.getDb();

    const transaction = db.transaction(() => {
      for (const feature of geojson.features) {
        if (!feature.geometry) continue;

        const drawingFeature: DrawingFeature = {
          id: (feature.id as string) || uuidv4(),
          type: 'Feature',
          geometry: feature.geometry,
          properties: {
            drawingType: feature.properties?.drawingType || 'occupation',
            faction: feature.properties?.faction || '',
            color: feature.properties?.color || '#ef4444',
            opacity: feature.properties?.opacity ?? 0.5,
            strokeWidth: feature.properties?.strokeWidth ?? 2,
            dash: feature.properties?.dash,
            note: feature.properties?.note,
            locked: feature.properties?.locked ?? false,
            tags: feature.properties?.tags || [],
            createdAt: feature.properties?.createdAt || new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        };

        const row = this.featureToRow(drawingFeature);
        
        try {
          this.db.prepareInsertDrawing().run(row);
        } catch {
          this.db.prepareUpdateDrawing().run(row);
        }
        
        count++;
      }
    });

    transaction();
    return count;
  }
}
