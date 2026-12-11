// Helpers for the optional missions (practice P, variations V, extra missions E). Same idea as levelkit.mjs: it reads the
// app's own database to know which code a mission SHOULD hand out, so a test can compare it with what the learner really finds.
import { DatabaseSync } from 'node:sqlite';
import { derive } from '/app/src/secrets.js';
import { check, stripAnsi, sleep, openTerm } from './lib.mjs';
import { codeIn, readableCopies, verifyMistakes, verifyDocs, content } from './levelkit.mjs';

const db = new DatabaseSync('/data/ladder.db');
db.exec('PRAGMA busy_timeout=3000');
const epoch = () => Number(db.prepare("SELECT value FROM lab_state WHERE key='epoch'").get().value);
export const numberOf = (id) => (id === 'C34' ? 400 : { L: 0, P: 100, V: 200, E: 300 }[id[0]] + Number(id.slice(1)));
export const instanceOfId = (id) => db.prepare('SELECT instance FROM progress WHERE level_id=?').get(id)?.instance ?? epoch() * 1000;
export const answerOf = (id) => derive('side-answer', numberOf(id), instanceOfId(id));
export const accountOf = (id) => (id === 'C34' ? 'cap34' : { P: 'prac', V: 'var', E: 'ex' }[id[0]] + id.slice(1));
export const sideTerm = (c, id, role = 'target') => openTerm(c, { level: id, role });
export { codeIn, readableCopies, verifyMistakes, verifyDocs, content, stripAnsi, sleep, check };

/** Submit what the learner found and check the page's reaction. */
export async function finishSide(c, id, found) {
  check(`${id}: the code found through the real mechanic is the mission's code`, found === answerOf(id), `found ${found}`);
  const r = await c.post(`/levels/${id}/submit`, { flag: found ?? 'none' });
  check(`${id}: the page accepts it`, r.json?.correct === true, JSON.stringify(r.json));
  const wrong = await c.post(`/levels/${id}/submit`, { flag: 'Q'.repeat(32) });
  check(`${id}: a wrong code is still refused after completion`, wrong.json?.correct === false);
  return r.json;
}

/** From an optional mission's account: the ladder's data is closed to it, and its own password file is its own. */
export async function sideIsolation(t, id) {
  const me = accountOf(id);
  const who = await t.sh('id -un');
  check(`${id}: the terminal is a login as ${me}`, stripAnsi(who.out).trim() === me, stripAnsi(who.out));
  const l1 = await t.sh('cat /etc/ladder_pass/rung01');
  check(`${id}: ${me} cannot read the ladder's level-1 password file`, l1.status !== 0 && /Permission denied/.test(l1.out), stripAnsi(l1.out));
  const h1 = await t.sh('ls /home/rung01');
  check(`${id}: ${me} cannot list rung01's home`, h1.status !== 0 && /Permission denied/.test(h1.out));
  const other = await t.sh('ls /home/prac00 /home/var01 2>&1 | head -3');
  check(`${id}: ${me} cannot read other optional accounts' homes`, /Permission denied/.test(other.out) || me === 'prac00' || me === 'var01', stripAnsi(other.out));
}
