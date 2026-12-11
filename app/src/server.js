// ShellLadder web server: static UI, JSON API, WebSocket terminal bridge.
// It can only talk to the lab through the fixed operations in labclient.js. It has no Docker access.
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import {
  ALLOWED_HOSTS, ALLOWED_ORIGINS, COOKIE_NAME, INTERNAL_PORT, PUBLIC_PORT, SUBMIT_LIMIT,
} from './config.js';
import { openDb } from './db.js';
import { loadMaster, newSessionValue, validSessionValue } from './secrets.js';
import { Game } from './game.js';
import { ALL, BY_ID, isLadder, missionId, missionNumber } from './content/index.js';
import DEMOS from './content/demos.js';
import { call, attach, LabUnavailable } from './labclient.js';
import { explainError, buildCard, INVESTIGATION_CARD } from './learn.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
loadMaster();
const db = openDb();
const game = new Game(db);

// ------------------------------------------------------------------ lab sync
let lab = { reachable: false, bootId: null, error: 'starting' };
let labQueue = Promise.resolve();
const withLabLock = (fn) => { const r = labQueue.then(fn, fn); labQueue = r.catch(() => {}); return r; };

async function ensureProvisioned(n, hello) {
  const want = game.fingerprint(n);
  if (hello && hello.provisioned?.[String(n)]?.instance === want) return;
  await withLabLock(() => call('provision', { level: n, instance: want, secrets: game.secretsFor(n) }));
}

async function syncLab() {
  try {
    const hello = await call('hello', {}, 4000);
    if (hello.boot_id !== lab.bootId) game.event(null, 'lab_boot', hello.boot_id);
    lab = { reachable: true, bootId: hello.boot_id, error: null };
    for (const l of ALL) if (game.isUnlocked(l.id)) await ensureProvisioned(missionNumber(l.id), hello);
  } catch (e) {
    lab = { reachable: false, bootId: lab.bootId, error: e.message };
  }
}
syncLab();
const syncTimer = setInterval(syncLab, 3000);

// ------------------------------------------------------------------ helpers
const parseCookies = (h = '') => Object.fromEntries(h.split(';').map((c) => c.trim().split('=')).filter((p) => p[0]).map(([k, ...v]) => [k, v.join('=')]));
const hasSession = (req) => validSessionValue(parseCookies(req.headers.cookie)[COOKIE_NAME]);
const csp = [
  "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data:",
  "font-src 'self'",
  `connect-src 'self' ws://localhost:${PUBLIC_PORT} ws://127.0.0.1:${PUBLIC_PORT}`,
  "frame-ancestors 'none'", "base-uri 'none'", "form-action 'none'",
].join('; ');

const submitTimes = new Map();   // level id -> timestamps of recent submissions
const submitAllowed = (id) => {
  const t = Date.now();
  const list = submitTimes.get(id) || [];
  while (list.length && t - list[0] > SUBMIT_LIMIT.windowMs) list.shift();
  submitTimes.set(id, list);
  if (list.length >= SUBMIT_LIMIT.max) return false;
  list.push(t); return true;
};

// ------------------------------------------------------------------ http app
const app = express();
app.disable('x-powered-by');

// Health probe for Docker only. Reveals nothing.
app.get('/healthz', (_req, res) => res.type('text').send('ok'));

app.use((req, res, next) => {
  if (!ALLOWED_HOSTS.has(req.headers.host)) return res.status(421).type('text').send('Unexpected Host header.');
  res.set({
    'Content-Security-Policy': csp,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
  });
  next();
});

app.get('/', (req, res) => {
  if (!hasSession(req)) {
    res.cookie(COOKIE_NAME, newSessionValue(), { httpOnly: true, sameSite: 'strict', path: '/', maxAge: 30 * 24 * 3600 * 1000 });
  }
  res.set('Cache-Control', 'no-store');
  res.sendFile(path.join(root, 'public', 'index.html'));
});
app.use('/vendor/xterm', express.static(path.join(root, 'node_modules/@xterm/xterm/lib'), { index: false }));
app.use('/vendor/xterm', express.static(path.join(root, 'node_modules/@xterm/xterm/css'), { index: false }));
app.use('/vendor/fit', express.static(path.join(root, 'node_modules/@xterm/addon-fit/lib'), { index: false }));
app.use(express.static(path.join(root, 'public'), { index: false }));

