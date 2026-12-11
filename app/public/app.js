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
function copyButton(label, getText) {
  const b = el('button', { type: 'button', text: label });
  b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(getText()); b.textContent = 'Copied'; setTimeout(() => { b.textContent = label; }, 1500); }
    catch { b.textContent = 'Select the text and copy it by hand'; }
  });
  return b;
}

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
let settings = { fontSize: 15, termHeight: 'normal', mode: 'guided', reviewEnabled: true, reviewDays: [1, 3, 7] };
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
    // A new connection replaces the old one for good: without this, the late close of a socket the lab has just ended
    // would schedule a second reconnect, and the two sockets would take the shell from each other.
    clearTimeout(this.timer);
    if (this.ws) { const old = this.ws; old.onopen = old.onmessage = old.onclose = null; try { old.close(); } catch { /* already closed */ } }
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
        const locked = /phase_locked/.test(String(m.error) + String(m.message));
        this.setStatus('error', infra ? 'Lab unavailable' : locked ? 'Not open yet' : 'Cannot open shell', locked ? 'warn' : 'bad');
        this.banner(locked ? 'info' : 'bad', infra
          ? 'The lab container is not answering. This is an infrastructure problem, not part of the puzzle. Use “Check lab health”, or run: docker compose ps'
          : locked ? 'This terminal opens after the earlier phase of the mission has been checked. Run mission-check in the first terminal; when that phase passes, try again.'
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
const sideOpen = new Set();   // which optional sections the learner opened (kept across the periodic refresh)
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
    ul.append(el('li', {}, el('button', { class: 'lvl', type: 'button', disabled: true, id: 'no-level-34', title: 'The official chain ends at level 33' },
      el('span', { text: `Level ${Number(overview.pendingNext.id.slice(1))}` }), el('span', { class: 'badge', text: 'does not exist (the official chain ends at 33)' }))));
  }
  nav.append(ul);
  const side = (title, note, list, id) => {
    if (!list?.length) return;
    const d = el('details', { class: 'side-nav', id });
    if (sideOpen.has(id) || list.some((l) => l.id === current?.id)) d.open = true;
    d.addEventListener('toggle', () => { if (d.open) sideOpen.add(id); else sideOpen.delete(id); });
    const sul = el('ul');
    for (const l of list) {
      const st = { completed: 'done', available: 'open', locked: 'locked' }[l.state] || l.state;
      const extra = l.seeds?.count ? ` · ${l.seeds.count} data set${l.seeds.count === 1 ? '' : 's'} solved` : '';
      sul.append(el('li', {}, el('button', {
        class: 'lvl', type: 'button', 'aria-current': current?.id === l.id ? 'true' : 'false', disabled: l.state === 'locked',
        title: l.state === 'locked' ? (l.unlockNote || 'Locked') : '',
        onclick: () => openLevel(l.id),
      }, el('span', { text: `${l.label}  ${l.title}` }),
        el('span', { class: 'badge', text: (l.kind === 'sandbox' ? 'open' : st) + extra }))));
    }
    d.append(el('summary', { text: title }), el('p', { class: 'note', text: note }), sul);
    nav.append(d);
  };
  side('Practice (optional)', 'Not part of the official levels. Small exercises that prepare you for what comes next. Nothing is required.', overview.practice, 'nav-practice');
  side('Variations (optional)', 'The same skill with different data. Each one opens when you finish the levels it practises.', overview.variations, 'nav-variations');
  side('Practical missions (optional)', 'Original missions, not part of the official levels: real tasks with a checker you run yourself (`mission-check`). Each opens when you finish the levels it builds on.', overview.extra, 'nav-extra');
  side('Original capstone (34th playable mission)', 'ShellLadder\'s own final mission. It is not an official level and not one of the E-missions. It opens when you finish Level 33.', overview.capstone, 'nav-capstone');
}

