// ShellLadder front end. Plain ES modules. Nothing from the server or the terminal is ever put into
// the page as HTML: every dynamic string goes through textContent.
import { Terminal } from '/vendor/xterm/xterm.mjs';
import { FitAddon } from '/vendor/fit/addon-fit.mjs';

// ------------------------------------------------------------ small helpers
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) n.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return n;
}
const $ = (id) => document.getElementById(id);
// `backticks` become <code> nodes. Built with DOM calls only, so text can never become markup.
function rich(text) {
  return String(text).split('`').map((part, i) => (i % 2 ? el('code', { text: part }) : part));
}
const clear = (n) => { while (n.firstChild) n.removeChild(n.firstChild); return n; };

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch('/api' + path, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  let data = null;
  try { data = await res.json(); } catch { /* not json */ }
  if (res.status === 401) { location.reload(); }
  if (!res.ok) { const e = new Error(data?.message || data?.error || `HTTP ${res.status}`); e.status = res.status; e.data = data; throw e; }
  return data;
}

// ------------------------------------------------------------ dialog
const dlg = $('dlg');
function showDialog(title, bodyNodes, actions) {
  $('dlg-title').textContent = title;
  const body = clear($('dlg-body')); body.append(...[].concat(bodyNodes));
  const act = clear($('dlg-actions'));
  for (const a of actions) act.append(el('button', { type: 'button', class: a.primary ? 'primary' : (a.danger ? 'danger' : ''), text: a.label, onclick: () => { dlg.close(); a.run?.(); } }));
  dlg.showModal();
}

// ------------------------------------------------------------ state
let overview = null;
let settings = { fontSize: 15, termHeight: 'normal' };
let current = null;      // level detail
let panes = [];          // terminal panes of the open level (first one is the main terminal)
const pane0 = () => panes[0] || null;
const HEIGHT_PX = { tiny: 110, compact: 260, normal: 420, tall: 640 };

