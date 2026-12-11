// SQLite via the built-in node:sqlite module (no native build step).
// Every schema change goes through MIGRATIONS and is preceded by a backup copy of the database.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './config.js';

const MIGRATIONS = [
  // v1
  `CREATE TABLE progress(
     level_id TEXT PRIMARY KEY,
     instance INTEGER NOT NULL,
     unlocked_at INTEGER,
     completed_at INTEGER,
     hints_used INTEGER NOT NULL DEFAULT 0,
     solution_revealed_at INTEGER,
     attempts INTEGER NOT NULL DEFAULT 0
   );
   CREATE TABLE events(
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     ts INTEGER NOT NULL,
     level_id TEXT,
     type TEXT NOT NULL,
     detail TEXT
   );
   CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
   CREATE TABLE lab_state(key TEXT PRIMARY KEY, value TEXT NOT NULL);
   CREATE TABLE archive(
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     archived_at INTEGER NOT NULL,
     reason TEXT NOT NULL,
     data TEXT NOT NULL
   );
   INSERT INTO lab_state(key,value) VALUES('epoch','1');`,
  // v2 (milestone C): honest progress record, retry with explanations hidden, review schedule.
  // Existing completions are carried over as 'first' completions so nothing earlier is lost.
  `ALTER TABLE progress ADD COLUMN outside_help INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE progress ADD COLUMN retry_started_at INTEGER;
   ALTER TABLE progress ADD COLUMN retry_hints INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE progress ADD COLUMN retry_solution INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE progress ADD COLUMN retry_style TEXT;
   CREATE TABLE completions(
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     level_id TEXT NOT NULL,
     kind TEXT NOT NULL,
     instance INTEGER NOT NULL,
     ts INTEGER NOT NULL,
     hints_used INTEGER NOT NULL,
     solution_revealed INTEGER NOT NULL,
     outside_help INTEGER NOT NULL DEFAULT 0,
     style TEXT
   );
   CREATE INDEX completions_level ON completions(level_id, kind);
   CREATE TABLE reviews(
     level_id TEXT NOT NULL,
     step INTEGER NOT NULL,
     done_at INTEGER NOT NULL,
     style TEXT,
     PRIMARY KEY(level_id, step)
   );
   INSERT INTO completions(level_id,kind,instance,ts,hints_used,solution_revealed,outside_help)
     SELECT level_id,'first',instance,completed_at,hints_used,CASE WHEN solution_revealed_at IS NULL THEN 0 ELSE 1 END,0
     FROM progress WHERE completed_at IS NOT NULL;`,
];

export const BACKUP_DIR = path.join(DATA_DIR, 'backups');

export function backupDb(db, label) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const file = path.join(BACKUP_DIR, `ladder-${label}-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
  db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  const all = fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith('.db')).sort();
  for (const old of all.slice(0, Math.max(0, all.length - 20))) fs.unlinkSync(path.join(BACKUP_DIR, old));
  return file;
}

export function openDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(path.join(DATA_DIR, 'ladder.db'));
  db.exec('PRAGMA busy_timeout=3000;');
  // Look at the version before anything is changed, so a database from a newer release is left exactly as it was
  // (switching the journal mode would already rewrite its header).
  const cur = db.prepare('PRAGMA user_version').get().user_version;
  if (cur > MIGRATIONS.length) { db.close(); throw new Error(`database is from a newer version (${cur}); refusing to open it`); }
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
  if (cur < MIGRATIONS.length) {
    if (cur > 0) backupDb(db, `pre-migrate-v${cur}`);
    for (let v = cur; v < MIGRATIONS.length; v++) {
      db.exec('BEGIN');
      try {
        db.exec(MIGRATIONS[v]);
        db.exec(`PRAGMA user_version = ${v + 1}`);
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
    }
  }
  return db;
}