// Optional "pipelines, stage by stage" view of the practice area. The output was produced by really running each stage on the
// sample files (see docs/LEARNING.md); the page only shows it. Every piece of text is set with textContent.
function demoBlock() {
  const out = el('div', { id: 'demo-out', 'aria-live': 'polite' });
  const pick = el('select', { id: 'demo-pick', 'aria-label': 'Pipeline to look at' });
  let loaded = false;
  const show = (demo) => {
    clear(out);
    out.append(el('p', { class: 'hint-line', text: 'Each step below is the pipeline so far. The output is real: these commands were run on the sample files as they were set up. Try your own version in the terminal first, then compare.' }));
    const ol = el('ol', { class: 'demo-stages' });
    demo.stages.forEach((s, i) => ol.append(el('li', { class: 'demo-stage' },
      el('p', {}, el('b', { text: `Step ${i + 1} adds: ` }), el('code', { text: s.added })),
      el('p', {}, rich(s.explain)),
      el('p', { class: 'hint-line' }, 'Ran so far: ', el('code', { text: s.command })),
      el('pre', { class: 'demo-result', text: s.lines.length ? s.lines.join('\n') : '(no output)' }),
      el('p', { class: 'hint-line', text: `${s.total} line${s.total === 1 ? '' : 's'} of output${s.total > s.lines.length ? `, the first ${s.lines.length} shown` : ''}.` }))));
    out.append(ol);
  };
  const load = async () => {
    if (loaded) return; loaded = true;
    try {
      const r = await api('/demos');
      if (!r.demos.length) { out.append(el('p', { text: 'No pipelines are available right now.' })); return; }
      for (const d of r.demos) pick.append(el('option', { value: d.id, text: d.question }));
      pick.addEventListener('change', () => show(r.demos.find((d) => d.id === pick.value)));
      show(r.demos[0]);
    } catch (e) { loaded = false; out.append(el('p', { text: `Could not load the pipelines: ${e.message}` })); }
  };
  const d = el('details', { id: 'demos' }, el('summary', { text: 'Pipelines, stage by stage (optional)' }),
    el('p', { text: 'Pick a question about the sample data to see one known way to answer it, one stage at a time, with the real output after each stage.' }),
    el('label', { for: 'demo-pick', text: 'Question: ' }), pick, out);
  d.addEventListener('toggle', () => { if (d.open) load(); });
  return d;
}

function listBlock(title, items, mono) {
  return el('div', {}, el('h3', { text: title }), el('ul', {}, items.map((i) => el('li', {}, mono ? el('code', { text: i }) : rich(i)))));
}