const api = express.Router();
api.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (!hasSession(req)) return res.status(401).json({ error: 'no_session', message: 'Reload the page to start a session.' });
  if (req.method !== 'GET') {
    if (!ALLOWED_ORIGINS.has(req.headers.origin || '')) return res.status(403).json({ error: 'bad_origin' });
    if (!req.is('application/json')) return res.status(415).json({ error: 'json_required' });
  }
  next();
});
api.use(express.json({ limit: '16kb' }));

function levelOr404(req, res) {
  const id = req.params.id;
  const n = missionNumber(id);
  // An id that looks right but is not registered (P09, V07, E13, ...) does not exist: say so, never "planned" (everything planned is built).
  if (n === null || (!isLadder(id) && !BY_ID.has(id))) { res.status(404).json({ error: 'unknown_level' }); return null; }
  if (isLadder(id) && !BY_ID.has(id)) {
    res.status(404).json({ error: 'no_such_level', message: `There is no official level ${n}: the official chain ends at level 33. ShellLadder's original capstone is a separate mission.` });
    return null;
  }
  if (!game.isUnlocked(id)) {
    const note = BY_ID.get(id)?.unlock?.note;
    res.status(403).json({ error: 'locked', message: note || 'Finish the previous level first.' }); return null;
  }
  return { id, n, content: BY_ID.get(id) };
}

const badgeOf = (c) => {
  if (isLadder(c.id)) return c.official ? `Recreates official ${c.official}` : (c.kind === 'ending' ? 'Official ending' : 'Official ladder');
  return { practice: 'Original practice exercise (optional)', sandbox: 'Original practice area (optional)',
    variation: 'Original variation: new data each time (optional)', extra: 'Original practical mission (optional)',
    capstone: 'ORIGINAL capstone, the 34th playable mission. It is not an official Bandit level (optional)' }[c.kind] || 'Original';
};

api.get('/state', (_req, res) => {
  res.json({ ...game.overview(), settings: game.settings(), lab: { reachable: lab.reachable, error: lab.error } });
});

api.get('/levels/:id', (req, res) => {
  const L = levelOr404(req, res); if (!L) return;
  const c = L.content;
  const mode = game.settings().mode;
  const retrying = game.isRetrying(c.id);
  // Challenge mode and a retry change what is shown at first, nothing else. The study aids stay one request away.
  const studyHidden = mode === 'challenge' || retrying;
  res.json({
    id: c.id, number: c.number, kind: c.kind, official: c.official, title: c.title, objective: c.objective,
    label: c.label || `Level ${c.number}`,
    badge: badgeOf(c),
    ideas: c.ideas || null,
    hasDemos: c.id === 'P00', hasSubmit: c.kind !== 'sandbox', hasRetry: c.kind !== 'variation' && c.kind !== 'sandbox', hasNewSeed: c.kind === 'variation',
    context: c.context,
    commands: studyHidden ? null : c.commands, concepts: studyHidden ? null : c.concepts, docs: studyHidden ? null : c.docs,
    presentation: { mode, retrying, studyHidden },
    hints: game.revealedHints(c.id), hintTotal: c.hints.length,
    progress: game.progressView(c.id),
    terminals: c.terminals || [{ role: 'target', label: `Target: ${c.context.user}@${c.context.host}` }],
    // Only the password of the account you are standing in, which you earned by finishing the previous level.
    earned: c.earned && isLadder(c.id) ? { label: c.earned.label, value: game.passwordOf(c.number) } : null,
  });
});

