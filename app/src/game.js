// Game state: progress, instances, credentials, validation. No HTTP here.
import { derive, safeEqual } from './secrets.js';
import { BY_ID, LEVELS, levelId, levelNumber } from './content/index.js';
import { backupDb } from './db.js';

const now = () => Math.floor(Date.now() / 1000);

export class Game {
  constructor(db) {
    this.db = db;
    this.q = {
      row: db.prepare('SELECT * FROM progress WHERE level_id=?'),
      insert: db.prepare('INSERT INTO progress(level_id,instance,unlocked_at) VALUES(?,?,?)'),
      event: db.prepare('INSERT INTO events(ts,level_id,type,detail) VALUES(?,?,?,?)'),
      getState: db.prepare('SELECT value FROM lab_state WHERE key=?'),
      setState: db.prepare('INSERT INTO lab_state(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value'),
      getSetting: db.prepare('SELECT value FROM settings WHERE key=?'),
      setSetting: db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value'),
    };
    this.ensureRow('L00');
  }

  // ---- low level
  epoch() { return Number(this.q.getState.get('epoch')?.value ?? 1); }
  state(key) { return this.q.getState.get(key)?.value ?? null; }
  setState(key, value) { this.q.setState.run(key, String(value)); }
  event(levelIdOrNull, type, detail = null) { this.q.event.run(now(), levelIdOrNull, type, detail); }

  ensureRow(id) {
    let r = this.q.row.get(id);
    if (!r) { this.q.insert.run(id, this.epoch(), now()); this.event(id, 'unlock'); r = this.q.row.get(id); }
    return r;
  }
  row(id) { return this.q.row.get(id); }

  // ---- instances and credentials
  instanceOf(n) { return this.row(levelId(n))?.instance ?? this.epoch(); }
  /** Credential (password) of user rung<k>. Depends on the instance of the level that hands it out. */
  passwordOf(k) { return derive('code', k, k > 0 ? this.instanceOf(k - 1) : this.instanceOf(0)); }
  /** Opaque string. The lab re-provisions a level when it changes. */
  fingerprint(n) { return `i${n > 0 ? this.instanceOf(n - 1) : 0}-${this.instanceOf(n)}`; }
  secretsFor(n) { return { own: this.passwordOf(n), next: this.passwordOf(n + 1) }; }
  flagFor(n) { return this.passwordOf(n + 1); }

  // ---- unlock logic
  isImplemented(id) { return BY_ID.has(id); }
  isUnlocked(id) {
    const n = levelNumber(id);
    if (n === null) return false;
    if (n === 0) return true;
    return !!this.row(levelId(n - 1))?.completed_at;
  }

  // ---- views
  levelState(id) {
    const r = this.row(id);
    const impl = this.isImplemented(id);
    if (!this.isUnlocked(id)) return 'locked';
    if (!impl) return 'not-built';
    return r?.completed_at ? 'completed' : 'available';
  }
  progressView(id) {
    const r = this.row(id);
    return {
      state: this.levelState(id),
      completed: !!r?.completed_at,
      completedAt: r?.completed_at ?? null,
      hintsUsed: r?.hints_used ?? 0,
      solutionRevealed: !!r?.solution_revealed_at,
      attempts: r?.attempts ?? 0,
    };
  }
  overview() {
    const out = LEVELS.map((l) => ({
      id: l.id, number: l.number, title: l.title, official: l.official, kind: l.kind, ...this.progressView(l.id),
    }));
    const last = LEVELS[LEVELS.length - 1];
    const nextId = levelId(last.number + 1);
    const pendingNext = this.row(last.id)?.completed_at ? { id: nextId, state: 'not-built' } : null;
    return { levels: out, pendingNext };
  }

  // ---- actions
  submit(id, raw) {
    const n = levelNumber(id);
    const trimmedValue = String(raw ?? '').trim();
    const trimmed = trimmedValue !== String(raw ?? '');
    const r = this.ensureRow(id);
    this.db.prepare('UPDATE progress SET attempts=attempts+1 WHERE level_id=?').run(id);
    const ok = safeEqual(trimmedValue, this.flagFor(n));
    let newlyCompleted = false;
    if (ok) {
      if (!r.completed_at) {
        this.db.prepare('UPDATE progress SET completed_at=? WHERE level_id=?').run(now(), id);
        newlyCompleted = true;
        this.event(id, 'complete');
      }
      this.ensureRow(levelId(n + 1));
    } else {
      this.event(id, 'submit_wrong'); // never logs what was typed
    }
    return { correct: ok, trimmed, newlyCompleted };
  }

  revealHint(id) {
    const r = this.ensureRow(id);
    const content = BY_ID.get(id);
    if (r.hints_used >= content.hints.length) return { index: r.hints_used, text: null, done: true };
    const idx = r.hints_used + 1;
    this.db.prepare('UPDATE progress SET hints_used=? WHERE level_id=?').run(idx, id);
    this.event(id, 'hint', String(idx));
    return { index: idx, text: content.hints[idx - 1], done: idx >= content.hints.length };
  }
  revealedHints(id) {
    const r = this.row(id);
    const content = BY_ID.get(id);
    return content.hints.slice(0, r?.hints_used ?? 0);
  }
  revealSolution(id) {
    const r = this.ensureRow(id);
    if (!r.solution_revealed_at) {
      this.db.prepare('UPDATE progress SET solution_revealed_at=? WHERE level_id=?').run(now(), id);
      this.event(id, 'solution');
    }
    return BY_ID.get(id).solution;
  }
  debriefAvailable(id) {
    const r = this.row(id);
    return !!(r?.completed_at || r?.solution_revealed_at);
  }

  noteReset(id) { this.event(id, 'reset_level'); }

  /** Full reset: archive everything, back up the database, start new instances. */
  resetAll() {
    const backup = backupDb(this.db, 'pre-reset-all');
    const rows = this.db.prepare('SELECT * FROM progress').all();
    const events = this.db.prepare('SELECT * FROM events').all();
    this.db.exec('BEGIN');
    try {
      this.db.prepare('INSERT INTO archive(archived_at,reason,data) VALUES(?,?,?)')
        .run(now(), 'reset-all', JSON.stringify({ progress: rows, events }));
      this.db.exec('DELETE FROM progress');
      this.setState('epoch', this.epoch() + 1);
      this.db.exec('COMMIT');
    } catch (e) { this.db.exec('ROLLBACK'); throw e; }
    this.ensureRow('L00');
    this.event(null, 'reset_all', backup);
    return { backup };
  }

  // ---- settings
  settings() {
    const get = (k, d) => this.q.getSetting.get(k)?.value ?? d;
    return { fontSize: Number(get('fontSize', '15')), termHeight: get('termHeight', 'normal') };
  }
  saveSettings(patch) {
    if (patch.fontSize !== undefined) {
      const v = Math.round(Number(patch.fontSize));
      if (!(v >= 10 && v <= 28)) throw new Error('fontSize must be 10 to 28');
      this.q.setSetting.run('fontSize', String(v));
    }
    if (patch.termHeight !== undefined) {
      if (!['tiny', 'compact', 'normal', 'tall'].includes(patch.termHeight)) throw new Error('bad termHeight');
      this.q.setSetting.run('termHeight', patch.termHeight);
    }
    return this.settings();
  }
}
