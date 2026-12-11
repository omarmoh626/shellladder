// Shared helpers for per-level outcome tests. Runs inside the app container, like a browser would talk to the app.
// It may read the app's own database and master key (same container, same user) to compute the code a level
// SHOULD hand out, so a test can compare it with what the learner really finds through the real mechanic.
import { DatabaseSync } from 'node:sqlite';
import { derive } from '/app/src/secrets.js';
import { check, stripAnsi, sleep, openTerm } from './lib.mjs';

export const lid = (n) => `L${String(n).padStart(2, '0')}`;
const db = new DatabaseSync('/data/ladder.db');
db.exec('PRAGMA busy_timeout=3000');
const epoch = () => Number(db.prepare("SELECT value FROM lab_state WHERE key='epoch'").get().value);
export const instanceOf = (n) => db.prepare('SELECT instance FROM progress WHERE level_id=?').get(lid(n))?.instance ?? epoch();
export const passwordOf = (k) => derive('code', k, k > 0 ? instanceOf(k - 1) : instanceOf(0));
export const flagOf = (n) => passwordOf(n + 1);
export const content = async (n) => (await import(`/app/src/content/${typeof n === 'string' ? n : lid(n)}.js`)).default;   // n: ladder number or a mission id such as 'P03'
export const CODE = /\b[A-Za-z0-9]{32}\b/;
export const codeIn = (text) => stripAnsi(text).match(/(?:^|[^A-Za-z0-9])([A-Za-z0-9]{32})(?![A-Za-z0-9])/m)?.[1] ?? null;

/** Complete levels 0..upTo-1 through the API (their real mechanics are tested elsewhere). */
export async function fastForward(c, upTo) {
  for (let k = 0; k < upTo; k++) {
    const st = (await c.get('/state')).json;
    if (st.levels.find((l) => l.id === lid(k))?.completed) continue;
    const r = await c.post(`/levels/${lid(k)}/submit`, { flag: flagOf(k) });
    if (!r.json?.correct) throw new Error(`fast-forward of ${lid(k)} failed: ${JSON.stringify(r.json)}`);
  }
}

export async function term(c, n, role = 'target') { return openTerm(c, { level: lid(n), role }); }

/** Submit the code the learner found. Checks that it is the expected one and that progress moves on. */
export async function finishLevel(c, n, found) {
  check(`L${n}: the code found through the real mechanic is the level's code`, found === flagOf(n), `found ${found}`);
  const r = await c.post(`/levels/${lid(n)}/submit`, { flag: found ?? 'none' });
  check(`L${n}: the page accepts it`, r.json?.correct === true && r.json?.newlyCompleted !== undefined, JSON.stringify(r.json));
  const st = (await c.get('/state')).json;
  const me = st.levels.find((l) => l.id === lid(n));
  check(`L${n}: shows completed and ${st.levels.some((l) => l.id === lid(n + 1)) ? 'the next level opens' : 'the next level is unlocked'}`,
    me?.completed === true);
  const wrong = await c.post(`/levels/${lid(n)}/submit`, { flag: 'Q'.repeat(32) });
  check(`L${n}: a wrong code is still refused after completion`, wrong.json?.correct === false);
}

/** The terminal prompt, used to see whether a command returned. */
export const PROMPT = /(rung\d\d|prac\d\d|var\d\d|ex\d\d|cap34(?:adm)?|bench)@lab:/;

/** Run each documented mistake in the real terminal and compare with what the debrief says. */
export async function verifyMistakes(t, n) {
  const c = await content(n);
  for (const m of c.debrief.mistakes) {
    if (m.verify === 'skip') continue;
    const label = `${typeof n === 'string' ? n : 'L' + n} debrief: \`${m.attempt}\``;
    if (m.verify === 'hang') {
      t.buf = ''; t.send(`${m.attempt}\n`); await sleep(700);
      const waiting = !PROMPT.test(stripAnsi(t.buf).replace(/^.*\n/, ''));
      t.send('\x03'); await t.waitFor(PROMPT, 5000).catch(() => {});
      await sleep(150);
      const printed = m.expect ? stripAnsi(t.buf).includes(m.expect) : true;
      check(`${label} really waits for input (as the explanation says)`, waiting, JSON.stringify(stripAnsi(t.buf).slice(0, 80)));
      if (m.expect) check(`${label} prints "${m.expect}" before it waits`, printed, JSON.stringify(stripAnsi(t.buf).slice(0, 160)));
    } else if (m.verify === 'silent') {
      const r = await t.sh(m.attempt, 30000);
      check(`${label} prints nothing (as the explanation says)`, stripAnsi(r.out).trim() === '', JSON.stringify(r.out.slice(0, 80)));
    } else {
      const r = await t.sh(m.cwd ? `(cd ${m.cwd} && ${m.attempt})` : m.attempt, 60000);
      const seen = [m.error, ...(m.alt || [])].some((x) => stripAnsi(r.out).includes(x));
      check(`${label} really prints "${m.error.slice(0, 50)}"${m.alt ? ' (or ' + m.alt.join(' / ') + ')' : ''}`, seen, JSON.stringify(stripAnsi(r.out).slice(0, 160)));
    }
  }
}