// Study aids on request (Challenge mode and retries do not show them by themselves).
api.get('/levels/:id/study', (req, res) => {
  const L = levelOr404(req, res); if (!L) return;
  game.event(L.id, 'study');
  res.json({ commands: L.content.commands, concepts: L.content.concepts, docs: L.content.docs });
});

api.post('/levels/:id/submit', (req, res) => {
  const L = levelOr404(req, res); if (!L) return;
  if (!submitAllowed(L.id)) return res.status(429).json({ error: 'slow_down', message: 'Too many submissions in a minute. Wait a little.' });
  if (typeof req.body?.flag !== 'string' || req.body.flag.length > 256) return res.status(400).json({ error: 'bad_flag' });
  if (req.body.flag.trim() === '') return res.status(400).json({ error: 'empty', message: 'Paste the code you found first.' });
  if (L.content.kind === 'sandbox') return res.status(409).json({ error: 'nothing_to_submit', message: 'This is a practice area: there is no code to submit.' });
  const r = game.submit(L.id, req.body.flag);
  const nextId = isLadder(L.id) ? missionId(L.n + 1) : null;
  const what = isLadder(L.id) ? `Level ${L.n}` : L.content.label;
  res.json({
    correct: r.correct,
    trimmed: r.trimmed,
    newlyCompleted: r.newlyCompleted,
    retryCompleted: r.retryCompleted,
    message: r.correct
      ? (r.retryCompleted ? `Correct. The retry of ${what} is recorded. The explanations are back.` : `Correct. ${what} is complete.`)
      : 'That is not the code for this level. Compare it with the file again. Nothing is lost.',
    note: r.trimmed ? 'I removed spaces or line breaks around what you pasted before checking it. The terminal never changes what you type.' : null,
    next: r.correct && nextId ? { id: nextId, built: BY_ID.has(nextId), exists: BY_ID.has(nextId) } : null,
    progress: game.progressView(L.id),
  });
});

api.post('/levels/:id/hint', (req, res) => {
  const L = levelOr404(req, res); if (!L) return;
  const h = game.revealHint(L.id);
  res.json({ ...h, total: L.content.hints.length });
});

api.post('/levels/:id/solution', (req, res) => {
  const L = levelOr404(req, res); if (!L) return;
  if (req.body?.confirm !== true) return res.status(400).json({ error: 'confirm_required' });
  res.json({ solution: game.revealSolution(L.id), debrief: L.content.debrief });
});

api.get('/levels/:id/debrief', (req, res) => {
  const L = levelOr404(req, res); if (!L) return;
  if (!game.debriefAvailable(L.id)) return res.status(403).json({ error: 'not_yet', message: 'Complete the level or reveal the solution first.' });
  res.json({ debrief: L.content.debrief });
});

api.get('/levels/:id/reset-scope', async (req, res, next) => {
  try {
    const L = levelOr404(req, res); if (!L) return;
    await ensureProvisioned(L.n);
    const r = await call('scope', { level: L.n, instance: game.fingerprint(L.n), secrets: game.secretsFor(L.n) });
    res.json(r);
  } catch (e) { next(e); }
});

api.post('/levels/:id/reset', async (req, res, next) => {
  try {
    const L = levelOr404(req, res); if (!L) return;
    if (req.body?.confirm !== true) return res.status(400).json({ error: 'confirm_required' });
    const r = await withLabLock(() => call('reset', { level: L.n, instance: game.fingerprint(L.n), secrets: game.secretsFor(L.n) }));
    game.noteReset(L.id);
    res.json({ ok: true, scope: r.scope, progressKept: true });
  } catch (e) { next(e); }
});