// ------------------------------------------------------------ terminal pane
class TermPane {
  constructor(host, levelId, role, els = { chip: $('term-status'), banner: $('term-banner') }) {
    this.host = host; this.levelId = levelId; this.role = role; this.els = els;
    this.status = 'connecting'; this.everConnected = false; this.retries = 0; this.closedByUs = false;
    this.term = new Terminal({
      fontFamily: 'ui-monospace, "Cascadia Mono", Consolas, Menlo, monospace',
      fontSize: settings.fontSize, cursorBlink: true, scrollback: 5000, allowProposedApi: false,
      theme: { background: '#0d1117', foreground: '#e6edf3', cursor: '#e6edf3', selectionBackground: '#3b5b8f' },
    });
    this.fit = new FitAddon();
    this.term.loadAddon(this.fit);
    this.term.open(host);
    this.sizeApplied = '';
    this.term.onData((d) => this.send({ t: 'in', d }));
    this.term.attachCustomKeyEventHandler((ev) => {
      if (ev.type !== 'keydown') return true;
      const k = ev.key.toLowerCase();
      if ((ev.ctrlKey || ev.metaKey) && k === 'c' && (this.term.hasSelection() || ev.shiftKey)) {
        navigator.clipboard?.writeText(this.term.getSelection()).catch(() => {});
        return false;   // copy, do not send ^C
      }
      if (ev.key === 'F8') { (document.getElementById('term-height') || document.body).focus(); return false; }  // leave the terminal by keyboard
      if (ev.ctrlKey && ev.shiftKey && k === 'v') {
        navigator.clipboard?.readText().then((t) => this.term.paste(t)).catch(() => {});
        return false;
      }
      return true;
    });
    this.ro = new ResizeObserver(() => this.refit());
    this.ro.observe(host);
    this.refit();
    this.connect();
  }
  refit() {
    requestAnimationFrame(() => {
      try { this.fit.fit(); } catch { return; }
      const dims = `${this.term.cols}x${this.term.rows}`;
      if (dims !== this.sizeApplied) { this.sizeApplied = dims; this.send({ t: 'resize', cols: this.term.cols, rows: this.term.rows }); }
    });
  }
  setFont(px) { this.term.options.fontSize = px; this.refit(); }
  send(o) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); }
  setStatus(s, text, cls) {
    this.status = s;
    const chip = this.els.chip; chip.textContent = text; chip.className = 'chip ' + (cls || '');
  }
  banner(kind, text, actions = []) {
    const b = this.els.banner; clear(b);
    if (!kind) { b.hidden = true; return; }
    b.hidden = false; b.className = 'banner ' + kind;
    b.append(el('span', { text }), ...actions.map((a) => el('button', { type: 'button', text: a.label, onclick: a.run })));
  }
  url() {
    const q = new URLSearchParams({ level: this.levelId, role: this.role, cols: this.term.cols || 80, rows: this.term.rows || 24, term: 'xterm-256color' });
    return `ws://${location.host}/ws/terminal?${q}`;
  }
  connect() {
    this.closedByUs = false; this.exited = false;
    this.setStatus('connecting', 'Connecting…', 'warn');
    const ws = new WebSocket(this.url()); this.ws = ws; ws.binaryType = 'arraybuffer';
    ws.onopen = () => { this.sizeApplied = ''; this.refit(); };
    ws.onmessage = (ev) => {
      if (ev.data instanceof ArrayBuffer) { this.term.write(new Uint8Array(ev.data)); return; }
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.t === 'session') {
        const hadBefore = this.everConnected;
        this.everConnected = true; this.retries = 0;
        this.term.reset();
        this.setStatus('connected', 'Connected', 'ok'); this.banner(null);
        this.pendingNote = !m.created
          ? 'Reconnected to your running shell. Recent output is shown above.'
          : (hadBefore ? 'A new shell was started. The previous shell and its processes are gone.' : null);
        this.refit();
      } else if (m.t === 'replayed') {
        if (this.pendingNote) { this.note(this.pendingNote); this.pendingNote = null; }
      } else if (m.t === 'exit') {
        this.exited = true;
        const why = { reset: 'This level was reset.', shutdown: 'The lab is shutting down.', killed: 'The shell was stopped.', limit: 'This shell was ended to make room for a newer one (the lab keeps at most 12 shells; the one unused for longest goes first).' }[m.reason] || 'The shell ended.';
        this.setStatus('exited', 'Shell ended', 'warn');
        this.banner('warn', why + ' Files you saved elsewhere are unaffected.', [{ label: 'Start a new shell', run: () => this.connect() }]);
      } else if (m.t === 'evicted') {
        this.exited = true;
        this.setStatus('exited', 'Opened elsewhere', 'warn');
        this.banner('info', 'This shell was opened in another tab or window.', [{ label: 'Take it back here', run: () => this.connect() }]);
      } else if (m.t === 'error') {
        this.exited = true;
        const infra = m.error === 'lab_unavailable';
        this.setStatus('error', infra ? 'Lab unavailable' : 'Cannot open shell', 'bad');
        this.banner('bad', infra
          ? 'The lab container is not answering. This is an infrastructure problem, not part of the puzzle. Use “Check lab health”, or run: docker compose ps'
          : `Could not open the shell: ${m.message || m.error}`, [{ label: 'Try again', run: () => this.connect() }]);
      }
    };
    ws.onclose = () => {
      if (this.closedByUs || this.exited) return;
      this.setStatus('disconnected', 'Disconnected', 'bad');
      if (this.retries < 4) {
        const wait = 1000 * 2 ** this.retries++;
        this.banner('bad', `Disconnected from the terminal. Your shell keeps running. Retrying in ${wait / 1000}s…`, [{ label: 'Reconnect now', run: () => { clearTimeout(this.timer); this.connect(); } }]);
        this.timer = setTimeout(() => this.connect(), wait);
      } else {
        this.banner('bad', 'Disconnected from the terminal. Your shell may still be running on the lab.', [{ label: 'Reconnect', run: () => { this.retries = 0; this.connect(); } }]);
      }
    };
  }
  note(text) { this.term.write(`\x1b[33m[ShellLadder] ${text}\x1b[0m\r\n`); }
  focus() { this.term.focus(); }
  dispose() {
    this.closedByUs = true; clearTimeout(this.timer); this.ro.disconnect();
    try { this.ws?.close(); } catch { /* ignore */ }
    this.term.dispose();
  }
}

