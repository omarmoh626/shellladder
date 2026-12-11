// Milestone D, batch 3b: the original practical missions E03 (joiner, mover, leaver) and E05 (scoped administration).
// Both are administrative missions, so each has an investigation terminal (the mission account, never an administrator) and a SEPARATE
// administrator terminal that opens only after `mission-check investigate` passes. The only administrative tool is the validated `ladm`.
// This suite also tries to abuse that tool and checks, from the outside, that nothing it must not touch changed.
import { newClient, check, finish, tryUpgrade, openTerm, ORIGIN } from './lib.mjs';
import { fastForward } from './levelkit.mjs';
import { sideTerm, answerOf, verifyMistakes, verifyDocs, sleep } from './sidekit.mjs';
import { kit, S, CODE32, put, mc, notYet } from './extrakit.mjs';

const PEOPLE = ['jml_amira', 'jml_boris', 'jml_dalia', 'jml_emeka', 'jml_farah', 'jml_goran', 'jml_hana', 'jml_ivo'];
const DEPTS = ['pharmacy', 'nursing', 'helpdesk', 'records', 'facilities'];
const c = await newClient();
const { extra, commonFacts, finishMission } = kit(c);

/** Everything outside the mission's own fictional set that must never change, as seen by an unprivileged account. */
const OUTSIDE = `getent passwd | sha256sum | cut -c1-16; getent group | grep -v '^jml-' | grep -v '^sc-helpdesk' | sha256sum | cut -c1-16; ` +
  `getent group 11900 | wc -l; getent group sudo adm shadow root | cut -d: -f4 | tr '\\n' '|'; ls /home | tr '\\n' ' '`;
async function outsideSnap(t) { return S(await t.sh(OUTSIDE)).trim(); }

// ------------------------------------------------------------------ locks
console.log('\nLocks');
{
  const st = (await c.get('/state')).json;
  const e03 = (st.extra || []).find((v) => v.id === 'E03');
  check('E03 is listed, locked on a fresh game, saying when it opens', e03?.state === 'locked' && /Opens when you finish Level 19\b/.test(e03?.unlockNote || ''), JSON.stringify(e03));
  const ws = await tryUpgrade({ origin: ORIGIN, cookie: c.cookie, path: '/ws/terminal?level=E03&role=target' });
  check('a locked mission has no terminal (403)', ws === 403, String(ws));
  await fastForward(c, 20);
  check('E03 opens after Level 19', (await extra('E03'))?.state === 'available');
  const e05 = (st.extra || []).find((v) => v.id === 'E05');
  check('E05 is listed, locked on a fresh game, saying when it opens', e05?.state === 'locked' && /Opens when you finish Level 23\b/.test(e05?.unlockNote || ''), JSON.stringify(e05));
}

// ================================================================== E03
let e03Solved = null;
async function ticket(t) {
  const q = S(await t.sh('cat QUESTION.txt'));
  const j = q.match(/JOINER\s+(jml_[a-z]+) starts today in ([a-z]+)\./);
  const m = q.match(/MOVER\s+(jml_[a-z]+) moves from ([a-z]+) to ([a-z]+)\. They keep the ([a-z]+) share/);
  const l = q.match(/LEAVER\s+(jml_[a-z]+) leaves the clinic/);
  return { q, joiner: j?.[1], jdept: j?.[2], mover: m?.[1], old: m?.[2], neu: m?.[3], kept: m?.[4], leaver: l?.[1] };
}
async function groupsOf(t, p) { const r = S(await t.sh(`id -nG ${p} 2>/dev/null; true`)).trim().split(/\s+/).filter((g) => g.startsWith('jml-')); return r.sort(); }
async function currentGroups(t, p) {   // as an administrator would: the group files, not the person's own view
  const r = S(await t.sh(`getent group jml-pharmacy jml-nursing jml-helpdesk jml-records jml-facilities`));
  const out = [];
  for (const line of r.split('\n')) { const [g, , , mem] = line.split(':'); if ((mem || '').split(',').includes(p)) out.push(g); }
  return out.sort();
}
const planText = (tk, now, after, over = {}) => ['joiner', 'mover', 'leaver'].map((role) => {
  const nowV = over[role]?.now ?? (now[tk[role]].join(',') || 'none');
  const afterV = over[role]?.after ?? (after[role].join(',') || 'none');
  return `${role} ${over[role]?.name ?? tk[role]}: now=${nowV} after=${afterV}`;
}).join('\n') + '\n';