api.get('/levels/:id/health', async (req, res) => {
  const L = levelOr404(req, res); if (!L) return;
  const checks = [];
  checks.push({ id: 'app', label: 'Web app is running', category: 'infrastructure', status: 'ok', detail: '' });
  try {
    db.prepare('SELECT 1').get();
    checks.push({ id: 'db', label: 'Progress database is readable', category: 'infrastructure', status: 'ok', detail: '' });
  } catch (e) {
    checks.push({ id: 'db', label: 'Progress database is readable', category: 'infrastructure', status: 'fail', detail: e.message });
  }
  let labReply = null;
  try {
    await ensureProvisioned(L.n);
    labReply = await call('health', { level: L.n });
    checks.push({ id: 'lab_socket', label: 'Lab container answers on its control socket', category: 'infrastructure', status: 'ok', detail: '' });
    checks.push(...labReply.checks);
  } catch (e) {
    checks.push({
      id: 'lab_socket', label: 'Lab container answers on its control socket', category: 'infrastructure', status: 'fail',
      detail: `${e.message}. Is the lab container running? Try: docker compose ps`,
    });
  }
  const worst = (cat, st) => checks.some((c) => c.category === cat && c.status === st);
  let verdict = 'healthy';
  if (worst('infrastructure', 'fail')) verdict = 'infrastructure_problem';
  else if (worst('restriction', 'fail')) verdict = 'lab_fault';
  else if (checks.some((c) => c.status === 'changed')) verdict = 'learner_modified';
  else if (checks.some((c) => c.status === 'unknown')) verdict = 'unknown';
  res.json({ verdict, checks, sessions: labReply?.sessions ?? [], userProcesses: labReply?.user_processes ?? null });
});

// Paper card for after a level. It is text to copy; the app stores nothing the learner writes on it.
api.get('/levels/:id/card', (req, res) => {
  const L = levelOr404(req, res); if (!L) return;
  if (!game.debriefAvailable(L.id)) return res.status(403).json({ error: 'not_yet', message: 'The card is offered after you complete the level or reveal the solution.' });
  res.json({ text: buildCard(L.content) });
});
api.get('/cards/investigation', (_req, res) => res.json({ text: INVESTIGATION_CARD.join('\n') }));

// Self-reported only. The app never infers it.
api.post('/levels/:id/outside-help', (req, res) => {
  const L = levelOr404(req, res); if (!L) return;
  if (typeof req.body?.value !== 'boolean') return res.status(400).json({ error: 'bad_value' });
  game.setOutsideHelp(L.id, req.body.value);
  res.json({ progress: game.progressView(L.id) });
});

// Retry with the explanations hidden. Resets the level's files, keeps every earlier record.
api.post('/levels/:id/retry', async (req, res, next) => {
  try {
    const L = levelOr404(req, res); if (!L) return;
    if (req.body?.cancel === true) { game.cancelRetry(L.id); return res.json({ ok: true, progress: game.progressView(L.id) }); }
    if (L.content.kind === 'variation') return res.status(409).json({ error: 'use_new_data', message: 'Variations do not have a retry: ask for new data instead.' });
    if (L.content.kind === 'sandbox') return res.status(409).json({ error: 'nothing_to_retry', message: 'The practice area has nothing to retry. Use "Reset this level" to restore the files.' });
    if (req.body?.confirm !== true) return res.status(400).json({ error: 'confirm_required' });
    const style = ['closed-notes', 'open-notes'].includes(req.body?.style) ? req.body.style : null;
    if (!game.row(L.id)?.completed_at) return res.status(409).json({ error: 'not_completed', message: 'Finish the level once before a retry.' });
    await withLabLock(() => call('reset', { level: L.n, instance: game.fingerprint(L.n), secrets: game.secretsFor(L.n) }));
    game.noteReset(L.id);
    game.startRetry(L.id, style);
    res.json({ ok: true, progress: game.progressView(L.id), progressKept: true });
  } catch (e) { next(e); }
});

// A variation again, with different data. Earlier solved seeds stay in the record.
// Pipelines, stage by stage (practice area P00). The lab really ran every stage when it set up the sample files; the
// output comes back through the existing `scope` operation. Nothing a learner types is run, and no new operation exists.
api.get('/demos', async (_req, res, next) => {
  try {
    await ensureProvisioned(100);
    const r = await call('scope', { level: 100, instance: game.fingerprint(100), secrets: game.secretsFor(100) });
    const real = r.scope?.demos || {};
    const demos = DEMOS.map((d) => {
      const rows = real[d.id];
      if (!Array.isArray(rows) || rows.length !== d.stages.length) return null;   // never show an explanation that does not match what ran
      return { id: d.id, question: d.question, stages: rows.map((s, i) => ({ added: s.added, command: s.command, total: s.total, lines: s.lines, explain: d.stages[i] })) };
    }).filter(Boolean);
    res.json({ directory: '~/sample', shown: 10, demos });
  } catch (e) { next(e); }
});