function renderMission() {
  const o = clear($('objective'));
  const m = clear($('mission'));
  const c = current;
  o.append(...[
    el('h2', { id: 'mission-title' }, `${c.label}: ${c.title}`,
      el('span', { class: 'badge', text: c.badge })),
    el('p', {}, rich(c.objective)),
    c.ideas ? el('div', {}, el('h3', { text: 'Questions you could answer with this data' }), el('ul', {}, c.ideas.map((i) => el('li', {}, rich(i))))) : null,
    c.hasDemos ? demoBlock() : null,
    el('div', { class: 'ctx', 'aria-label': 'Where you are' },
      el('span', {}, el('b', { text: 'Host ' }), el('code', { text: c.context.host })),
      el('span', {}, el('b', { text: 'User ' }), el('code', { text: c.context.user })),
      el('span', {}, el('b', { text: 'Starts in ' }), el('code', { text: c.context.start })),
      el('span', {}, el('b', { text: c.context.where }))),
    el('p', { class: 'hint-line', text: c.context.note }),
    c.earned ? el('div', { class: 'earned' }, el('b', { text: c.earned.label }), el('code', { text: c.earned.value }),
      el('button', { type: 'button', text: 'Copy', onclick: () => navigator.clipboard?.writeText(c.earned.value).catch(() => {}) })) : null,
    c.presentation.retrying ? el('div', { class: 'banner info', id: 'retry-banner' },
      el('span', { text: 'Retry in progress: the explanations stay hidden until you submit the code again. Your earlier record is kept.' }),
      el('button', { type: 'button', text: 'Cancel the retry', onclick: onCancelRetry })) : null,
  ].filter(Boolean));   // native append() would print a null as the text "null"
  m.append(studyBlock(c));
  if (c.hasSubmit) {
    // hints: only ones already revealed are ever sent by the server
    const hintsList = el('ol', { class: 'hints', id: 'hints-list', 'aria-label': 'Revealed hints' });
    const hintBtn = el('button', { type: 'button', id: 'hint-btn', onclick: onHint });
    m.append(el('h3', { text: 'Hints' }), hintsList, el('div', { class: 'row' }, hintBtn,
      el('span', { class: 'hint-line', text: 'Hints cost nothing. They are revealed one at a time.' })));
    updateHintBtn();
    // submit
    const ladder = c.id.startsWith('L');
    const input = el('input', { type: 'text', id: 'flag-input', autocomplete: 'off', spellcheck: 'false',
      'aria-label': ladder ? 'Access code for the next level' : 'Confirmation code', placeholder: ladder ? 'Paste the access code' : 'Paste the confirmation code' });
    const form = el('form', { class: 'row', onsubmit: (e) => { e.preventDefault(); onSubmit(input.value); } },
      input, el('button', { class: 'primary', type: 'submit', text: 'Check code' }));
    m.append(el('h3', { text: 'Submit the code' }), form, el('div', { id: 'submit-result', role: 'status', 'aria-live': 'polite' }));
    m.append(recordLine(c));
  } else {
    m.append(el('div', { id: 'submit-result', role: 'status', 'aria-live': 'polite' }));
  }
  m.append(explainBlock(), investigationBlock());
  // actions
  m.append(el('h3', { text: 'Lab tools' }), el('div', { class: 'row' },
    el('button', { type: 'button', text: 'Check lab health', onclick: onHealth }),
    el('button', { type: 'button', text: 'Reset this level', onclick: onReset }),
    c.hasSubmit ? el('button', { type: 'button', text: 'Show the solution…', onclick: onSolution }) : null));
  renderAfter();
}

function studyBlock(c) {
  const grid = el('div', { class: 'grid3', id: 'study-grid' });
  const fill = (d) => {
    clear(grid).append(
      listBlock('Concepts to think about', d.concepts, false),
      listBlock('Commands to investigate', d.commands, true),
      el('div', {}, el('h3', { text: 'Documentation to read' }),
        el('ul', {}, d.docs.map((x) => el('li', {}, el('code', { text: x.label }), ` — ${x.why}`)))));
  };
  const hidden = c.presentation.studyHidden;
  const why = c.presentation.retrying ? 'a retry hides them at first' : 'Challenge mode hides them at first';
  const box = el('details', { open: true },
    el('summary', { text: hidden ? `Study aids (hidden: ${why}; open them whenever you want)` : 'Study aids (nothing here gives the answer)' }), grid);
  if (hidden) {
    const btn = el('button', { type: 'button', text: 'Show the study aids' });
    btn.addEventListener('click', async () => {
      try { fill(await api(`/levels/${c.id}/study`)); btn.remove(); } catch (e) { flash(e.message, 'bad'); }
    });
    grid.append(btn);
  } else fill(c);
  return box;
}

function recordLine(c) {
  const p = c.progress;
  const bits = [p.completed ? 'solved' : 'not solved yet', `${p.hintsUsed} hint${p.hintsUsed === 1 ? '' : 's'} shown`,
    p.solutionRevealed ? 'solution was revealed' : 'solution not revealed'];
  if (p.retries.count) bits.push(`${p.retries.count} retr${p.retries.count === 1 ? 'y' : 'ies'}, ${p.retries.withoutHelp} with no in-app help and no outside help`);
  const cb = el('input', { type: 'checkbox', id: 'outside-help' });
  cb.checked = !!p.outsideHelp;
  cb.addEventListener('change', async () => {
    try { const r = await api(`/levels/${c.id}/outside-help`, { method: 'POST', body: { value: cb.checked } }); current.progress = r.progress; } catch (e) { flash(e.message, 'bad'); }
  });
  return el('div', { class: 'flagline', id: 'record-line' },
    el('p', { text: `This level so far: ${bits.join(' · ')}.` }),
    el('label', {}, cb, ' Someone or something outside this app helped me with this attempt (you tell me; I never guess).'));
}