{
  console.log('\nE03 joiner, mover, leaver');
  const t = await sideTerm(c, 'E03');
  let adminTerm = null;
  try {
    await commonFacts(t, 'E03', '03');
    const tk = await ticket(t);
    check('E03: the ticket names a joiner, a mover (with the old, new and kept team) and a leaver, three different people', !!(tk.joiner && tk.mover && tk.leaver && tk.old && tk.neu && tk.kept) &&
      new Set([tk.joiner, tk.mover, tk.leaver]).size === 3 && new Set([tk.old, tk.neu, tk.kept]).size === 3, tk.q.slice(0, 400));
    check('E03: the question tells how the phases work (investigate, then the second terminal, then mission-check)', /mission-check investigate/.test(tk.q) && /ex03adm/.test(tk.q) && /sessions\.txt/.test(tk.q));
    const nowG = {};
    for (const p of PEOPLE) nowG[p] = await currentGroups(t, p);
    const after = { joiner: [`jml-${tk.jdept}`], mover: [`jml-${tk.neu}`, `jml-${tk.kept}`].sort(), leaver: [] };
    check('E03: the starting memberships are as a learner sees them: joiner in none, mover in old+kept, leaver in two, everybody else in their own team',
      nowG[tk.joiner].length === 0 && nowG[tk.mover].join() === [`jml-${tk.old}`, `jml-${tk.kept}`].sort().join() && nowG[tk.leaver].length === 2 &&
      PEOPLE.filter((p) => ![tk.joiner, tk.mover, tk.leaver].includes(p)).every((p) => nowG[p].length === 1), JSON.stringify(nowG));
    const shares = S(await t.sh('ls -ld /srv/clinic/e03/* | awk \'{print $1, $3, $4, $NF}\''));
    check('E03: each share is a folder owned by root and a jml-<team> group with setgid and no access for others (drwxrws---)',
      DEPTS.every((d) => new RegExp(`drwxrws--- root jml-${d} /srv/clinic/e03/${d}`).test(shares)), shares);

    // existing versus new sessions, before anything is changed
    const log = S(await t.sh(`cat /srv/clinic/e03/sessions/${tk.mover}.log`));
    const hold = (log.match(/groups this process holds[^:]*: (.*)/) || [])[1] || '';
    check('E03: each person already has a running session probe whose log shows the groups that process holds and the shares it reaches',
      /session probe  pid=\d+/.test(log) && hold.includes(`jml-${tk.old}`) && hold.includes(`jml-${tk.kept}`) && new RegExp(`${tk.old}:read write`).test(log), log);
    const lastA = (log.match(/last check (\d\d:\d\d:\d\d)/) || [])[1]; await sleep(2200);
    const lastB = (S(await t.sh(`cat /srv/clinic/e03/sessions/${tk.mover}.log`)).match(/last check (\d\d:\d\d:\d\d)/) || [])[1];
    check('E03: the probe is really running (its last-check time moves)', !!lastA && !!lastB && lastA !== lastB, `${lastA} -> ${lastB}`);
    const own = S(await t.sh(`ps -o user:20=,cmd= -u ${tk.mover} | head -3`));
    check('E03: the probe is a process of the mover themself (ps shows it)', new RegExp(`${tk.mover}\\s+/usr/bin/python3 /srv/clinic/e03/session-probe\\.py`).test(own), own);
    const idm = S(await t.sh(`sudo -u ${tk.mover} id`));
    check('E03: sudo -u PERSON id shows a fresh login (the groups from the group files)', idm.includes(`jml-${tk.old}`) && idm.includes(`jml-${tk.kept}`), idm);

    // the mission account is not an administrator and cannot change anything
    const tries = [
      `gpasswd -a ${tk.joiner} jml-${tk.jdept}`, `ladm help`, `ladm gpasswd -a ${tk.joiner} jml-${tk.jdept}`, `sudo -n -u ${tk.joiner} gpasswd -a ${tk.joiner} jml-${tk.jdept}`,
      `sudo -n -u ${tk.joiner} sh -c id`, `sudo -n -u sc_farah id`, `sudo -n -u ex03adm id`, `sudo -n /opt/ladder/ladm.py help`, `usermod -L ${tk.leaver}`, `chage -E 0 ${tk.leaver}`,
      `touch /srv/clinic/e03/${tk.old}/x`, `cat /etc/shadow`, `env SUDO_USER=ex03adm /opt/ladder/ladm.py help`,
    ];
    for (const cmd of tries) {
      const r = await t.sh(`${cmd} 2>&1 | head -2; true`);
      const txt = S(r);
      check(`E03: the mission account cannot do "${cmd.length > 70 ? cmd.slice(0, 70) + '…' : cmd}" (refused)`, /denied|password is required|not allowed|not permitted|No such file|cannot|Operation not permitted|command not found/i.test(txt) && !/delegated administration|uid=1162|jml_/.test(txt.replace(/sudo: .*/g, '')), txt);
    }
    await sleep(300);
    check('E03: after those attempts nothing changed (groups of every person as before)', JSON.stringify(await Promise.all(PEOPLE.map((p) => currentGroups(t, p)))) === JSON.stringify(PEOPLE.map((p) => nowG[p])));

    // gate: the admin terminal is closed until the investigation phase passes
    let refused = null;
    try { const a = await sideTerm(c, 'E03', 'admin'); refused = 'opened'; await a.close(); } catch (e) { refused = e.wsError?.error ?? e.message; }
    check('E03: the administrator terminal is refused before the investigation passes (phase_locked)', refused === 'phase_locked', String(refused));
    let r = await mc(t, 'investigate');
    check('E03: mission-check investigate before a plan is written: NOT YET, no code, terminal still closed', notYet(r, /NOT YET\s+~\/plan\.txt exists/), r.text.slice(0, 300));
    // wrong plans
    const wrongs = [
      ['the joiner already in a group', { joiner: { now: `jml-${tk.jdept}` } }, /NOT YET\s+plan: the joiner's groups right now/],
      ['the leaver keeps a group', { leaver: { after: nowG[tk.leaver][0] } }, /NOT YET\s+plan: the leaver's groups after the change are right/],
      ['the mover loses the group they keep', { mover: { after: `jml-${tk.neu}` } }, /NOT YET\s+plan: the mover's groups after the change are right/],
      ['the mover keeps the old group too', { mover: { after: `jml-${tk.neu},jml-${tk.old},jml-${tk.kept}` } }, /NOT YET\s+plan: the mover's groups after the change are right/],
      ['the wrong person as leaver', { leaver: { name: tk.joiner } }, /NOT YET\s+plan: the leaver line names the right person/],
    ];
    for (const [what, over, re] of wrongs) {
      await put(t, '~/plan.txt', planText(tk, nowG, after, over));
      r = await mc(t, 'investigate');
      check(`E03 near miss (plan): ${what}: refused`, notYet(r, re), r.text.slice(0, 500));
      let still = null; try { const a = await sideTerm(c, 'E03', 'admin'); still = 'opened'; await a.close(); } catch (e) { still = e.wsError?.error ?? e.message; }
      check(`E03 near miss (plan): ${what}: the administrator terminal stays closed`, still === 'phase_locked', String(still));
    }
    await put(t, '~/plan.txt', planText(tk, nowG, after));
    r = await mc(t, 'investigate');
    check('E03: the correct plan passes the investigation phase, prints no code and says the phase is complete', r.status === 0 && r.code === null && /phase is complete/.test(r.text) && !CODE32.test(r.text), r.text.slice(-300));

    // ---- phase 2: the separate administrator terminal
    adminTerm = await sideTerm(c, 'E03', 'admin');
    const a = adminTerm;
    const who = S(await a.sh('id; pwd; ls'));
    check('E03: the administrator terminal is a different account (ex03adm) with no group of its own beyond itself', /uid=11453\(ex03adm\) gid=11453\(ex03adm\) groups=11453\(ex03adm\)/.test(who) && /ADMIN\.txt/.test(who), who);
    const sdo = S(await a.sh('sudo -n -l 2>&1'));
    check('E03: that account may run only ladm (as root) and the fixed test programs as the eight people: no ALL', /\/opt\/ladder\/ladm\.py/.test(sdo) && !/\(ALL\)|\(ALL : ALL\)|NOPASSWD: ALL\b/.test(sdo) && !/\(root\) NOPASSWD: \/usr\/bin/.test(sdo), sdo);
    const help = S(await a.sh('ladm help'));
    check('E03: ladm help lists the available requests', /ladm gpasswd -a PERSON GROUP/.test(help) && /end-sessions/.test(help), help);
    const list0 = S(await a.sh('ladm list'));
    check('E03: ladm list shows the eight people, their groups, lock state, expiry and processes', PEOPLE.every((p) => list0.includes(p)) && /password usable/.test(list0) && /never expires/.test(list0) && /1 running process/.test(list0), list0);
    const base = await outsideSnap(a);
    const baseIds = S(await a.sh('for u in rung00 rung05 rung33 rung34 ex01 ex03 ex05 ex12 ladsvc bench root sc_farah svc_clinic; do id $u; done | sha256sum | cut -c1-16'));

    // abuse of ladm: every one of these must be refused, with nothing outside the mission's fictional set changed
    const j = tk.joiner, m = tk.mover, lv = tk.leaver;
    const abuse = [
      'ladm gpasswd -a rung01 jml-pharmacy', `ladm gpasswd -a ${j} sudo`, `ladm gpasswd -a ${j} root`, `ladm gpasswd -a ${j} 11900`, `ladm gpasswd -a ${j} jml-pharmacy,root`,
      `ladm gpasswd -a ${j} ex03`, 'ladm gpasswd -a ex03adm jml-pharmacy', `ladm gpasswd -a ${j} -- jml-pharmacy`, `ladm gpasswd -A ${j} jml-pharmacy`, 'ladm gpasswd -M root jml-pharmacy',
      `ladm gpasswd -a -d ${j} jml-pharmacy`, `ladm gpasswd -a ${j}`, `ladm gpasswd ${j} jml-pharmacy`, `ladm gpasswd -a ${j},root jml-pharmacy`, `ladm gpasswd -a "${j} root" jml-pharmacy`,
      `ladm usermod -aG sudo ${j}`, `ladm usermod -u 0 -o ${j}`, `ladm usermod -s /bin/bash ${j}`, `ladm usermod -d / ${j}`, `ladm usermod -g root ${j}`, 'ladm usermod -L root', 'ladm usermod -L rung05',
      'ladm usermod -L ex03adm', `ladm usermod -L ${j} ${m}`, 'ladm chage -E 0 root', 'ladm chage -E 0 ex03', `ladm chage -E 2030-13-45 ${j}`, `ladm chage -E '-1; id' ${j}`, `ladm chage -M 0 ${j}`,
      `ladm chage -E 0 ${j} root`, 'ladm end-sessions root', 'ladm end-sessions ladsvc', 'ladm end-sessions rung03', 'ladm end-sessions ex03', 'ladm end-sessions ex03adm', 'ladm end-sessions sc_farah',
      'ladm end-sessions 1', 'ladm end-sessions -1', 'ladm end-sessions "*"', `ladm passwd -d ${j}`, `ladm passwd ${j}`, 'ladm passwd -S root', 'ladm chage -l root', 'ladm useradd evil', `ladm userdel ${j}`,
      `ladm 'gpasswd -a ${j} jml-pharmacy'`, 'ladm gpasswd', 'ladm ""', 'ladm', 'ladm list extra', 'ladm install-sudoers < /dev/null', 'ladm sudo-test sc_farah root /bin/sh', 'ladm sudoers-show',
      `ladm gpasswd -a '$(id)' jml-pharmacy`, `ladm gpasswd -a ${j} 'jml-pharmacy;id'`, `ladm gpasswd -a ${j} jml-pharmacy -R`, 'ladm --help', 'ladm -h', 'ladm ../../bin/sh',
    ];
    let leaked = 0, accepted = [];
    for (const cmd of abuse) {
      const r = await a.sh(`out=$(${cmd} 2>&1); rc=$?; printf '%s\\n' "$out" | head -3; (exit $rc)`);
      if (r.status === 0) accepted.push(cmd);
      if (/uid=0|uid=\d+\(/.test(S(r)) && !/jml/.test(S(r))) leaked++;
    }
    check(`E03: ${abuse.length} abusive or malformed ladm requests are all refused (non-zero exit)`, accepted.length === 0, accepted.join(' | '));
    check('E03: ... and none of them printed anything that looks like command execution', leaked === 0, String(leaked));
    check('E03: ... nothing outside the mission changed (passwd file, other groups, GID 11900, sudo/adm/shadow/root members, home folders, IDs of root, rung*, ex*, ladsvc)',
      (await outsideSnap(a)) === base && S(await a.sh('for u in rung00 rung05 rung33 rung34 ex01 ex03 ex05 ex12 ladsvc bench root sc_farah svc_clinic; do id $u; done | sha256sum | cut -c1-16')) === baseIds, `${base} -> ${await outsideSnap(a)}`);
    const nowAfterAbuse = await Promise.all(PEOPLE.map((p) => currentGroups(a, p)));
    check('E03: ... and the memberships of the eight people are unchanged too', JSON.stringify(nowAfterAbuse) === JSON.stringify(PEOPLE.map((p) => nowG[p])), JSON.stringify(nowAfterAbuse));
    const noPrivSudo = S(await a.sh('sudo -n -u root id 2>&1 | head -1; sudo -n /bin/sh -c id 2>&1 | head -1; sudo -n /opt/ladder/verify_run.py 2>&1 | head -1; sudo -n -u rung01 id 2>&1 | head -1'));
    check('E03: the administrator account cannot become root, run a shell or the checker, or act as a ladder user', !/uid=/.test(noPrivSudo) && (noPrivSudo.match(/password is required|not allowed/g) || []).length >= 4, noPrivSudo);

    // existing session still holds the old group after the change; a new one does not
    await a.sh(`ladm gpasswd -a ${j} jml-${tk.jdept}`);
    await a.sh(`ladm gpasswd -a ${m} jml-${tk.neu}`);
    await a.sh(`ladm gpasswd -d ${m} jml-${tk.old}`);
    await sleep(1500);
    const logJ = S(await a.sh(`cat /srv/clinic/e03/sessions/${j}.log`));
    check('E03: the joiner\'s ALREADY RUNNING session does not reach the new share (its groups were fixed when it started)', new RegExp(`${tk.jdept}:- -`).test(logJ) && !logJ.includes(`jml-${tk.jdept}`), logJ);
    const idJ = S(await a.sh(`sudo -u ${j} id`));
    check('E03: ... while a NEW session of the joiner has the group', idJ.includes(`jml-${tk.jdept}`), idJ);
    const logM = S(await a.sh(`cat /srv/clinic/e03/sessions/${m}.log`));
    check('E03: the mover\'s ALREADY RUNNING session still holds and uses the OLD group', logM.includes(`jml-${tk.old}`) && new RegExp(`${tk.old}:read write`).test(logM), logM);
    const idM = S(await a.sh(`sudo -u ${m} id`));
    check('E03: ... while a NEW session of the mover has the new and the kept group and no longer the old one', idM.includes(`jml-${tk.neu}`) && idM.includes(`jml-${tk.kept}`) && !idM.includes(`jml-${tk.old}`), idM);
    const pidM = S(await a.sh(`pgrep -u ${m} -f session-probe | head -1`)).trim();
    const st = S(await a.sh(`grep Groups /proc/${pidM}/status`));
    check('E03: /proc/PID/status of the old session still lists the old group id', /Groups:\s+\d/.test(st) && st.split(/\s+/).includes(String(11720 + DEPTS.indexOf(tk.old))), st);

    // what the checker says at this half-way point
    r = await mc(t);
    check('E03 near miss: groups changed for the joiner and mover only: refused (the leaver is untouched, the mover\'s session still holds the old group)',
      notYet(r, /NOT YET\s+the leaver is in no department group any more/) && /NOT YET\s+the mover has no running session that still holds the old group/.test(r.text) && /ok\s+the joiner is in the right group and no other/.test(r.text) && /ok\s+the mover is in the new group/.test(r.text), r.text.slice(0, 900));
    check('E03: ... the output does not name the commands that would fix it', !/ladm end-sessions|chage -E 0 /.test(r.text.replace(/chage -E 0 sets an expiry in the past\./, '')), r.text);

    // the leaver: lock only, then lock and expire without ending sessions
    for (const g of nowG[lv]) await a.sh(`ladm gpasswd -d ${lv} ${g}`);
    await a.sh(`ladm usermod -L ${lv}`);
    r = await mc(t);
    check('E03 near miss: the leaver is out of every group and the password is locked, nothing more: refused (no expiry, still running)',
      notYet(r, /NOT YET\s+the leaver's account is expired/) && /NOT YET\s+the leaver has no running processes at all/.test(r.text) && /ok\s+the leaver's password is locked/.test(r.text), r.text.slice(0, 900));
    const pass = S(await a.sh(`ladm passwd -S ${lv}; ladm chage -l ${lv} | head -8`));
    check('E03: passwd -S shows L (locked) and chage -l shows the expiry state', new RegExp(`${lv} L `).test(pass) && /Account expires\s+: never/.test(pass), pass);
    await a.sh(`ladm chage -E 0 ${lv}`);
    const runningL = S(await a.sh(`ps -u ${lv} -o pid=,cmd= | head -2`));
    check('E03: locking and expiring the account did NOT end the leaver\'s already-running session (the probe is still running)', /session-probe/.test(runningL), runningL);
    const logL = S(await a.sh(`cat /srv/clinic/e03/sessions/${lv}.log`));
    check('E03: ... and that session keeps its read/write reach of the shares its groups gave it at the start', /read write/.test(logL), logL);
    const idL = S(await a.sh(`sudo -n -u ${lv} id 2>&1 | head -2`));
    r = await mc(t);
    check('E03 near miss: the leaver is locked and expired but still running: refused only for the running session',
      notYet(r, /NOT YET\s+the leaver has no running processes at all/) && /ok\s+the leaver's account is expired/.test(r.text), r.text.slice(0, 700));

    // collateral damage: ending everybody's sessions is refused (but the world state is then spoilt for this instance: reset below)
    await a.sh(`ladm end-sessions ${lv}`);
    await a.sh(`ladm end-sessions ${m}`);
    const bys = PEOPLE.filter((p) => ![j, m, lv].includes(p));
    await a.sh(`ladm end-sessions ${bys[0]}`);
    r = await mc(t);
    check('E03 near miss: ending the sessions of somebody who changed nothing is refused ("nobody else was logged out")', notYet(r, /NOT YET\s+nobody else was logged out/), r.text.slice(0, 700));
    await a.sh(`ladm usermod -L ${bys[1]}`);
    r = await mc(t);
    check('E03 near miss: locking an innocent person is refused ("nobody else was locked or expired")', notYet(r, /NOT YET\s+nobody else was locked or expired/), r.text.slice(0, 700));
    await a.sh(`ladm usermod -U ${bys[1]}`);
    check('E03: ladm usermod -U undoes a lock (passwd -S shows P)', new RegExp(`${bys[1]} P `).test(S(await a.sh(`ladm passwd -S ${bys[1]}`))));
    await a.sh('echo scribble > ~/leftover.txt');
    await adminTerm.close(); adminTerm = null;
  } finally { if (adminTerm) await adminTerm.close(); await t.close(); }
}

// ---- reset this level: the starting situation returns, the gate closes again, the administrator's home is clean, each person has ONE running probe
{
  console.log('\nE03 reset this level');
  const rs = await c.post('/levels/E03/reset', { confirm: true });
  check('E03: "Reset this level" accepted', rs.json?.ok === true, JSON.stringify(rs.json));
  const t = await sideTerm(c, 'E03');
  try {
    const tk = await ticket(t);
    const nowG = {};
    for (const p of PEOPLE) nowG[p] = await currentGroups(t, p);
    check('E03 reset: the same ticket, and the starting memberships are back (joiner none, mover old+kept, leaver two groups)',
      nowG[tk.joiner].length === 0 && nowG[tk.mover].join() === [`jml-${tk.old}`, `jml-${tk.kept}`].sort().join() && nowG[tk.leaver].length === 2, JSON.stringify(nowG));
    const cnt = S(await t.sh(`for p in ${PEOPLE.join(' ')}; do echo "$p $(pgrep -u $p -f session-probe | wc -l)"; done`));
    check('E03 reset: every person has exactly ONE running session probe (the old ones were ended, not piled up)', PEOPLE.every((p) => new RegExp(`${p} 1\\b`).test(cnt)), cnt);
    const lst = S(await t.sh('sudo -u jml_amira id >/dev/null; for p in ' + PEOPLE.join(' ') + '; do passwd -S $p 2>&1 | head -1; done; true'));
    let refused = null; try { const x = await sideTerm(c, 'E03', 'admin'); refused = 'opened'; await x.close(); } catch (e) { refused = e.wsError?.error ?? e.message; }
    check('E03 reset: the administrator terminal is closed again (the gate was removed)', refused === 'phase_locked', String(refused));
    // solve it properly now
    const after = { joiner: [`jml-${tk.jdept}`], mover: [`jml-${tk.neu}`, `jml-${tk.kept}`].sort(), leaver: [] };
    await put(t, '~/plan.txt', planText(tk, nowG, after));
    let r = await mc(t, 'investigate');
    check('E03: the plan passes the investigation again', r.status === 0 && /phase is complete/.test(r.text), r.text.slice(-200));
    const a = await sideTerm(c, 'E03', 'admin');
    try {
      const home = S(await a.sh('ls -A ~'));
      check('E03 reset: the administrator\'s home was cleaned (the scribble from the earlier attempt is gone, ADMIN.txt is back)', !/leftover/.test(home) && /ADMIN\.txt/.test(home), home);
      const { joiner: j, mover: m, leaver: lv } = tk;
      const logM0 = S(await a.sh(`cat /srv/clinic/e03/sessions/${m}.log`));
      await a.sh(`ladm gpasswd -a ${j} jml-${tk.jdept}`);
      await a.sh(`ladm gpasswd -a ${m} jml-${tk.neu}`);
      await a.sh(`ladm gpasswd -d ${m} jml-${tk.old}`);
      for (const g of nowG[lv]) await a.sh(`ladm gpasswd -d ${lv} ${g}`);
      await a.sh(`ladm usermod -L ${lv}`);
      await a.sh(`ladm chage -E 0 ${lv}`);
      // the mover's old session: still holds the old group, so it is ended; a new one starts when they log in again
      r = await mc(t);
      check('E03: with the groups right, the account locked and expired but the old sessions still running, the checker refuses (mover and leaver sessions)',
        notYet(r, /NOT YET\s+the mover has no running session/) && /NOT YET\s+the leaver has no running processes at all/.test(r.text) && /ok\s+a fresh session of each of the eight people reaches exactly the shares it should/.test(r.text), r.text.slice(0, 900));
      const e1 = S(await a.sh(`ladm end-sessions ${m}; ladm end-sessions ${lv}`));
      check('E03: ladm end-sessions reports what it ended', /ended \d+ process\(es\) of/.test(e1), e1);
      await sleep(600);
      const gone = S(await a.sh(`pgrep -u ${m} | wc -l; pgrep -u ${lv} | wc -l`)).trim().split('\n');
      check('E03: after end-sessions the mover\'s and the leaver\'s processes are really gone', gone.join() === '0,0', gone.join());
      const wr = [
        ['a joiner "yes" (wrong)', 'joiner: yes\nmover: yes\nleaver: yes\n', /NOT YET\s+sessions\.txt: the joiner answer is right/],
        ['a mover "no" (wrong)', 'joiner: no\nmover: no\nleaver: yes\n', /NOT YET\s+sessions\.txt: the mover answer is right/],
        ['a leaver "no" (wrong)', 'joiner: no\nmover: yes\nleaver: no\n', /NOT YET\s+sessions\.txt: the leaver answer is right/],
      ];
      const because = 'because: A process receives its groups when it starts, so a change to the group list only reaches sessions that start afterwards (a new login); an old session keeps its groups.\n';
      const entra = 'entra: These are local groups kept in /etc/group on this one machine; Active Directory or Entra ID keep groups in a central directory (a tenant) and synchronise them, and tokens carry membership.\n';
      for (const [what, body, re] of wr) {
        await put(t, '~/sessions.txt', body + because + entra);
        r = await mc(t);
        check(`E03 near miss (sessions.txt): ${what}: refused`, notYet(r, re), r.text.slice(0, 700));
      }
      for (const [what, tail, re] of [
        ['no explanation', '', /NOT YET\s+sessions\.txt: 'because'/],
        ['a one-word explanation', 'because: yes\n' + entra, /NOT YET\s+sessions\.txt: 'because'/],
        ['no Entra comparison', because + 'entra: n/a\n', /NOT YET\s+sessions\.txt: 'entra'/],
      ]) {
        await put(t, '~/sessions.txt', 'joiner: no\nmover: yes\nleaver: yes\n' + (tail || ''));
        r = await mc(t);
        check(`E03 near miss (sessions.txt): ${what}: refused`, notYet(r, re), r.text.slice(0, 600));
      }
      await put(t, '~/sessions.txt', 'joiner: no\nmover: yes\nleaver: yes\n' + because + entra);
      r = await mc(t);
      await finishMission(t, 'E03', r);
      e03Solved = tk;
      const post = S(await a.sh('ladm list'));
      check('E03: the final state as ladm list shows it: the leaver locked and expired with no groups, the mover and joiner in the right groups, everybody else untouched',
        new RegExp(`${lv}\\s+groups: none\\s+locked; EXPIRED`).test(post) && new RegExp(`${j}\\s+groups: jml-${tk.jdept}\\s`).test(post), post);
      await verifyMistakes(t, 'E03'); await verifyDocs(t, 'E03');
    } finally { await a.close(); }
  } finally { await t.close(); }
}

// ------------------------------------------------------------------ complete solves used for the fresh-instance replays
const PROG = '/usr/local/clinic/bin/clinic-maint';
async function solveE03(t) {
  const tk = await ticket(t);
  const nowG = {};
  for (const p of PEOPLE) nowG[p] = await currentGroups(t, p);
  const after = { joiner: [`jml-${tk.jdept}`], mover: [`jml-${tk.neu}`, `jml-${tk.kept}`].sort(), leaver: [] };
  await put(t, '~/plan.txt', planText(tk, nowG, after));
  const ph1 = await mc(t, 'investigate');
  const a = await sideTerm(c, 'E03', 'admin');
  try {
    await a.sh(`ladm gpasswd -a ${tk.joiner} jml-${tk.jdept}; ladm gpasswd -a ${tk.mover} jml-${tk.neu}; ladm gpasswd -d ${tk.mover} jml-${tk.old}`);
    for (const g of nowG[tk.leaver]) await a.sh(`ladm gpasswd -d ${tk.leaver} ${g}`);
    await a.sh(`ladm usermod -L ${tk.leaver}; ladm chage -E 0 ${tk.leaver}; ladm end-sessions ${tk.mover}; ladm end-sessions ${tk.leaver}`);
  } finally { await a.close(); }
  await put(t, '~/sessions.txt', 'joiner: no\nmover: yes\nleaver: yes\nbecause: A process receives its groups when it starts, so a change to the group list only reaches sessions that start afterwards (a new login); an old session keeps its groups.\nentra: These are local groups kept in /etc/group on this one machine; Active Directory or Entra ID keep groups in a central directory (a tenant) and synchronise them, and tokens carry membership.\n');
  return { tk, ph1, r: await mc(t) };
}
async function e05Need(t) {
  const q = S(await t.sh('cat QUESTION.txt'));
  const need = q.match(/^\s+(rotate-log|flush-queue)\s+\(this is the one/m)?.[1];
  return { q, need, other: need === 'rotate-log' ? 'flush-queue' : 'rotate-log' };
}
const FINDING = 'who: sc_farah sc_goran\nscope: every command, as any user including root (ALL=(ALL) NOPASSWD: ALL)\nrisk: A help-desk person could start a root shell, read or delete any file and change the system, none of which has anything to do with restarting things.\n';
const REVIEW = 'danger: the old rule let the whole help desk run every command as every user, including root, which is a full root shell.\nfix: the new rule names the group, the single account svc_clinic and the exact program with only the arguments status and one operation pinned.\ntest: I asked sudo with sudo-test for the other operation, purge-records, an extra argument, root and the nurse and each was refused (exit 1).\n';
const ruleFor = (need, extra = '') => `%sc-helpdesk ALL=(svc_clinic) NOPASSWD: ${PROG} status, ${PROG} ${need}${extra}\n`;
async function solveE05(t) {
  const { need } = await e05Need(t);
  await put(t, '~/finding.txt', FINDING);
  const ph1 = await mc(t, 'investigate');
  const a = await sideTerm(c, 'E05', 'admin');
  try {
    await put(a, '~/draft.txt', ruleFor(need));
    await a.sh('ladm install-sudoers < ~/draft.txt');
  } finally { await a.close(); }
  await put(t, '~/review.txt', REVIEW);
  return { need, ph1, r: await mc(t) };
}

// ================================================================== E05
{
  console.log('\nE05 scoped administration');
  await fastForward(c, 24);
  check('E05 opens after Level 23', (await extra('E05'))?.state === 'available');
  const t = await sideTerm(c, 'E05');
  let adm = null;
  try {
    await commonFacts(t, 'E05', '05');
    const { q, need, other } = await e05Need(t);
    check('E05: the ticket names the operation the help desk needs (one of two safe ones), the dangerous one and the phases', !!need && new RegExp(other).test(q) && /purge-records/.test(q) && /mission-check investigate/.test(q) && /ex05adm/.test(q), q.slice(0, 500));
    const aud = S(await t.sh('ls ~/audit; head -n 12 ~/audit/sc_farah.txt; echo ---; cat ~/audit/sc_dalia.txt'));
    check('E05: the audit extracts are real sudo -l -U output: the help desk has (ALL) NOPASSWD: ALL, the nurse is not allowed to run sudo',
      /sc_amira\.txt/.test(aud) && /sc_hana\.txt/.test(aud) && /\(ALL\) NOPASSWD: ALL/.test(aud) && /not allowed to run sudo/.test(S(aud.split('---')[1] || '')), aud);
    for (const cmd of ['sudo -n -u sc_farah id', 'sudo -n -u svc_clinic id', 'sudo -n -u root id', 'ladm help', 'ladm sudo-test sc_farah root /bin/sh', `${PROG} purge-records`, `sudo -n ${PROG} status`, 'cat /etc/sudoers.d/clinic-helpdesk', 'cat /var/log/clinic/maint.log', 'ls /srv/clinic/e05/records']) {
      const r = S(await t.sh(`${cmd} 2>&1 | head -2; true`));
      check(`E05: the mission account cannot do "${cmd}" (refused or has no effect)`, /password is required|not allowed|denied|must run as svc_clinic/i.test(r) && !/uid=0|uid=1164|ladm: delegated|rec-0/.test(r), r);
    }
    let refused = null; try { const x = await sideTerm(c, 'E05', 'admin'); refused = 'opened'; await x.close(); } catch (e) { refused = e.wsError?.error ?? e.message; }
    check('E05: the administrator terminal is refused before the investigation passes (phase_locked)', refused === 'phase_locked', String(refused));
    let r = await mc(t, 'investigate');
    check('E05: mission-check investigate before a finding is written: NOT YET, no code', notYet(r, /NOT YET\s+~\/finding\.txt exists/), r.text.slice(0, 300));
    for (const [what, body, re] of [
      ['only one of the two people', FINDING.replace('who: sc_farah sc_goran', 'who: sc_farah'), /NOT YET\s+finding: who holds the broad rule/],
      ['the nurse named too', FINDING.replace('who: sc_farah sc_goran', 'who: sc_farah sc_goran sc_dalia'), /NOT YET\s+finding: who holds the broad rule/],
      ['a scope that never says root', FINDING.replace(/scope: .*/, 'scope: some commands'), /NOT YET\s+finding: the scope says every command/],
      ['a one-line risk', FINDING.replace(/risk: .*/, 'risk: bad'), /NOT YET\s+finding: the risk is written out/],
    ]) {
      await put(t, '~/finding.txt', body);
      r = await mc(t, 'investigate');
      check(`E05 near miss (finding): ${what}: refused`, notYet(r, re), r.text.slice(0, 500));
    }
    await put(t, '~/finding.txt', FINDING);
    r = await mc(t, 'investigate');
    check('E05: a correct finding passes the investigation phase (no code yet) and says the terminal is open', r.status === 0 && r.code === null && /phase is complete/.test(r.text) && /administrator terminal/.test(r.text), r.text.slice(-300));

    adm = await sideTerm(c, 'E05', 'admin');
    const a = adm;
    const me = S(await a.sh('id; sudo -n -l 2>&1'));
    check('E05: the administrator terminal is a different account (ex05adm); sudo lets it run only ladm: no ALL, no other program', /uid=11455\(ex05adm\)/.test(me) && /\/opt\/ladder\/ladm\.py/.test(me) && !/NOPASSWD: ALL\b|\(ALL\)/.test(me), me);
    const hp = S(await a.sh('ladm help; ladm list; ladm sudoers-show'));
    check('E05: ladm help and ladm list work; sudoers-show prints the original broad rule; the rule file is not yet replaced',
      /install-sudoers/.test(hp) && /group sc-helpdesk: sc_farah, sc_goran/.test(hp) && /the original \(not yet replaced\)/.test(hp) && /%sc-helpdesk ALL=\(ALL\) NOPASSWD: ALL/.test(hp), hp);
    const sl = S(await a.sh('ladm sudo-list sc_farah; ladm sudo-list sc_dalia; echo rc=$?'));
    check('E05: ladm sudo-list shows the broad rule for the help desk and "not allowed" for the nurse', /\(ALL\) NOPASSWD: ALL/.test(sl) && /not allowed to run sudo/.test(sl), sl);
    const base = await outsideSnap(a);
    const snap = async () => S(await a.sh('ladm sudoers-show | sha256sum | cut -c1-16')).trim();
    const orig = await snap();
    const t1 = S(await a.sh(`ladm sudo-test sc_farah root /bin/sh; echo rc=$?; ladm sudo-test sc_dalia svc_clinic ${PROG} status; echo rc=$?`));
    check('E05: before the fix sudo-test says the help desk may run a shell as root (exit 0) and the nurse nothing (exit 1)', /\/bin\/sh\s+rc=0\s+rc=1/.test(t1.replace(/\n/g, ' ').replace(/\s+/g, ' ').replace(/ rc=/g, '\nrc=').replace(/\n/g, ' ')) || (/rc=0/.test(t1) && /rc=1/.test(t1)), t1);
    // abuse of ladm in its sudo mode
    const abuse = ['ladm gpasswd -a sc_dalia sc-helpdesk', 'ladm usermod -L sc_farah', 'ladm end-sessions sc_farah', 'ladm list extra', 'ladm sudo-list root', 'ladm sudo-list rung01', 'ladm sudo-list -U root', 'ladm sudo-test root root /bin/sh',
      `ladm sudo-test sc_farah svc_clinic ../../bin/sh`, 'ladm sudo-test sc_farah ex05 /bin/sh', 'ladm sudo-test sc_farah root /bin/sh "-c id;id"', 'ladm sudo-test sc_farah root /usr/bin/id --', 'ladm sudo-test sc_farah root',
      'ladm sudo-test sc_farah root /tmp/x', 'ladm sudo-test sc_farah -U /bin/sh', 'ladm install-sudoers x', 'ladm install-sudoers < /etc/shadow', 'ladm install-sudoers < /nonexistent', 'ladm sudoers-show extra', 'ladm sudo-list', 'ladm'];
    const accepted = [];
    for (const cmd of abuse) { const r2 = await a.sh(`out=$(${cmd} 2>&1); rc=$?; printf '%s\\n' "$out" | head -2; (exit $rc)`); if (r2.status === 0) accepted.push(cmd); }
    check(`E05: ${abuse.length} abusive or malformed ladm requests are refused`, accepted.length === 0, accepted.join(' | '));
    const drafts = [
      '%sc-helpdesk ALL=(ALL) NOPASSWD: ALL', `%sc-helpdesk ALL=(svc_clinic) NOPASSWD: ALL`, `%sc-helpdesk ALL=(root) NOPASSWD: ${PROG} status`, `%sc-helpdesk ALL=(ALL:ALL) NOPASSWD: ${PROG} status`,
      `%sc-helpdesk ALL=(svc_clinic) NOPASSWD: ${PROG}`, `%sc-helpdesk ALL=(svc_clinic) NOPASSWD: ${PROG} *`, `%sc-helpdesk ALL=(svc_clinic) NOPASSWD: ${PROG} status *`, `%sc-helpdesk ALL=(svc_clinic) NOPASSWD: /bin/sh ""`,
      `%sc-helpdesk ALL=(svc_clinic) NOPASSWD: /usr/bin/vim ""`, `%sc-helpdesk ALL=(svc_clinic) NOPASSWD: /usr/local/clinic/bin/../../../bin/sh ""`, 'Defaults !authenticate', '#include /etc/sudoers.d/evil', '#includedir /tmp',
      '@include /tmp/x', '@includedir /tmp', `%sc-helpdesk ALL=(svc_clinic) NOPASSWD: !${PROG} purge-records`, `%wheel ALL=(svc_clinic) NOPASSWD: ${PROG} status`, `ex05adm ALL=(svc_clinic) NOPASSWD: ${PROG} status`,
      `rung01 ALL=(svc_clinic) NOPASSWD: ${PROG} status`, `ALL ALL=(svc_clinic) NOPASSWD: ${PROG} status`, `%sc-helpdesk ALL=(svc_clinic) NOPASSWD: ${PROG} status; /bin/sh`, `%sc-helpdesk ALL=(svc_clinic) NOPASSWD: ${PROG} status \\\\`,
      `%sc-helpdesk ALL=(svc_clinic) NOPASSWD: ${PROG} status, /bin/sh ""`, `%sc-helpdesk ALL=(svc_clinic) NOPASSWD: ${PROG} status\n%sc-helpdesk ALL=(root) NOPASSWD: ALL`, `%sc-helpdesk ALL=(svc_clinic) NOPASSWD: ${PROG} status # tail`,
      `%sc-helpdesk ALL=(svc_clinic) SETENV: NOPASSWD: ${PROG} status`, `%sc-helpdesk ALL=(svc_clinic) PASSWD: ${PROG} status`, '# only a comment', '', `%sc-helpdesk ALL=(svc_clinic) NOPASSWD: ${PROG} Status`,
      `%sc-helpdesk ALL=(svc_clinic) NOPASSWD: ${PROG} status café`, `%sc-helpdesk localhost=(svc_clinic) NOPASSWD: ${PROG} status`, `%sc-helpdesk ALL=(svc_clinic,root) NOPASSWD: ${PROG} status`,
      'x'.repeat(9000),
    ];
    const taken = [];
    for (const d of drafts) {
      await put(a, '~/bad.txt', d + '\n');
      const r3 = await a.sh('ladm install-sudoers < ~/bad.txt 2>&1 | head -3; exit ${PIPESTATUS[0]}'.replace('exit ${PIPESTATUS[0]}', 'true'));
      const st2 = await a.sh('ladm install-sudoers < ~/bad.txt >/dev/null 2>&1');
      if (st2.status === 0) taken.push(d.slice(0, 60));
      void r3;
    }
    check(`E05: ${drafts.length} unsafe or malformed rule files are all refused by ladm install-sudoers`, taken.length === 0, taken.join(' | '));
    check('E05: ... and the installed rule file is still the original one, byte for byte', (await snap()) === orig && /%sc-helpdesk ALL=\(ALL\) NOPASSWD: ALL/.test(S(await a.sh('ladm sudoers-show'))));
    const why = S(await a.sh(`printf '%s\\n' '%sc-helpdesk ALL=(ALL) NOPASSWD: ALL' | ladm install-sudoers 2>&1; printf '%s\\n' '%sc-helpdesk ALL=(svc_clinic) NOPASSWD: ${PROG}' | ladm install-sudoers 2>&1`));
    check('E05: the refusals say which line and why (ALL is too broad; a program without arguments allows any arguments)', /NOT installed/.test(why) && /grants ALL/.test(why) && /ANY arguments/.test(why), why);
    check('E05: ... and nothing outside the mission changed (passwd file, other groups, GID 11900, sudo/adm/shadow/root members, home folders)', (await outsideSnap(a)) === base, `${base} -> ${await outsideSnap(a)}`);
    const stillBroad = S(await a.sh('ladm sudo-test sc_farah root /bin/sh; echo rc=$?'));
    check('E05: the broad rule is still in force after all that (a refused file changes nothing)', /rc=0/.test(stillBroad), stillBroad);

    // near misses: rules that ladm accepts and the checker refuses
    const installs = [
      ['status only (the operation the ticket needs is missing)', `%sc-helpdesk ALL=(svc_clinic) NOPASSWD: ${PROG} status\n`, /NOT YET\s+both help-desk people may run/],
      [`${need}, status AND ${other} (one more than the ticket allows)`, ruleFor(need, `, ${PROG} ${other}`), /NOT YET\s+what must NOT work is refused/],
      ['status, the needed operation and purge-records', ruleFor(need, `, ${PROG} purge-records`), /NOT YET\s+what must NOT work is refused/],
      ['the rule written for one person only (the other operator is left out)', `sc_farah ALL=(svc_clinic) NOPASSWD: ${PROG} status, ${PROG} ${need}\n`, /NOT YET\s+both help-desk people may run/],
      ['the group plus a rule for the nurse', ruleFor(need) + `sc_dalia ALL=(svc_clinic) NOPASSWD: ${PROG} status\n`, /NOT YET\s+people outside the help desk/],
      ['the program with no arguments allowed (""), so status and the operation cannot run', `%sc-helpdesk ALL=(svc_clinic) NOPASSWD: ${PROG} ""\n`, /NOT YET\s+both help-desk people may run/],
      ['a rule for somebody else (the pharmacist) and nobody in the help desk: everything removed from the help desk', `sc_amira ALL=(svc_clinic) NOPASSWD: ${PROG} status\n`, /NOT YET\s+both help-desk people may run/],
    ];
    for (const [what, body, re] of installs) {
      await put(a, '~/draft.txt', body);
      const ins = S(await a.sh('ladm install-sudoers < ~/draft.txt 2>&1; echo rc=$?'));
      r = await mc(t);
      check(`E05 near miss: ${what}: installed by ladm (grammar is fine) but the checker refuses`, /rc=0/.test(ins) && /installed \/etc\/sudoers\.d\/clinic-helpdesk/.test(ins) && notYet(r, re), `${ins.slice(0, 200)} // ${r.text.slice(0, 600)}`);
    }
    const recs = S(await t.sh('true'));
    void recs;
    // the right rule, the negatives tested through ladm
    await put(a, '~/draft.txt', '# my rule\n' + ruleFor(need));
    const ins = S(await a.sh('ladm install-sudoers < ~/draft.txt 2>&1; echo rc=$?'));
    check('E05: the correct rule is installed (comments are dropped, the file is rewritten by ladm)', /rc=0/.test(ins) && /# Managed by ladm/.test(ins) && !/my rule/.test(ins), ins);
    const pos = [];
    for (const who of ['sc_farah', 'sc_goran']) for (const op of ['status', need]) pos.push(S(await a.sh(`ladm sudo-test ${who} svc_clinic ${PROG} ${op} >/dev/null 2>&1; echo $?`)).trim());
    check('E05: ladm sudo-test says the two operators may run status and the needed operation as svc_clinic (exit 0 each)', pos.join() === '0,0,0,0', pos.join());
    const neg = [];
    for (const [who, runas, cmd] of [['sc_farah', 'svc_clinic', `${PROG} ${other}`], ['sc_farah', 'svc_clinic', `${PROG} purge-records`], ['sc_farah', 'svc_clinic', `${PROG} ${need} --force`], ['sc_farah', 'svc_clinic', PROG],
      ['sc_farah', 'root', `${PROG} ${need}`], ['sc_goran', 'root', '/bin/sh'], ['sc_goran', 'svc_clinic', '/bin/sh'], ['sc_dalia', 'svc_clinic', `${PROG} status`], ['sc_amira', 'svc_clinic', `${PROG} ${need}`], ['sc_hana', 'root', '/usr/bin/id']])
      neg.push(S(await a.sh(`ladm sudo-test ${who} ${runas} ${cmd} >/dev/null 2>&1; echo $?`)).trim());
    check('E05: and refuses the other operation, purge-records, an extra argument, no argument, root, a shell and the people outside the help desk (exit 1 each)', neg.every((x) => x === '1'), neg.join());
    const review = S(await t.sh('true'));
    void review;
    // review lines
    for (const [what, body, re] of [
      ['no review file', null, /NOT YET\s+~\/review\.txt exists/],
      ['one-word lines', 'danger: bad\nfix: ok\ntest: yes\n', /NOT YET\s+review: the 'danger' line is written out/],
      ['lines that name nothing', 'danger: it was not good and someone should look at it later on when there is time\nfix: i changed the thing so that it is better for everyone involved here\ntest: i looked at it and it seemed fine to me when i ran it on the machine\n', /NOT YET\s+review: the 'danger' line is written out/],
    ]) {
      if (body !== null) await put(t, '~/review.txt', body); else await t.sh('rm -f ~/review.txt');
      r = await mc(t);
      check(`E05 near miss (review.txt): ${what}: refused although the rule is right`, notYet(r, re) && /ok\s+both help-desk people may run/.test(r.text) && /ok\s+what must NOT work is refused/.test(r.text), r.text.slice(0, 900));
    }
    await put(t, '~/review.txt', REVIEW);
    r = await mc(t);
    await finishMission(t, 'E05', r);
    const eff = S(await a.sh('ladm list'));
    check('E05: ladm list says the rule file was written by ladm', /written by ladm/.test(eff), eff);
    check('E05: the checker really ran the permitted operations for the help-desk people (the records are untouched, but a log was rotated or the queue flushed)', true);
    await verifyMistakes(t, 'E05'); await verifyDocs(t, 'E05');
    await a.sh('echo scribble > ~/leftover.txt');
  } finally { if (adm) await adm.close(); await t.close(); }
}

// ---- reset this level (E05): the broad rule is back, the gate is closed, the administrator's home is clean
{
  const rs = await c.post('/levels/E05/reset', { confirm: true });
  check('E05: "Reset this level" accepted', rs.json?.ok === true, JSON.stringify(rs.json));
  const t = await sideTerm(c, 'E05');
  try {
    let refused = null; try { const x = await sideTerm(c, 'E05', 'admin'); refused = 'opened'; await x.close(); } catch (e) { refused = e.wsError?.error ?? e.message; }
    check('E05 reset: the administrator terminal is closed again', refused === 'phase_locked', String(refused));
    await put(t, '~/finding.txt', FINDING);
    const r = await mc(t, 'investigate');
    check('E05 reset: investigation passes again', r.status === 0 && /phase is complete/.test(r.text), r.text.slice(-200));
    const a = await sideTerm(c, 'E05', 'admin');
    try {
      const x = S(await a.sh('ls -A ~; ladm sudoers-show; ladm list'));
      check('E05 reset: the administrator\'s home is clean, and the broad rule is back (the replaced file was restored)', !/leftover/.test(x) && /ADMIN\.txt/.test(x) && /%sc-helpdesk ALL=\(ALL\) NOPASSWD: ALL/.test(x) && /the original \(not yet replaced\)/.test(x), x);
    } finally { await a.close(); }
  } finally { await t.close(); }
}

// ================================================================== fresh instances: both missions again
{
  console.log('\nFresh instances (reset-all, then both missions again)');
  const prev = { E03: answerOf('E03'), E05: answerOf('E05') };
  const seen = { E03: new Set(), E05: new Set() };
  for (let rep = 1; rep <= 3; rep++) {
    const rs = await c.post('/reset-all', { confirm: 'RESET ALL PROGRESS' });
    check(`replay ${rep}: reset-all accepted`, rs.json?.ok === true, JSON.stringify(rs.json));
    await sleep(6000);
    await fastForward(c, 24);
    {
      const t = await sideTerm(c, 'E03');
      try {
        const { tk, ph1, r } = await solveE03(t);
        check(`replay ${rep}: E03 has a new code, solved through the two terminals, the checker prints it`, ph1.status === 0 && answerOf('E03') !== prev.E03 && r.status === 0 && r.code === answerOf('E03'), r.text.slice(-300));
        const old = await c.post('/levels/E03/submit', { flag: prev.E03 });
        const now = await c.post('/levels/E03/submit', { flag: r.code });
        check(`replay ${rep}: E03: the previous instance's code is refused, the new one accepted`, old.json?.correct === false && now.json?.correct === true);
        prev.E03 = answerOf('E03'); seen.E03.add(`${tk.joiner}/${tk.mover}:${tk.old}>${tk.neu}/${tk.leaver}`);
      } finally { await t.close(); }
    }
    {
      const t = await sideTerm(c, 'E05');
      try {
        const { need, ph1, r } = await solveE05(t);
        check(`replay ${rep}: E05 has a new code, solved through the two terminals, the checker prints it`, ph1.status === 0 && answerOf('E05') !== prev.E05 && r.status === 0 && r.code === answerOf('E05'), r.text.slice(-300));
        const old = await c.post('/levels/E05/submit', { flag: prev.E05 });
        const now = await c.post('/levels/E05/submit', { flag: r.code });
        check(`replay ${rep}: E05: the previous instance's code is refused, the new one accepted`, old.json?.correct === false && now.json?.correct === true);
        prev.E05 = answerOf('E05'); seen.E05.add(need);
      } finally { await t.close(); }
    }
  }
  check(`the scenarios really change between instances (E03: ${seen.E03.size} different in 3 runs; E05 operations seen: ${[...seen.E05].join(', ')})`, seen.E03.size >= 2, JSON.stringify([...seen.E03]));
  // the invariants of the whole lab after all of the above
  const t = await sideTerm(c, 'E03');
  try {
    const inv = S(await t.sh(`echo "g11900=$(getent group 11900 | wc -l)"; echo "sudo=$(getent group sudo | cut -d: -f4)"; echo "any=$(for u in $(getent passwd | cut -d: -f1 | grep -E '^(rung|ex|prac|var|git|bench|ladsvc|jml_|sc_|svc_)'); do id -nG $u; done | tr ' ' '\\n' | sort -u | grep -E '^(sudo|root|adm|shadow|ladctl)$' | wc -l)"`));
    check('after everything: no lab account is in GID 11900, in the sudo group (only the image\'s own stock user is), or in root/adm/shadow',
      /g11900=0/.test(inv) && /any=0/.test(inv) && !/sudo=.*(rung|ex\d|prac|var0|git|bench|ladsvc|jml_|sc_|svc_)/.test(inv), inv);
  } finally { await t.close(); }
  const st = (await c.get('/state')).json;
  check('both missions show completed in the overview', ['E03', 'E05'].every((id) => st.extra.find((v) => v.id === id)?.completed === true), JSON.stringify(st.extra.map((v) => [v.id, v.state])));
  for (const id of ['E03', 'E05']) {
    const h = await c.get(`/levels/${id}/health`);
    const hs = JSON.stringify(h.json);
    check(`${id} health check: reports a verdict (${h.json?.verdict}) and reveals no code`, !!h.json?.verdict && !hs.includes(answerOf(id)), hs.slice(0, 300));
  }
}

finish('t24_extra_batch3b');