api.post('/levels/:id/new-seed', async (req, res, next) => {
  try {
    const L = levelOr404(req, res); if (!L) return;
    if (L.content.kind !== 'variation') return res.status(409).json({ error: 'not_a_variation', message: 'Only variations can be given new data. Use a retry for the others.' });
    if (req.body?.confirm !== true) return res.status(400).json({ error: 'confirm_required' });
    if (!game.row(L.id)?.completed_at) return res.status(409).json({ error: 'not_completed', message: 'Solve this one first; then you can ask for new data.' });
    game.newSeed(L.id);
    await withLabLock(() => call('kill', { level: L.n, all: true })).catch(() => {});
    await ensureProvisioned(L.n);
    res.json({ ok: true, progress: game.progressView(L.id) });
  } catch (e) { next(e); }
});

// Review suggestions: computed on request, only ever shown in the page.
api.get('/review', (_req, res) => res.json(game.reviewView()));
api.post('/review/:id/done', (req, res) => {
  const id = req.params.id;
  if (missionNumber(id) === null || !BY_ID.has(id)) return res.status(404).json({ error: 'unknown_level' });
  const style = ['closed-notes', 'open-notes'].includes(req.body?.style) ? req.body.style : null;
  game.markReviewed(id, style);
  res.json(game.reviewView());
});

// Curated explanations for known messages. The text is looked at and then dropped: nothing is stored or logged.
api.post('/explain-error', (req, res) => {
  const text = req.body?.text;
  if (typeof text !== 'string' || !text.trim()) return res.status(400).json({ error: 'empty', message: 'Paste the error lines first.' });
  if (text.length > 4000) return res.status(400).json({ error: 'too_long', message: 'Paste only the error lines (up to 4000 characters).' });
  res.json(explainError(text));
});

// What happened, level by level. A record of events, not a measure of understanding.
api.get('/record', (_req, res) => {
  res.json({
    note: 'This lists what happened: solves, hints, solution reveals, retries and the outside-help flag you set yourself. It does not measure what you understand.',
    levels: ALL.map((l) => ({ id: l.id, number: l.number, label: l.label || `Level ${l.number}`, kind: l.kind, title: l.title, ...game.progressView(l.id) }))
      .filter((l) => l.kind !== 'sandbox' && (l.completed || l.hintsUsed || l.solutionRevealed || l.retries.count || l.seeds?.count)),
  });
});

api.post('/reset-all', async (req, res, next) => {
  try {
    if (req.body?.confirm !== 'RESET ALL PROGRESS') return res.status(400).json({ error: 'confirm_required' });
    const r = game.resetAll();
    // The old instance's shells and processes must not outlive it (they would also hold session slots). Level 0 is
    // re-provisioned by the sync below, which ends its own processes.
    for (const l of ALL) {
      const n = missionNumber(l.id);
      if (n > 0) await withLabLock(() => call('kill', { level: n, all: true })).catch(() => {});
    }
    await syncLab();
    res.json({ ok: true, backup: path.basename(r.backup) });
  } catch (e) { next(e); }
});

api.get('/settings', (_req, res) => res.json(game.settings()));
api.put('/settings', (req, res) => {
  try { res.json(game.saveSettings(req.body || {})); } catch (e) { res.status(400).json({ error: 'bad_setting', message: e.message }); }
});