function explainBlock() {
  const ta = el('textarea', { class: 'err-in', id: 'err-in', 'aria-label': 'Error text to explain', placeholder: 'Paste the error lines from the terminal', spellcheck: 'false' });
  const out = el('div', { class: 'explain-out', id: 'err-out', role: 'status', 'aria-live': 'polite' });
  const run = async () => {
    clear(out);
    try {
      const r = await api('/explain-error', { method: 'POST', body: { text: ta.value } });
      if (r.unknown) { out.append(el('p', { class: 'result info', text: r.note })); return; }
      for (const m of r.matches) {
        out.append(el('div', { class: `item ${m.certainty}` },
          el('div', { class: 'raw', text: m.line }),
          el('b', { text: m.title }), el('p', {}, rich(m.explain)),
          m.checks.length ? el('ul', {}, m.checks.map((x) => el('li', {}, el('code', { text: x })))) : null,
          m.certainty === 'several' ? el('p', { class: 'flagline', text: 'Several causes print this same text, so I cannot say which one applies to you.' }) : null));
      }
      if (r.unmatchedLines) out.append(el('p', { class: 'flagline', text: `${r.unmatchedLines} other line(s) were not recognised.` }));
      out.append(el('p', { class: 'flagline', text: r.note }));
    } catch (e) { out.append(el('p', { class: 'result bad', text: e.message })); }
  };
  return el('details', { id: 'explain-box' },
    el('summary', { text: 'Explain this error (optional)' }),
    el('p', { class: 'hint-line', text: 'Your raw output stays in the terminal. This only looks the message up in a list of known meanings. Nothing you paste here is saved.' }),
    ta, el('div', { class: 'row' }, el('button', { type: 'button', text: 'Explain', onclick: run })), out);
}

