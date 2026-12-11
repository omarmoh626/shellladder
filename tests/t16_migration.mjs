// Database migration: a version-1 progress database (as shipped up to milestone B) is opened by the current code.
// Expected: a backup is written first, nothing is lost, new tables are filled from what is known, a failed
// migration rolls back completely, and a database from a NEWER version is refused untouched.
// Runs inside the app container, on throw-away copies under /tmp. It never touches /data.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { check, finish } from './lib.mjs';

// Frozen copy of the version-1 schema exactly as it shipped. Do not "fix" this when the code changes.
const V1 = `
CREATE TABLE progress(level_id TEXT PRIMARY KEY, instance INTEGER NOT NULL, unlocked_at INTEGER, completed_at INTEGER,
  hints_used INTEGER NOT NULL DEFAULT 0, solution_revealed_at INTEGER, attempts INTEGER NOT NULL DEFAULT 0);
CREATE TABLE events(id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, level_id TEXT, type TEXT NOT NULL, detail TEXT);
CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE lab_state(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE archive(id INTEGER PRIMARY KEY AUTOINCREMENT, archived_at INTEGER NOT NULL, reason TEXT NOT NULL, data TEXT NOT NULL);
INSERT INTO lab_state(key,value) VALUES('epoch','1');
PRAGMA user_version = 1;`;

function makeV1(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(path.join(dir, 'ladder.db'));
  db.exec(V1);
  db.exec("UPDATE lab_state SET value='3' WHERE key='epoch'");
  db.exec(`INSERT INTO progress VALUES('L00',3,1000,2000,2,2500,4),('L01',3,2000,3000,0,NULL,1),('L02',3,3000,NULL,1,NULL,0)`);
  db.exec(`INSERT INTO events(ts,level_id,type,detail) VALUES(1000,'L00','unlock',NULL),(2000,'L00','complete',NULL),(2500,'L00','hint','2')`);
  db.exec(`INSERT INTO settings VALUES('fontSize','18'),('termHeight','tall')`);
  db.exec(`INSERT INTO archive(archived_at,reason,data) VALUES(500,'reset-all','{"progress":[],"events":[]}')`);
  db.close();
}
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
function open(dir) {
  const code = `import { openDb } from '/app/src/db.js'; const db = openDb(); console.log('ver=' + db.prepare('PRAGMA user_version').get().user_version); db.close();`;
  try {
    const out = execFileSync('node', ['--input-type=module', '-e', code], { env: { ...process.env, LADDER_DATA: dir }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { ok: true, out };
  } catch (e) { return { ok: false, err: `${e.stderr || ''}${e.message}` }; }
}
const backups = (dir) => (fs.existsSync(path.join(dir, 'backups')) ? fs.readdirSync(path.join(dir, 'backups')).filter((f) => f.endsWith('.db')) : []);

console.log('\n== a version-1 database is migrated, with a backup first');
{
  const dir = '/tmp/mig-ok';
  makeV1(dir);
  const r = open(dir);
  check('the current code opens a version-1 database', r.ok && /ver=2/.test(r.out), r.err || r.out);
  const bk = backups(dir);
  check('exactly one backup named pre-migrate-v1 was written', bk.length === 1 && /pre-migrate-v1/.test(bk[0]), bk.join());
  const b = new DatabaseSync(path.join(dir, 'backups', bk[0]), { readOnly: true });
  check('the backup is a complete version-1 copy (3 progress rows, old schema, no new tables)',
    b.prepare('SELECT COUNT(*) n FROM progress').get().n === 3 && b.prepare('PRAGMA user_version').get().user_version === 1
    && !b.prepare("SELECT name FROM sqlite_master WHERE name='completions'").get());
  b.close();
  const db = new DatabaseSync(path.join(dir, 'ladder.db'));
  const p = db.prepare('SELECT * FROM progress ORDER BY level_id').all();
  check('every progress row survived unchanged (instance, times, hints, attempts)',
    p.length === 3 && p[0].instance === 3 && p[0].completed_at === 2000 && p[0].hints_used === 2 && p[0].solution_revealed_at === 2500 && p[0].attempts === 4
    && p[1].completed_at === 3000 && p[2].completed_at === null && p[2].hints_used === 1);
  check('the new columns start with neutral values', p.every((x) => x.outside_help === 0 && x.retry_started_at === null && x.retry_hints === 0 && x.retry_solution === 0 && x.retry_style === null));
  const comp = db.prepare('SELECT * FROM completions ORDER BY level_id').all();
  check('existing solves became "first" completions with their real time, hints and solution flag',
    comp.length === 2 && comp[0].level_id === 'L00' && comp[0].kind === 'first' && comp[0].ts === 2000 && comp[0].hints_used === 2 && comp[0].solution_revealed === 1 && comp[0].instance === 3
    && comp[1].level_id === 'L01' && comp[1].solution_revealed === 0 && comp[1].hints_used === 0, JSON.stringify(comp));
  check('an unsolved level got no completion record', !comp.some((x) => x.level_id === 'L02'));
  check('events, settings, archive and the epoch are unchanged',
    db.prepare('SELECT COUNT(*) n FROM events').get().n === 3 && db.prepare("SELECT value FROM settings WHERE key='fontSize'").get().value === '18'
    && db.prepare('SELECT COUNT(*) n FROM archive').get().n === 1 && db.prepare("SELECT value FROM lab_state WHERE key='epoch'").get().value === '3');
  db.close();
  const r2 = open(dir);
  check('opening it again changes nothing and writes no second backup', r2.ok && backups(dir).length === 1);
}

console.log('\n== a migration that fails rolls back completely');
{
  const dir = '/tmp/mig-fail';
  makeV1(dir);
  // A table of the same name already exists, so the migration cannot finish.
  const d = new DatabaseSync(path.join(dir, 'ladder.db'));
  d.exec('CREATE TABLE completions(x INTEGER)'); d.close();
  const r = open(dir);
  check('the open fails loudly instead of continuing on a half-migrated database', r.ok === false && /completions/.test(r.err), r.err.slice(0, 200));
  const db = new DatabaseSync(path.join(dir, 'ladder.db'));
  const cols = db.prepare('PRAGMA table_info(progress)').all().map((x) => x.name);
  check('the database is still version 1 and none of the new columns remain', db.prepare('PRAGMA user_version').get().user_version === 1 && !cols.includes('outside_help'), cols.join());
  check('the progress data is intact', db.prepare('SELECT COUNT(*) n FROM progress').get().n === 3);
  check('the backup from before the attempt exists', backups(dir).length === 1);
  db.close();
}

console.log('\n== a database from a newer version is refused and left alone');
{
  const dir = '/tmp/mig-new';
  makeV1(dir);
  const d = new DatabaseSync(path.join(dir, 'ladder.db')); d.exec('PRAGMA user_version = 99'); d.close();
  const before = sha(path.join(dir, 'ladder.db'));
  const r = open(dir);
  check('opening is refused with a clear message', r.ok === false && /newer version/.test(r.err), r.err.slice(0, 160));
  check('the file was not modified and no backup or migration happened', sha(path.join(dir, 'ladder.db')) === before && backups(dir).length === 0);
}

for (const d of ['/tmp/mig-ok', '/tmp/mig-fail', '/tmp/mig-new']) fs.rmSync(d, { recursive: true, force: true });
finish('t16_migration');