// ------------------------------------------------------------ rendering
function renderNav() {
  const nav = clear($('level-nav'));
  nav.append(el('h2', { text: 'Levels' }));
  const ul = el('ul');
  for (const l of overview.levels) {
    const state = { completed: 'done', available: 'open', locked: 'locked' }[l.state] || l.state;
    ul.append(el('li', {}, el('button', {
      class: 'lvl', type: 'button', 'aria-current': current?.id === l.id ? 'true' : 'false',
      onclick: () => openLevel(l.id),
    }, el('span', { text: `Level ${l.number}  ${l.title}` }), el('span', { class: 'badge', text: state }))));
  }
  if (overview.pendingNext) {
    ul.append(el('li', {}, el('button', { class: 'lvl', type: 'button', disabled: true, title: 'Unlocked, but not built yet' },
      el('span', { text: `Level ${Number(overview.pendingNext.id.slice(1))}` }), el('span', { class: 'badge', text: 'unlocked · not built yet' }))));
  }
  nav.append(ul, el('p', { class: 'note', text: overview.roadmap || '' }));
}

function listBlock(title, items, mono) {
  return el('div', {}, el('h3', { text: title }), el('ul', {}, items.map((i) => el('li', {}, mono ? el('code', { text: i }) : rich(i)))));
}