function investigationBlock() {
  const pre = el('pre', { class: 'card-copy', id: 'inv-card' });
  const box = el('details', { id: 'inv-box' }, el('summary', { text: 'Investigation card for paper (optional)' }),
    el('p', { class: 'hint-line', text: 'Copy it onto paper and fill it in as you work. The page keeps nothing you write.' }), pre,
    el('div', { class: 'row' }, copyButton('Copy the card', () => pre.textContent)));
  box.addEventListener('toggle', async () => {
    if (box.open && !pre.textContent) { try { pre.textContent = (await api('/cards/investigation')).text; } catch (e) { pre.textContent = e.message; } }
  });
  return box;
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
  if (!c.hasSubmit || (!c.progress.completed && !c.progress.solutionRevealed) || c.presentation.retrying) { a.hidden = true; clear(a); return; }   // a retry keeps the explanations closed
  api(`/levels/${c.id}/debrief`).then(({ debrief: d }) => {
    clear(a); a.hidden = false;
    a.append(el('h2', { id: 'after-title', text: `What ${c.label} taught` }), el('p', {}, rich(d.why)));
    a.append(el('h3', { text: 'Parts of the command' }), el('table', { class: 'kv' }, d.breakdown.map((r) => el('tr', {}, el('th', {}, el('code', { text: r.part })), el('td', {}, rich(r.meaning))))));
    a.append(el('h3', { text: 'Common mistakes and what the error means' }), el('table', { class: 'kv' },
      d.mistakes.map((r) => el('tr', {}, el('th', {}, el('code', { text: r.attempt })), el('td', {}, el('code', { text: r.error }), el('br'), rich(r.meaning))))));
    a.append(el('h3', { text: 'Other ways that also work' }), el('ul', {}, d.alternatives.map((t) => el('li', {}, rich(t)))));
    a.append(el('h3', { text: 'Real-world lesson' }), el('p', {}, rich(d.realWorld)), el('p', {}, el('b', { text: 'Defensive angle: ' }), rich(d.defensive)));
    a.append(el('div', { class: 'paper' }, el('b', { text: 'For your paper notes: ' }), rich(d.question)));
    const card = el('pre', { class: 'card-copy', id: 'reflection-card', text: 'Loading the card…' });
    a.append(el('h3', { text: 'Reflection card for paper' }), el('p', { class: 'hint-line', text: 'Copy it onto paper and fill in the blanks yourself. The page keeps nothing you write.' }), card,
      el('div', { class: 'row' }, copyButton('Copy the card', () => card.textContent)));
    api(`/levels/${c.id}/card`).then((r) => { card.textContent = r.text; }).catch((e) => { card.textContent = e.message; });
    if (c.progress.completed && c.hasNewSeed) {
      const s = c.progress.seeds || { count: 0, withoutHelp: 0 };
      a.append(el('h3', { text: 'Same skill, new data' }),
        el('p', { id: 'seed-line', text: `Data sets solved so far: ${s.count}, of which ${s.withoutHelp} with no in-app help and no outside help. This counts what happened; it does not measure what you understand.` }),
        el('div', { class: 'row' }, el('button', { type: 'button', id: 'new-seed', text: 'Give me new data…', onclick: onNewSeed })),
        el('p', { class: 'hint-line', text: 'The task is the same; the files, names and codes are different. Your earlier results stay in your record.' }));
    }
    if (c.progress.completed && c.hasRetry) {
      a.append(el('h3', { text: 'Try it again' }),
        el('p', { text: 'A retry puts this level back to its start and hides the explanations until you finish. What you have already earned stays. Pick how strictly you want to practise:' }),
        el('div', { class: 'row' },
          el('button', { type: 'button', id: 'retry-closed', text: 'Retry: closed-notes recall…', onclick: () => onRetry('closed-notes') }),
          el('button', { type: 'button', id: 'retry-open', text: 'Retry: realistic practice (manuals and notebook allowed)…', onclick: () => onRetry('open-notes') })),
        el('p', { class: 'hint-line', text: 'Closed-notes is about recall without looking things up; realistic practice is how real work goes. Neither is enforced: you decide what you allow yourself.' }));
    }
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
      if (r.next && !r.next.exists) box.append(el('div', { class: 'result info', text: `The official chain ends here: there is no official level ${Number(r.next.id.slice(1))}. ShellLadder's original capstone is now open in the list on the left. It is not an official level.` }));
      current.progress = r.progress;
      $('record-line')?.replaceWith(recordLine(current));     // it said "not solved yet" until now
      if (r.retryCompleted) { await reloadDetail(); flash(r.message, 'ok'); } else renderAfter();
      await refreshOverview(); loadReview();
    }
  } catch (e) { flash(e.message, 'bad'); }
}


async function reloadDetail() {
  const id = current.id;
  current = await api(`/levels/${id}`);
  renderMission(); renderNav();
}
async function onRetry(style) {
  showDialog('Retry this level?', [
    el('p', { text: 'The level goes back to its starting state: its files are recreated and its shells and processes end. Your earlier solve, hints and notes-free record are all kept.' }),
    el('p', { text: 'Concept cards, the debrief and the paper card stay hidden until you submit the code again. Hints and the solution are still there if you want them; using them is recorded without judgement.' }),
    el('p', { text: style === 'closed-notes' ? 'You chose closed-notes recall: try it without manuals or your notebook.' : 'You chose realistic practice: manuals and your notebook are fine.' })], [
    { label: 'Not now' },
    { label: 'Start the retry', primary: true, run: async () => {
      try {
        await api(`/levels/${current.id}/retry`, { method: 'POST', body: { confirm: true, style } });
        await reloadDetail(); panes.forEach((p) => p.connect());
      } catch (e) { flash(e.message, 'bad'); }
    } },
  ]);
}
async function onNewSeed() {
  showDialog('Start again with new data?', [
    el('p', { text: 'The files for this variation are recreated with different data and a different code. Shells and processes of this mission end.' }),
    el('p', { text: 'The result you already have stays in your record. The explanations stay closed until you submit the new code.' })], [
    { label: 'Not now' },
    { label: 'Give me new data', primary: true, run: async () => {
      try {
        await api(`/levels/${current.id}/new-seed`, { method: 'POST', body: { confirm: true } });
        await reloadDetail(); await refreshOverview(); panes.forEach((p) => p.connect());
      } catch (e) { flash(e.message, 'bad'); }
    } },
  ]);
}
async function onCancelRetry() {
  try { await api(`/levels/${current.id}/retry`, { method: 'POST', body: { cancel: true } }); await reloadDetail(); } catch (e) { flash(e.message, 'bad'); }
}