api.use((_req, res) => res.status(404).json({ error: 'not_found' }));
api.use((err, _req, res, _next) => {
  if (err instanceof LabUnavailable) {
    return res.status(503).json({ error: 'lab_unavailable', category: 'infrastructure', message: err.message });
  }
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'bad_json' });
  console.error('api error:', err?.stack || err);
  res.status(500).json({ error: 'internal' });
});
app.use('/api', api);
app.use((_req, res) => res.status(404).type('text').send('Not found'));

// ------------------------------------------------------------------ websocket
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true, maxPayload: 1 << 20 });
const WS_DENY = (socket, code, text) => { socket.write(`HTTP/1.1 ${code} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); socket.destroy(); };
const clamp = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

server.on('upgrade', (req, socket, head) => {
  socket.on('error', () => {});
  if (!ALLOWED_HOSTS.has(req.headers.host)) return WS_DENY(socket, 421, 'Misdirected Request');
  if (!ALLOWED_ORIGINS.has(req.headers.origin || '')) return WS_DENY(socket, 403, 'Forbidden');
  if (!hasSession(req)) return WS_DENY(socket, 401, 'Unauthorized');
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname !== '/ws/terminal') return WS_DENY(socket, 404, 'Not Found');
  const id = url.searchParams.get('level') || '';
  const role = url.searchParams.get('role') || 'target';
  const n = missionNumber(id);
  if (n === null || !BY_ID.has(id) || !game.isUnlocked(id)) return WS_DENY(socket, 403, 'Forbidden');
  const roles = (BY_ID.get(id).terminals || [{ role: 'target' }]).map((t) => t.role);
  if (!roles.includes(role)) return WS_DENY(socket, 404, 'Not Found');
  const params = {
    n, role, cols: clamp(url.searchParams.get('cols'), 10, 500, 80), rows: clamp(url.searchParams.get('rows'), 2, 200, 24),
    term: url.searchParams.get('term') || 'xterm-256color',
  };
  wss.handleUpgrade(req, socket, head, (ws) => handleTerminal(ws, params));
});

async function handleTerminal(ws, { n, role, cols, rows, term }) {
  let att;
  const sendJson = (o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };
  try {
    await ensureProvisioned(n);
    att = await attach({ level: n, role, cols, rows, term }, {
      onData: (d) => { if (ws.readyState === 1) ws.send(d, { binary: true }); },
      onCtrl: (m) => {
        if (m.evicted) { sendJson({ t: 'evicted' }); ws.close(4001, 'evicted'); }
        else if (m.replay_done) sendJson({ t: 'replayed' });
      },
      onExit: (info) => { sendJson({ t: 'exit', ...info }); setTimeout(() => ws.close(1000, 'exit'), 100); },
      onClose: () => { if (ws.readyState === 1) ws.close(1011, 'lab connection closed'); },
    });
  } catch (e) {
    const unavailable = e instanceof LabUnavailable;
    sendJson({ t: 'error', error: unavailable ? 'lab_unavailable' : (e.message || 'attach_failed'), message: e.message });
    ws.close(1011, 'attach failed');
    return;
  }
  sendJson({ t: 'session', created: att.created, bootId: att.bootId, level: missionId(n), role });
  att.start();
  ws.on('message', (data, isBinary) => {
    if (isBinary) return;
    let m; try { m = JSON.parse(data.toString()); } catch { return; }
    if (m.t === 'in' && typeof m.d === 'string' && m.d.length <= 1 << 20) att.input(m.d);
    else if (m.t === 'resize') att.resize(clamp(m.cols, 10, 500, 80), clamp(m.rows, 2, 200, 24));
  });
  ws.on('close', () => att.close());
  ws.on('error', () => att.close());
}

server.listen(INTERNAL_PORT, '0.0.0.0', () => {
  console.log(`shellladder app listening on :${INTERNAL_PORT} (published to 127.0.0.1:${PUBLIC_PORT} by compose)`);
});

function shutdown() {
  console.log('app shutting down');
  clearInterval(syncTimer);
  for (const c of wss.clients) c.close(1001, 'server stopping');
  server.close(() => { try { db.close(); } catch { /* ignore */ } process.exit(0); });
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
