// Game state: progress, instances, credentials, validation. No HTTP here.
import { derive, safeEqual } from './secrets.js';
import { BY_ID, LEVELS, SIDE, isLadder, levelId, missionId, missionNumber } from './content/index.js';
import { backupDb } from './db.js';
import { computeReview, DAY } from './learn.js';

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

  /** Ladder levels take the epoch as their instance. Side missions take epoch*1000 + a seed counter, so a fresh seed
   *  (practice that is re-done, variations) always changes the data without touching the ladder's credentials. */
  initialInstance(id) { return isLadder(id) ? this.epoch() : this.epoch() * 1000; }
  ensureRow(id) {
    let r = this.q.row.get(id);
    if (!r) { this.q.insert.run(id, this.initialInstance(id), now()); this.event(id, 'unlock'); r = this.q.row.get(id); }
    return r;
  }
  row(id) { return this.q.row.get(id); }

  // ---- instances and credentials
  instanceOf(n) { const id = missionId(n); return this.row(id)?.instance ?? this.initialInstance(id); }
  /** Credential (password) of user rung<k>. Depends on the instance of the level that hands it out. */
  passwordOf(k) { return derive('code', k, k > 0 ? this.instanceOf(k - 1) : this.instanceOf(0)); }
  /** Opaque string. The lab re-provisions a level when it changes. */
  fingerprint(n) { return n >= 100 ? `s${this.instanceOf(n)}` : `i${n > 0 ? this.instanceOf(n - 1) : 0}-${this.instanceOf(n)}`; }
  /** What a side mission asks for. Derived per mission and seed; it is not a ladder credential. */
  answerOf(n) { return derive('side-answer', n, this.instanceOf(n)); }
  secretsFor(n) {
    if (n >= 100) return { own: derive('side-own', n, this.instanceOf(n)), answer: this.answerOf(n) };
    return { own: this.passwordOf(n), next: this.passwordOf(n + 1) };
  }
  flagFor(n) { return n >= 100 ? this.answerOf(n) : this.passwordOf(n + 1); }

  // ---- unlock logic
  isImplemented(id) { return BY_ID.has(id); }
  isUnlocked(id) {
    const n = missionNumber(id);
    if (n === null) return false;
    if (!isLadder(id)) {
      const after = BY_ID.get(id)?.unlock?.after;      // a variation opens when the levels it practises are done
      return after ? !!this.row(after)?.completed_at : true;
    }
    if (n === 0) return true;
    return !!this.row(missionId(n - 1))?.completed_at;
  }

  // ---- views
  levelState(id) {
    const r = this.row(id);
    const impl = this.isImplemented(id);
    if (!this.isUnlocked(id)) return 'locked';
    if (!impl) return 'unknown';        // no caller passes an unregistered id; nothing is "planned": everything in the roadmap is built
    return r?.completed_at ? 'completed' : 'available';
  }
  progressView(id) {
    const r = this.row(id);
    const retry = this.retryOf(r);
    const c = this.db.prepare("SELECT kind, hints_used, solution_revealed, outside_help FROM completions WHERE level_id=? AND kind='retry'").all(id);
    const seeds = BY_ID.get(id)?.kind === 'variation'
      ? this.db.prepare("SELECT hints_used, solution_revealed, outside_help FROM completions WHERE level_id=? AND kind='variation'").all(id) : null;
    return {
      state: this.levelState(id),
      completed: !!r?.completed_at,
      completedAt: r?.completed_at ?? null,
      hintsUsed: r?.hints_used ?? 0,
      solutionRevealed: !!r?.solution_revealed_at,
      attempts: r?.attempts ?? 0,
      outsideHelp: !!r?.outside_help,
      retry,
      retries: { count: c.length, withoutHelp: c.filter((x) => !x.hints_used && !x.solution_revealed && !x.outside_help).length },
      // Variations only: how many different data sets were solved, and how many of those without hints, solution or outside help.
      seeds: seeds ? { count: seeds.length, withoutHelp: seeds.filter((x) => !x.hints_used && !x.solution_revealed && !x.outside_help).length } : null,
    };
  }
  /** The retry in progress, if any: explanations hidden, its own hint counter. */
  retryOf(r) {
    if (!r?.retry_started_at) return { active: false };
    return { active: true, since: r.retry_started_at, hintsUsed: r.retry_hints, solutionRevealed: !!r.retry_solution };
  }
  isRetrying(id) { return !!this.row(id)?.retry_started_at; }
  overview() {
    const out = LEVELS.map((l) => ({
      id: l.id, number: l.number, title: l.title, official: l.official, kind: l.kind, ...this.progressView(l.id),
    }));
    const side = (kinds) => SIDE.filter((l) => kinds.includes(l.kind)).map((l) => ({
      id: l.id, label: l.label, title: l.title, kind: l.kind, unlockNote: l.unlock?.note ?? null, ...this.progressView(l.id),
    }));
    const last = LEVELS[LEVELS.length - 1];
    const nextId = levelId(last.number + 1);
    // After level 33 the official chain is over: there is no official level 34 (the official page says so), and ShellLadder says so too.
    const pendingNext = this.row(last.id)?.completed_at ? { id: nextId, state: 'does-not-exist' } : null;
    return { levels: out, pendingNext, practice: side(['practice', 'sandbox']), variations: side(['variation']), extra: side(['extra']), capstone: side(['capstone']) };
  }

  // ---- actions
  submit(id, raw) {
    const n = missionNumber(id);
    const trimmedValue = String(raw ?? '').trim();
    const trimmed = trimmedValue !== String(raw ?? '');
    const r = this.ensureRow(id);
    this.db.prepare('UPDATE progress SET attempts=attempts+1 WHERE level_id=?').run(id);
    const ok = safeEqual(trimmedValue, this.flagFor(n));
    let newlyCompleted = false; let retryCompleted = false;
    if (ok) {
      const fresh = this.row(id);
      if (!fresh.completed_at) {
        this.db.prepare('UPDATE progress SET completed_at=? WHERE level_id=?').run(now(), id);
        newlyCompleted = true;
        this.event(id, 'complete');
        const kind = BY_ID.get(id)?.kind === 'variation' ? 'variation' : 'first';
        this.addCompletion(id, kind, fresh.instance, fresh.hints_used, !!fresh.solution_revealed_at, fresh.outside_help);
      } else if (fresh.retry_started_at) {
        // A retry finished: record what help it used. The earlier completion and its record stay as they were.
        retryCompleted = true;
        this.addCompletion(id, 'retry', fresh.instance, fresh.retry_hints, !!fresh.retry_solution, fresh.outside_help, fresh.retry_style);
        this.db.prepare('UPDATE progress SET retry_started_at=NULL, retry_hints=0, retry_solution=0, retry_style=NULL WHERE level_id=?').run(id);
        this.event(id, 'retry_complete');
        this.markReviewed(id, fresh.retry_style || 'retry');
      }
      if (isLadder(id)) this.ensureRow(missionId(n + 1));
    } else {
      this.event(id, 'submit_wrong'); // never logs what was typed
    }
    return { correct: ok, trimmed, newlyCompleted, retryCompleted };
  }

  revealHint(id) {
    const r = this.ensureRow(id);
    const content = BY_ID.get(id);
    const retrying = !!r.retry_started_at;
    const used = retrying ? r.retry_hints : r.hints_used;
    if (used >= content.hints.length) return { index: used, text: null, done: true };
    const idx = used + 1;
    if (retrying) this.db.prepare('UPDATE progress SET retry_hints=? WHERE level_id=?').run(idx, id);
    else this.db.prepare('UPDATE progress SET hints_used=? WHERE level_id=?').run(idx, id);
    this.event(id, 'hint', String(idx));
    return { index: idx, text: content.hints[idx - 1], done: idx >= content.hints.length };
  }
  revealedHints(id) {
    const r = this.row(id);
    const content = BY_ID.get(id);
    return content.hints.slice(0, (r?.retry_started_at ? r.retry_hints : r?.hints_used) ?? 0);
  }
  revealSolution(id) {
    const r = this.ensureRow(id);
    if (r.retry_started_at) {
      if (!r.retry_solution) { this.db.prepare('UPDATE progress SET retry_solution=1 WHERE level_id=?').run(id); this.event(id, 'solution_retry'); }
    } else if (!r.solution_revealed_at) {
      this.db.prepare('UPDATE progress SET solution_revealed_at=? WHERE level_id=?').run(now(), id);
      this.event(id, 'solution');
    }
    return BY_ID.get(id).solution;
  }
  debriefAvailable(id) {
    const r = this.row(id);
    if (r?.retry_started_at) return false;       // explanations stay hidden until the retry is finished or cancelled
    return !!(r?.completed_at || r?.solution_revealed_at);
  }

  // ---- honest record keeping (milestone C)
  addCompletion(id, kind, instance, hints, solution, outside, style = null) {
    this.db.prepare('INSERT INTO completions(level_id,kind,instance,ts,hints_used,solution_revealed,outside_help,style) VALUES(?,?,?,?,?,?,?,?)')
      .run(id, kind, instance, now(), hints, solution ? 1 : 0, outside ? 1 : 0, style);
  }
  /** Self-reported: the learner says whether someone or something outside the app helped. Never inferred. */
  setOutsideHelp(id, value) {
    this.ensureRow(id);
    this.db.prepare('UPDATE progress SET outside_help=? WHERE level_id=?').run(value ? 1 : 0, id);
    const last = this.isRetrying(id) ? null : this.db.prepare('SELECT id FROM completions WHERE level_id=? ORDER BY id DESC LIMIT 1').get(id);
    if (last) this.db.prepare('UPDATE completions SET outside_help=? WHERE id=?').run(value ? 1 : 0, last.id);
    this.event(id, 'outside_help', value ? '1' : '0');
  }
  /** Start a retry with explanations hidden. The caller resets the level in the lab first. */
  startRetry(id, style) {
    const r = this.row(id);
    if (!r?.completed_at) throw Object.assign(new Error('Finish the level once before a retry.'), { code: 'not_completed' });
    this.db.prepare('UPDATE progress SET retry_started_at=?, retry_hints=0, retry_solution=0, retry_style=?, outside_help=0 WHERE level_id=?').run(now(), style || null, id);
    this.event(id, 'retry_start', style || null);
  }
  cancelRetry(id) {
    this.db.prepare('UPDATE progress SET retry_started_at=NULL, retry_hints=0, retry_solution=0, retry_style=NULL WHERE level_id=?').run(id);
    this.event(id, 'retry_cancel');
  }

  // ---- review suggestions: computed when asked, never pushed anywhere
  reviewView(at = now()) {
    const s = this.settings();
    const firsts = this.db.prepare("SELECT level_id, MIN(ts) AS ts FROM completions WHERE kind='first' GROUP BY level_id").all();
    const done = this.db.prepare('SELECT level_id, step FROM reviews').all();
    const v = computeReview({ firsts, done, days: s.reviewDays, now: at, enabled: s.reviewEnabled });
    const title = (id) => BY_ID.get(id)?.title ?? id;
    const num = (id) => BY_ID.get(id)?.number ?? null;
    const label = (id) => BY_ID.get(id)?.label || `Level ${num(id)}`;
    return {
      ...v,
      due: v.due.map((d) => ({ ...d, title: title(d.id), number: num(d.id), label: label(d.id) })),
      upcoming: v.upcoming.slice(0, 5).map((d) => ({ ...d, title: title(d.id), number: num(d.id), label: label(d.id) })),
    };
  }
  /** The learner looked at this level again (closed-notes recall or open-notes practice). Marks every step that is due. */
  markReviewed(id, style, at = now()) {
    const s = this.settings();
    const first = this.db.prepare("SELECT MIN(ts) AS ts FROM completions WHERE level_id=? AND kind='first'").get(id)?.ts;
    if (!first) return 0;
    let n = 0;
    s.reviewDays.forEach((d, step) => {
      if (first + d * DAY > at) return;
      const r = this.db.prepare('INSERT OR IGNORE INTO reviews(level_id,step,done_at,style) VALUES(?,?,?,?)').run(id, step, at, style || null);
      n += Number(r.changes);
    });
    if (n) this.event(id, 'review_done', style || null);
    return n;
  }

  noteReset(id) { this.event(id, 'reset_level'); }

  /** Variations: new data for the same skill. The earlier solved seeds stay in the record; this one starts clean. */
  newSeed(id) {
    const r = this.row(id);
    if (!r?.completed_at) throw Object.assign(new Error('Solve this one first; then you can ask for new data.'), { code: 'not_completed' });
    this.db.prepare(`UPDATE progress SET instance=instance+1, completed_at=NULL, hints_used=0, solution_revealed_at=NULL, attempts=0,
      outside_help=0, retry_started_at=NULL, retry_hints=0, retry_solution=0, retry_style=NULL WHERE level_id=?`).run(id);
    this.event(id, 'new_seed');
  }

  /** Full reset: archive everything, back up the database, start new instances. */
  resetAll() {
    const backup = backupDb(this.db, 'pre-reset-all');
    const rows = this.db.prepare('SELECT * FROM progress').all();
    const events = this.db.prepare('SELECT * FROM events').all();
    const completions = this.db.prepare('SELECT * FROM completions').all();
    const reviews = this.db.prepare('SELECT * FROM reviews').all();
    this.db.exec('BEGIN');
    try {
      this.db.prepare('INSERT INTO archive(archived_at,reason,data) VALUES(?,?,?)')
        .run(now(), 'reset-all', JSON.stringify({ progress: rows, events, completions, reviews }));
      this.db.exec('DELETE FROM progress; DELETE FROM completions; DELETE FROM reviews');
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
    return {
      fontSize: Number(get('fontSize', '15')), termHeight: get('termHeight', 'normal'),
      mode: get('mode', 'guided'),
      reviewEnabled: get('reviewEnabled', '1') === '1',
      reviewDays: get('reviewDays', '1,3,7').split(',').map(Number),
    };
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
    if (patch.mode !== undefined) {
      if (!['guided', 'challenge'].includes(patch.mode)) throw new Error('mode must be guided or challenge');
      this.q.setSetting.run('mode', patch.mode);
    }
    if (patch.reviewEnabled !== undefined) {
      if (typeof patch.reviewEnabled !== 'boolean') throw new Error('reviewEnabled must be true or false');
      this.q.setSetting.run('reviewEnabled', patch.reviewEnabled ? '1' : '0');
    }
    if (patch.reviewDays !== undefined) {
      const d = patch.reviewDays;
      if (!Array.isArray(d) || d.length !== 3 || !d.every((x) => Number.isInteger(x) && x >= 0 && x <= 365)
          || !(d[0] <= d[1] && d[1] <= d[2])) throw new Error('reviewDays must be three whole numbers of days (0 to 365), not decreasing');
      this.q.setSetting.run('reviewDays', d.join(','));
    }
    return this.settings();
  }
}