// ------------------------------------------------------------ review suggestions (shown only here, never pushed)
async function loadReview() {
  const box = $('review');
  let r;
  try { r = await api('/review'); } catch { box.hidden = true; return; }
  if (!r.enabled || !r.due.length) { box.hidden = true; clear(box); return; }
  clear(box); box.hidden = false;
  box.append(el('h2', { id: 'review-title', text: 'Worth another look' }),
    el('p', { class: 'hint-line', text: 'These levels were solved a while ago. Going back to them is optional. This is a practical reminder, not a measure of anything.' }));
  for (const d of r.due) {
    box.append(el('div', { class: 'review-item' },
      el('span', { text: `${d.label}: ${d.title} (solved ${d.afterDays}+ days ago)` }),
      el('button', { type: 'button', text: 'Open it', onclick: () => openLevel(d.id) }),
      el('button', { type: 'button', text: 'I looked at it again', onclick: async () => { await api(`/review/${d.id}/done`, { method: 'POST', body: {} }); loadReview(); } })));
  }
  box.append(el('button', { type: 'button', text: 'Hide for now', onclick: () => { box.hidden = true; } }));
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


// ------------------------------------------------------------ learning settings and record
function syncLearningControls() {
  document.querySelectorAll('input[name=mode]').forEach((r) => { r.checked = r.value === settings.mode; });
  $('review-enabled').checked = !!settings.reviewEnabled;
  [1, 2, 3].forEach((i) => { $(`review-d${i}`).value = settings.reviewDays[i - 1]; });
}
document.querySelectorAll('input[name=mode]').forEach((r) => r.addEventListener('change', async () => {
  if (!r.checked) return;
  await saveSettings({ mode: r.value });
  if (current) await reloadDetail();      // the terminal and its shell stay as they are
}));
$('review-save').addEventListener('click', async () => {
  try {
    settings = await api('/settings', { method: 'PUT', body: { reviewEnabled: $('review-enabled').checked, reviewDays: [1, 2, 3].map((i) => Number($(`review-d${i}`).value)) } });
    syncLearningControls(); $('review-msg').textContent = 'Saved.'; loadReview();
  } catch (e) { $('review-msg').textContent = e.message; }
});
async function loadRecord() {
  try {
    const r = await api('/record');
    $('record-note').textContent = r.note;
    const t = clear($('record-table'));
    t.append(el('tr', {}, ['Level', 'Solved', 'Hints', 'Solution', 'Retries (no help)', 'Outside help'].map((h) => el('th', { text: h }))));
    for (const l of r.levels) {
      t.append(el('tr', {}, el('td', { text: `${l.label} ${l.title}` }), el('td', { text: l.completed ? 'yes' : 'no' }), el('td', { text: String(l.hintsUsed) }),
        el('td', { text: l.solutionRevealed ? 'revealed' : '-' }), el('td', { text: l.seeds ? `${l.seeds.count} data set${l.seeds.count === 1 ? '' : 's'} (${l.seeds.withoutHelp} no help)` : `${l.retries.count} (${l.retries.withoutHelp})` }), el('td', { text: l.outsideHelp ? 'self-reported' : '-' })));
    }
  } catch (e) { $('record-note').textContent = e.message; }
}
$('record-refresh').addEventListener('click', loadRecord);
$('tools').addEventListener('toggle', () => { if ($('tools').open) loadRecord(); });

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
    syncLearningControls(); loadReview();
  } catch (e) {
    $('mission').append(el('p', { class: 'result bad', text: `Could not load the game: ${e.message}` }));
  }
  setInterval(() => refreshOverview().catch(() => { $('lab-chip').textContent = 'App not answering'; $('lab-chip').className = 'chip bad'; }), 10000);
})();
