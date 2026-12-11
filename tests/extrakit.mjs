// Shared helpers for the tests of the original practical missions (E missions) from batch 3 on (t21 and t22 carry their own older copies).
// Everything here works through the real stack: a real terminal on the mission's own account and the page's own API.
import { check, stripAnsi } from './lib.mjs';
import { sideIsolation, readableCopies, answerOf } from './sidekit.mjs';

export const S = (r) => stripAnsi(typeof r === 'string' ? r : r.out);
export const CODE32 = /\b[A-Za-z0-9]{32}\b/;

/** Write a file from the terminal, byte for byte, without a heredoc (base64 pieces of 1200 chars stay under the tty line limit). */
export async function put(t, path, text) {
  const b64 = Buffer.from(text).toString('base64');
  const r0 = await t.sh(`: > ${path}`);
  if (r0.status !== 0) throw new Error(`cannot write ${path}: ${r0.out}`);
  for (let i = 0; i < b64.length; i += 1200) await t.sh(`printf %s '${b64.slice(i, i + 1200)}' | base64 -d >> ${path}`);
}

export const mc = async (t, phase = '') => {
  const r = await t.sh(`mission-check ${phase}`.trim(), 120000);
  return { ...r, text: S(r), code: S(r).match(/confirmation code: ([A-Za-z0-9]{32})/)?.[1] ?? null };
};
export const notYet = (r, re) => r.status !== 0 && r.code === null && !CODE32.test(r.text) && (!re || re.test(r.text));

export function kit(c) {
  const detail = async (id) => (await c.get(`/levels/${id}`)).json;
  const extra = async (id) => (await c.get('/state')).json.extra.find((v) => v.id === id);

  /** Facts true of every practical mission's terminal. */
  async function commonFacts(t, id, n2, opts = {}) {
    const me = `ex${n2}`;
    await sideIsolation(t, id);
    const d = await detail(id);
    check(`${id}: detail says it is an original practical mission with a label, a retry and no new-data button`,
      d.label === `Mission ${id}` && /Original practical mission/.test(d.badge) && d.hasRetry === true && d.hasNewSeed === false && d.hasSubmit === true, `${d.label} / ${d.badge}`);
    const lib = await t.sh('ls /var/lib/ladder /var/lib/ladder/e 2>&1; cat /var/lib/ladder/e/*.json 2>&1');
    check(`${id}: ${me} cannot list or read the checker's private data`, /Permission denied/.test(S(lib)) && !CODE32.test(S(lib)), S(lib));
    const pw = await t.sh('cat /etc/ladder_pass/rung05 2>&1; cat /etc/ladder_pass/rung34 2>&1');
    check(`${id}: ${me} cannot read ladder passwords`, !CODE32.test(S(pw)), S(pw));
    const sudoAll = await t.sh('sudo -n /bin/cat /etc/shadow 2>&1 | head -2; sudo -n /bin/bash -c id 2>&1 | head -2');
    check(`${id}: sudo does not give ${me} root (no command outside the allowed ones)`, !/root|uid=0|:\$/.test(S(sudoAll).replace(/not allowed|password is required/g, '')) && /password is required|not allowed/.test(S(sudoAll)), S(sudoAll));
    const other = await t.sh('sudo -n -u rung01 id 2>&1 | head -2');
    check(`${id}: ${me} cannot act as a ladder user`, !/uid=11001/.test(S(other)) && /password is required|not allowed/.test(S(other)), S(other));
    const mine = await t.sh('ls -l /usr/local/bin/mission-check; ls /opt/ladder 2>&1 | head -1');
    check(`${id}: the checker program is root-owned and not writable by ${me}; the folder with the checking code cannot be entered`,
      /^-rwxr-xr-x \d+ root root /.test(S(mine).split('\n')[0]) && /Permission denied/.test(S(mine)), S(mine));
    const hits = await readableCopies(t, answerOf(id));
    check(`${id}: the mission's confirmation code is in no file ${me} can read (${hits.join(', ') || 'none'})`, hits.length === 0, JSON.stringify(hits));
    if (!opts.skipFirstCheck) {
      const first = await mc(t);
      check(`${id}: mission-check before any work: refuses, shows NOT YET items, prints no code`, notYet(first, /NOT YET/), first.text.slice(0, 400));
    }
  }

  /** After the solve: submit, record, retry offered. */
  async function finishMission(t, id, r) {
    check(`${id}: mission-check passes and prints "confirmation code: ..."`, r.status === 0 && !!r.code, r.text.slice(-300));
    check(`${id}: the printed code is this mission's code`, r.code === answerOf(id), `${r.code}`);
    const wrong = await c.post(`/levels/${id}/submit`, { flag: 'Q'.repeat(32) });
    check(`${id}: a wrong code is refused kindly`, wrong.json?.correct === false);
    const ok = await c.post(`/levels/${id}/submit`, { flag: r.code });
    check(`${id}: the printed code is accepted`, ok.json?.correct === true && ok.json?.newlyCompleted === true, JSON.stringify(ok.json));
    const v = await extra(id);
    check(`${id}: the page shows it done`, v?.completed === true && v?.state === 'completed', JSON.stringify(v));
  }
  return { detail, extra, commonFacts, finishMission };
}