/** Every `man X` page a level points to must exist in this lab (a learner could not follow the pointer otherwise). */
export async function verifyDocs(t, n) {
  const c = await content(n);
  const pages = [];
  for (const d of c.docs || []) {
    for (const part of d.label.split('/')) {
      const m = part.trim().match(/^man (?:(\d) )?([\w.-]+)/);
      if (m) pages.push([m[1], m[2]]);
    }
  }
  for (const [sec, name] of pages) {
    const r = await t.sh(`man -w ${sec || ''} ${name} >/dev/null 2>&1; echo $?`);
    check(`${typeof n === 'string' ? n : 'L' + n} docs: \`man ${sec ? sec + ' ' : ''}${name}\` exists in the lab`, stripAnsi(r.out).trim() === '0');
  }
}

/** Where does this code appear in files the learner can read? (a grep over the places levels use) */
export async function readableCopies(t, code) {
  const r = await t.sh(`grep -rl "${code}" /home /tmp /var /srv /opt /usr/local /etc /work /run 2>/dev/null; echo end`, 90000);
  return stripAnsi(r.out).split('\n').map((s) => s.trim()).filter((s) => s.startsWith('/'));
}

/** Facts every level must satisfy from its own user's point of view.
 *  opts.who: the account the terminal really is (default rungNN); opts.ownReadable=false when that account may not read the level's own password file. */
export async function isolation(t, n, opts = {}) {
  const lvl = `rung${String(n).padStart(2, '0')}`; const nx = `rung${String(n + 1).padStart(2, '0')}`;
  const me = opts.who || lvl;
  const id = await t.sh('id -un');
  check(`L${n}: the terminal is a login as ${me}`, stripAnsi(id.out).trim() === me, stripAnsi(id.out));
  const np = await t.sh(`cat /etc/ladder_pass/${nx}`);
  check(`L${n}: ${nx}'s password file exists but is denied to ${me}`, np.status !== 0 && /Permission denied/.test(np.out), stripAnsi(np.out));
  const nh = await t.sh(`ls /home/${nx}`);
  check(`L${n}: ${nx}'s home is denied`, nh.status !== 0 && /Permission denied/.test(nh.out));
  const own = await t.sh(`cat /etc/ladder_pass/${lvl}`);
  if (opts.ownReadable === false) check(`L${n}: ${lvl}'s password file is denied to ${me} (the page hands the earned code out instead)`, own.status !== 0 && /Permission denied/.test(own.out));
  else check(`L${n}: own password file is readable and is the code earned at the previous level`, codeIn(own.out) === passwordOf(n));
}

/** One level, from its own user's terminal. `copies` = how many readable files may hold the NEXT code verbatim
 *  (1 for a plain file; 0 when the file only holds an encoded form, or a service/ssh login hands it out). */
export function levelRunner(c) {
  return async function level(n, body, { copies = 1, who, ownReadable } = {}) {
    console.log(`\nLevel ${n}`);
    const t = await term(c, n);
    try {
      const nav = (await c.get(`/levels/${lid(n)}`)).json;
      check(`L${n}: detail names the level, its official step and the terminal`, nav.number === n && /→/.test(nav.official) && nav.terminals[0].role === 'target');
      await isolation(t, n, { who, ownReadable });
      const found = await body(t);
      const hits = await readableCopies(t, flagOf(n));
      check(`L${n}: the next code appears verbatim in ${copies} file(s) the learner can read (${hits.join(', ') || 'none'})`, hits.length === copies, JSON.stringify(hits));
      await verifyMistakes(t, n);
      await verifyDocs(t, n);
      await finishLevel(c, n, found);
    } finally { await t.close(); }
  };
}
