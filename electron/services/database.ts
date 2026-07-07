import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

export class DatabaseService {
  private db: Database.Database | null = null;
  private dbPath: string;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
  }

  async initialize(): Promise<void> {
    const dir = path.dirname(this.dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    this.db = new Database(this.dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');

    this.createTables();
  }

  private createTables(): void {
    if (!this.db) throw new Error('Database not initialized');

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS drawings (
        id TEXT PRIMARY KEY,
        geometry_type TEXT NOT NULL,
        geometry TEXT NOT NULL,
        drawing_type TEXT NOT NULL,
        faction TEXT DEFAULT '',
        color TEXT DEFAULT '#ef4444',
        opacity REAL DEFAULT 0.5,
        stroke_width REAL DEFAULT 2,
        dash TEXT,
        note TEXT,
        locked INTEGER DEFAULT 0,
        tags TEXT DEFAULT '[]',
        bbox_min_x REAL,
        bbox_min_y REAL,
        bbox_max_x REAL,
        bbox_max_y REAL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `);

    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_drawings_bbox ON drawings (
        bbox_min_x, bbox_min_y, bbox_max_x, bbox_max_y
      )
    `);

    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_drawings_type ON drawings (drawing_type)
    `);

    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_drawings_faction ON drawings (faction)
    `);

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS events (
        id TEXT PRIMARY KEY,
        entity_id TEXT NOT NULL,
        action TEXT NOT NULL,
        payload TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        FOREIGN KEY (entity_id) REFERENCES drawings(id) ON DELETE CASCADE
      )
    `);

    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_events_entity ON events (entity_id)
    `);

    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_events_timestamp ON events (timestamp)
    `);

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS metadata (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )
    `);
  }

  getDb(): Database.Database {
    if (!this.db) throw new Error('Database not initialized');
    return this.db;
  }

  close(): void {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }

  prepareInsertDrawing() {
    return this.getDb().prepare(`
      INSERT INTO drawings (
        id, geometry_type, geometry, drawing_type, faction, color, opacity,
        stroke_width, dash, note, locked, tags, bbox_min_x, bbox_min_y,
        bbox_max_x, bbox_max_y, created_at, updated_at
      ) VALUES (
        @id, @geometry_type, @geometry, @drawing_type, @faction, @color, @opacity,
        @stroke_width, @dash, @note, @locked, @tags, @bbox_min_x, @bbox_min_y,
        @bbox_max_x, @bbox_max_y, @created_at, @updated_at
      )
    `);
  }

  prepareUpdateDrawing() {
    return this.getDb().prepare(`
      UPDATE drawings SET
        geometry = @geometry,
        geometry_type = @geometry_type,
        drawing_type = @drawing_type,
        faction = @faction,
        color = @color,
        opacity = @opacity,
        stroke_width = @stroke_width,
        dash = @dash,
        note = @note,
        locked = @locked,
        tags = @tags,
        bbox_min_x = @bbox_min_x,
        bbox_min_y = @bbox_min_y,
        bbox_max_x = @bbox_max_x,
        bbox_max_y = @bbox_max_y,
        updated_at = @updated_at
      WHERE id = @id
    `);
  }

  prepareDeleteDrawing() {
    return this.getDb().prepare('DELETE FROM drawings WHERE id = ?');
  }

  prepareInsertEvent() {
    return this.getDb().prepare(`
      INSERT INTO events (id, entity_id, action, payload, timestamp)
      VALUES (@id, @entity_id, @action, @payload, @timestamp)
    `);
  }
}