function renderMission() {
  const o = clear($('objective'));
  const m = clear($('mission'));
  const c = current;
  o.append(
    el('h2', { id: 'mission-title' }, `Level ${c.number}: ${c.title}`,
      el('span', { class: 'badge', text: `Recreates official ${c.official}` })),
    el('p', {}, rich(c.objective)),
    el('div', { class: 'ctx', 'aria-label': 'Where you are' },
      el('span', {}, el('b', { text: 'Host ' }), el('code', { text: c.context.host })),
      el('span', {}, el('b', { text: 'User ' }), el('code', { text: c.context.user })),
      el('span', {}, el('b', { text: 'Starts in ' }), el('code', { text: c.context.start })),
      el('span', {}, el('b', { text: c.context.where }))),
    el('p', { class: 'hint-line', text: c.context.note }),
    c.earned ? el('div', { class: 'earned' }, el('b', { text: c.earned.label }), el('code', { text: c.earned.value }),
      el('button', { type: 'button', text: 'Copy', onclick: () => navigator.clipboard?.writeText(c.earned.value).catch(() => {}) })) : null);
  m.append(
    el('details', { open: true },
      el('summary', { text: 'Study aids (nothing here gives the answer)' }),
      el('div', { class: 'grid3' },
        listBlock('Concepts to think about', c.concepts, false),
        listBlock('Commands to investigate', c.commands, true),
        el('div', {}, el('h3', { text: 'Documentation to read' }),
          el('ul', {}, c.docs.map((d) => el('li', {}, el('code', { text: d.label }), ` — ${d.why}`)))))));
  // hints: only ones already revealed are ever sent by the server
  const hintsList = el('ol', { class: 'hints', id: 'hints-list', 'aria-label': 'Revealed hints' });
  const hintBtn = el('button', { type: 'button', id: 'hint-btn', onclick: onHint });
  m.append(el('h3', { text: 'Hints' }), hintsList, el('div', { class: 'row' }, hintBtn,
    el('span', { class: 'hint-line', text: 'Hints cost nothing. They are revealed one at a time.' })));
  updateHintBtn();
  // submit
  const input = el('input', { type: 'text', id: 'flag-input', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Access code for the next level', placeholder: 'Paste the access code' });
  const form = el('form', { class: 'row', onsubmit: (e) => { e.preventDefault(); onSubmit(input.value); } },
    input, el('button', { class: 'primary', type: 'submit', text: 'Check code' }));
  m.append(el('h3', { text: 'Submit the code' }), form, el('div', { id: 'submit-result', role: 'status', 'aria-live': 'polite' }));
  // actions
  m.append(el('h3', { text: 'Lab tools' }), el('div', { class: 'row' },
    el('button', { type: 'button', text: 'Check lab health', onclick: onHealth }),
    el('button', { type: 'button', text: 'Reset this level', onclick: onReset }),
    el('button', { type: 'button', text: 'Show the solution…', onclick: onSolution })));
  renderAfter();
}

function updateHintBtn(focusLast = false) {
  const c = current;
  const list = clear($('hints-list'));
  c.hints.forEach((h, i) => list.append(el('li', { tabindex: '-1', id: `hint-${i + 1}` }, rich(h))));
  list.hidden = c.hints.length === 0;
  const used = c.hints.length;
  const btn = $('hint-btn');
  btn.textContent = used >= c.hintTotal ? 'All hints shown' : `Show hint ${used + 1} of ${c.hintTotal}`;
  btn.disabled = used >= c.hintTotal;
  if (focusLast && used) $(`hint-${used}`)?.focus();
}

function renderAfter() {
  const a = $('after'); const c = current;
  if (!c.progress.completed && !c.progress.solutionRevealed) { a.hidden = true; clear(a); return; }
  api(`/levels/${c.id}/debrief`).then(({ debrief: d }) => {
    clear(a); a.hidden = false;
    a.append(el('h2', { id: 'after-title', text: `What Level ${c.number} taught` }), el('p', {}, rich(d.why)));
    a.append(el('h3', { text: 'Parts of the command' }), el('table', { class: 'kv' }, d.breakdown.map((r) => el('tr', {}, el('th', {}, el('code', { text: r.part })), el('td', {}, rich(r.meaning))))));
    a.append(el('h3', { text: 'Common mistakes and what the error means' }), el('table', { class: 'kv' },
      d.mistakes.map((r) => el('tr', {}, el('th', {}, el('code', { text: r.attempt })), el('td', {}, el('code', { text: r.error }), el('br'), rich(r.meaning))))));
    a.append(el('h3', { text: 'Other ways that also work' }), el('ul', {}, d.alternatives.map((t) => el('li', {}, rich(t)))));
    a.append(el('h3', { text: 'Real-world lesson' }), el('p', {}, rich(d.realWorld)), el('p', {}, el('b', { text: 'Defensive angle: ' }), rich(d.defensive)));
    a.append(el('div', { class: 'paper' }, el('b', { text: 'For your paper notes: ' }), rich(d.question)));
  }).catch(() => { a.hidden = true; });
}

// ------------------------------------------------------------ actions
async function onHint() {
  try {
    const r = await api(`/levels/${current.id}/hint`, { method: 'POST', body: {} });
    if (r.text) current.hints.push(r.text);
    current.progress.hintsUsed = r.index; updateHintBtn(true);
  } catch (e) { flash(e.message, 'bad'); }
}

function flash(text, kind = 'info') {
  const box = $('submit-result'); if (!box) return;
  clear(box); box.append(el('div', { class: `result ${kind}`, text }));
}

async function onSubmit(value) {
  try {
    const r = await api(`/levels/${current.id}/submit`, { method: 'POST', body: { flag: value } });
    const box = clear($('submit-result'));
    box.append(el('div', { class: `result ${r.correct ? 'ok' : 'bad'}`, text: r.message }));
    if (r.note) box.append(el('div', { class: 'result info', text: r.note }));
    if (r.correct) {
      if (r.next && !r.next.built) box.append(el('div', { class: 'result info', text: `Level ${Number(r.next.id.slice(1))} is now unlocked, but it is not built yet. It arrives in a later milestone.` }));
      current.progress = r.progress; await refreshOverview(); renderAfter();
    }
  } catch (e) { flash(e.message, 'bad'); }
}

const CAT_LABEL = {
  infrastructure: 'Infrastructure (lab must provide these)',
  restriction: 'Expected restrictions (part of the puzzle)',
  learner: 'Changes to your files',
  unknown: 'Unknown',
};
const ST_LABEL = { ok: 'OK', fail: 'PROBLEM', changed: 'CHANGED', unknown: 'UNKNOWN' };
const VERDICT = {
  healthy: ['ok', 'Everything the lab must provide is in place.'],
  infrastructure_problem: ['bad', 'The lab itself has a problem. This is not the puzzle. See the PROBLEM lines below.'],
  lab_fault: ['bad', 'A restriction that should block you is not working. That is a lab fault.'],
  learner_modified: ['warn', 'The lab is running, but files for this level differ from their starting state. That is fine if you changed them on purpose. “Reset this level” restores them.'],
  unknown: ['warn', 'Some checks could not be decided. Read the UNKNOWN lines. Nothing was changed.'],
};

async function onHealth() {
  const body = el('div', {}, el('p', { text: 'Checking…' }));
  showDialog('Lab health', body, [{ label: 'Close' }]);
  let r;
  try { r = await api(`/levels/${current.id}/health`); } catch (e) { clear(body).append(el('p', { class: 'result bad', text: e.message })); return; }
  clear(body);
  const [cls, text] = VERDICT[r.verdict] || ['warn', r.verdict];
  body.append(el('p', { class: `result ${cls}`, text }));
  const ws = pane0() ? pane0().status : 'none';
  const termLine = { connected: ['ok', 'Browser terminal connected'], connecting: ['unknown', 'Browser terminal is connecting'] }[ws] || ['fail', `Browser terminal is ${ws}. Use the banner above the terminal to reconnect.`];
  body.append(el('h3', { text: 'Your browser' }), el('ul', { class: 'checks' }, el('li', {}, el('span', { class: `st ${termLine[0]}`, text: ST_LABEL[termLine[0]] }), el('span', {}, termLine[1]))));
  for (const cat of ['infrastructure', 'restriction', 'learner', 'unknown']) {
    const items = r.checks.filter((c) => c.category === cat);
    if (!items.length) continue;
    body.append(el('h3', { text: CAT_LABEL[cat] }), el('ul', { class: 'checks' }, items.map((c) =>
      el('li', {}, el('span', { class: `st ${c.status}`, text: ST_LABEL[c.status] || c.status }), el('span', {}, c.label, c.detail ? el('div', { class: 'det', text: c.detail }) : null)))));
  }
  body.append(el('p', { class: 'hint-line', text: 'This check does not solve anything and does not repair anything.' }));
}

async function onReset() {
  let scope;
  try { scope = (await api(`/levels/${current.id}/reset-scope`)).scope; } catch (e) { flash(e.message, 'bad'); return; }
  const body = el('div', {},
    el('p', { text: 'Reset restores this level to its starting state.' }),
    el('h3', { text: 'Will be recreated' }), el('ul', {}, scope.recreated.map((t) => el('li', { text: t }))),
    el('h3', { text: 'Will be ended' }), el('ul', {}, scope.ended.map((t) => el('li', { text: t }))),
    el('h3', { text: 'Will be kept' }), el('ul', {}, scope.kept.map((t) => el('li', { text: t }))));
  showDialog('Reset this level?', body, [
    { label: 'Cancel' },
    { label: 'Reset this level', danger: true, run: async () => {
      try { await api(`/levels/${current.id}/reset`, { method: 'POST', body: { confirm: true } }); flash('Level reset. A new shell is opening.', 'ok'); panes.forEach((p) => p.connect()); }
      catch (e) { flash(e.message, 'bad'); }
    } },
  ]);
}

async function onSolution() {
  showDialog('Show the solution?', el('p', { text: 'This reveals the full answer path. You can still learn from it, and nothing is lost. Hints and your progress stay as they are. Retry later with a fresh mind if you prefer.' }), [
    { label: 'Not yet' },
    { label: 'Show the solution', primary: true, run: async () => {
      try {
        const r = await api(`/levels/${current.id}/solution`, { method: 'POST', body: { confirm: true } });
        current.progress.solutionRevealed = true;
        showDialog('Solution', [el('p', {}, rich(r.solution.text)), el('pre', { class: 'clip-view' }, r.solution.commands.join('\n'))], [{ label: 'Close' }]);
        renderAfter(); refreshOverview();
      } catch (e) { flash(e.message, 'bad'); }
    } },
  ]);
}

// ------------------------------------------------------------ level loading
async function refreshOverview() {
  overview = await api('/state');
  settings = overview.settings;
  renderNav(); renderLabChip();
}
function renderLabChip() {
  const c = $('lab-chip');
  c.textContent = overview.lab.reachable ? 'Lab: running' : 'Lab: not answering';
  c.className = 'chip';
}
async function openLevel(id, { focus = true } = {}) {
  current = await api(`/levels/${id}`);
  panes.forEach((p) => p.dispose()); panes = [];
  $('terminal-host').replaceChildren(); clear($('extra-terminals'));
  $('term-label').textContent = current.terminals[0].label;
  renderMission(); renderNav();
  applyHeight();
  panes.push(new TermPane($('terminal-host'), current.id, current.terminals[0].role));
  current.terminals.slice(1).forEach((t, i) => {
    const chip = el('span', { class: 'chip', role: 'status', 'aria-live': 'polite', id: `term-status-${i + 2}`, text: 'Not connected' });
    const banner = el('div', { class: 'banner', id: `term-banner-${i + 2}`, hidden: true });
    const host = el('div', { class: 'term-host ' + settings.termHeight, id: `terminal-host-${i + 2}`, tabindex: '-1' });
    $('extra-terminals').append(el('div', { class: 'extra-term' },
      el('div', { class: 'term-bar' }, el('h3', { text: 'Second terminal' }), el('span', { class: 'label', text: t.label }), chip), banner, host));
    panes.push(new TermPane(host, current.id, t.role, { chip, banner }));
  });
  if (focus) pane0().focus();
}
function applyHeight() {
  const h = $('terminal-host'); h.className = 'term-host ' + settings.termHeight;
  document.querySelectorAll('#extra-terminals .term-host').forEach((x) => { x.className = 'term-host ' + settings.termHeight; });
  $('term-height').value = settings.termHeight;
}

// ------------------------------------------------------------ settings and tools
async function saveSettings(patch) {
  try { settings = await api('/settings', { method: 'PUT', body: patch }); } catch (e) { flash(e.message, 'bad'); }
}
$('font-minus').addEventListener('click', async () => { await saveSettings({ fontSize: settings.fontSize - 1 }); panes.forEach((p) => p.setFont(settings.fontSize)); });
$('font-plus').addEventListener('click', async () => { await saveSettings({ fontSize: settings.fontSize + 1 }); panes.forEach((p) => p.setFont(settings.fontSize)); });
$('term-height').addEventListener('change', async (e) => { await saveSettings({ termHeight: e.target.value }); applyHeight(); panes.forEach((p) => p.refit()); });

// whitespace made visible, never sent anywhere
$('clip-input').addEventListener('input', (e) => {
  const v = e.target.value; const view = clear($('clip-view'));
  for (const ch of v) {
    const vis = { ' ': '·', '\t': '→', '\n': '↵', '\r': '␍' }[ch];
    view.append(vis ? el('span', { class: 'ws', text: vis }) : document.createTextNode(ch));
  }
  view.append(document.createTextNode(`\n(${[...v].length} characters; · space, → tab, ↵ newline)`));
});

// full reset needs typed confirmation
$('reset-all-confirm').addEventListener('input', (e) => { $('reset-all-btn').disabled = e.target.value !== 'RESET ALL PROGRESS'; });
$('reset-all-btn').addEventListener('click', async () => {
  try {
    const r = await api('/reset-all', { method: 'POST', body: { confirm: $('reset-all-confirm').value } });
    $('reset-all-msg').textContent = `Done. Backup saved as ${r.backup}. Reloading…`;
    setTimeout(() => location.reload(), 800);
  } catch (e) { $('reset-all-msg').textContent = e.message; }
});

document.querySelector('.skip').addEventListener('click', (e) => { e.preventDefault(); pane0()?.focus(); });

// ------------------------------------------------------------ boot
(async function main() {
  try {
    await refreshOverview();
    const first = overview.levels.find((l) => l.state === 'available') || overview.levels[0];
    await openLevel(first.id, { focus: false });
  } catch (e) {
    $('mission').append(el('p', { class: 'result bad', text: `Could not load the game: ${e.message}` }));
  }
  setInterval(() => refreshOverview().catch(() => { $('lab-chip').textContent = 'App not answering'; $('lab-chip').className = 'chip bad'; }), 10000);
})();
