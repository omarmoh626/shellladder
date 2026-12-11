// Milestone D, batch 4: the ORIGINAL capstone C34 (the 34th playable mission; not an official Bandit level).
// Everything is done the way a learner does it: a real terminal for the investigation (account cap34), a SEPARATE administrator terminal
// (cap34adm) that opens only after `mission-check investigate` passes, and the one validated tool `ladm`. The checker's answers are never
// read from its private data: facts come from real commands, outcomes from real requests and real logins. A fresh game is assumed.
import { newClient, check, finish, tryUpgrade, ORIGIN } from './lib.mjs';
import { fastForward } from './levelkit.mjs';
import { sideTerm, answerOf, verifyMistakes, verifyDocs, readableCopies, sleep } from './sidekit.mjs';
import { S, CODE32, put, mc, notYet } from './extrakit.mjs';
import { discover, incidentText, investigate, plan, solve, sh, PEOPLE, FOLDERS, EXPORT_LINE } from './capkit.mjs';

const c = await newClient();
const cap = async () => (await c.get('/state')).json.capstone?.find((v) => v.id === 'C34');
const wsRefused = async (role) => { try { const x = await sideTerm(c, 'C34', role); await x.close(); return 'opened'; } catch (e) { return e.wsError?.error ?? e.message; } };

// ---- the checker's items, by short name, so a test can say exactly which ones must fail
const ITEMS = [
  ['GATE', /investigation phase has passed/], ['SVC', /document service answers/], ['UI', /legitimate credential .* still lists/], ['EXP', /export job's credential still works/],
  ['TST', /exposed test credential is refused/], ['OLD', /already retired earlier stays refused/], ['MATRIX', /every person reaches exactly the folders/],
  ['STALE', /contractor whose contract ended has a locked/], ['OTHERS', /nobody else was locked/], ['NOSYNC', /no scheduled job copies/], ['OUTBOX', /outbox holds no copy/],
  ['COPY', /copy script, run as the contractor/], ['EXPJOB', /exactly one export job is active/], ['EXPRUN', /export job, run exactly as cron would run it/], ['LOGS', /unrelated clean-up job/],
];
const keyOf = (label) => ITEMS.find(([, re]) => re.test(label))?.[0] ?? `?${label}`;
const items = (r) => {
  const out = { ok: [], bad: [] };
  for (const m of r.text.matchAll(/^ {2}(ok {5}|NOT YET) {2}(.*)$/gm)) (m[1].startsWith('ok') ? out.ok : out.bad).push(keyOf(m[2]));
  out.bad.sort(); out.ok.sort();
  return out;
};
const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
const F0 = ['COPY', 'EXPJOB', 'EXPRUN', 'MATRIX', 'NOSYNC', 'OUTBOX', 'STALE', 'TST'];
const noCode = (r) => r.status !== 0 && r.code === null && !CODE32.test(r.text);

// =============================================================================================================== numbering and locks
{
  console.log('\nNumbering and locks');
  let cp = await cap();
  check('the capstone is listed in its own list, locked on a fresh game, saying when it opens', cp?.state === 'locked' && /Opens when you finish Level 33\b/.test(cp?.unlockNote || ''), JSON.stringify(cp));
  const st = (await c.get('/state')).json;
  check('the capstone is not in the extra-missions list, and there is no E13', !(st.extra || []).some((v) => v.id === 'C34' || v.id === 'E13') && (st.extra || []).length === 12, JSON.stringify((st.extra || []).map((v) => v.id)));
  const d = await c.get('/levels/C34');
  check('a locked capstone has no detail page (403)', d.status === 403, `${d.status}`);
  check('a locked capstone has no terminal (403)', (await tryUpgrade({ origin: ORIGIN, cookie: c.cookie, path: '/ws/terminal?level=C34&role=target' })) === 403);
  const e13 = await c.get('/levels/E13');
  check('E13 does not exist (404 unknown_level): the capstone never takes a number from the E series', e13.status === 404 && e13.json?.error === 'unknown_level', `${e13.status} ${JSON.stringify(e13.json)}`);
  const w13 = await tryUpgrade({ origin: ORIGIN, cookie: c.cookie, path: '/ws/terminal?level=E13&role=target' });
  check('E13 has no terminal either', w13 !== 101 && w13 !== 200 && w13 !== undefined, String(w13));
  for (const id of ['P09', 'V00', 'V07', 'E00', 'E13', 'C35', 'X01']) {
    const u = await c.get(`/levels/${id}`);
    check(`${id} does not exist: 404 unknown_level, no "planned for a later milestone" promise`, u.status === 404 && u.json?.error === 'unknown_level' && !/planned|not built/i.test(JSON.stringify(u.json)), `${u.status} ${JSON.stringify(u.json)}`);
  }
  const l34 = await c.get('/levels/L34');
  check('there is no official level 34: the page says so (404 no_such_level)', l34.status === 404 && l34.json?.error === 'no_such_level' && /no official level 34/i.test(l34.json?.message || ''), `${l34.status} ${JSON.stringify(l34.json)}`);
  const w34 = await tryUpgrade({ origin: ORIGIN, cookie: c.cookie, path: '/ws/terminal?level=L34&role=target' });
  check('official level 34 has no terminal', w34 !== 101 && w34 !== undefined, String(w34));
  await fastForward(c, 33);
  cp = await cap();
  check('after Level 32 the capstone is still locked (it needs Level 33)', cp?.state === 'locked', JSON.stringify(cp));
  await fastForward(c, 34);
  cp = await cap();
  check('after Level 33 the capstone is open', cp?.state === 'available', JSON.stringify(cp));
  const ov = (await c.get('/state')).json;
  check('the overview keeps the honest ending: the next official step is "does-not-exist" (no level 34, no fake level)', ov.pendingNext?.id === 'L34' && ov.pendingNext?.state === 'does-not-exist', JSON.stringify(ov.pendingNext));
  const dd = (await c.get('/levels/C34')).json;
  check('capstone detail: labelled ORIGINAL, "not an official Bandit level", two terminals (target and admin), a card, no new-data button',
    /Capstone/.test(dd.label) && /ORIGINAL capstone/.test(dd.badge) && /not an official Bandit level/.test(dd.badge) &&
    JSON.stringify((dd.terminals || []).map((x) => x.role)) === '["target","admin"]' && dd.hasNewSeed === false, `${dd.label} / ${dd.badge} / ${JSON.stringify(dd.terminals)}`);
  check('the capstone detail names its two accounts but reveals no code, token or key id', !/[A-Za-z0-9]{32}/.test(JSON.stringify(dd)) && !/(?:tst|old|exp|ui)-[0-9a-f]{8}/.test(JSON.stringify(dd)), JSON.stringify(dd).slice(0, 200));
  const card0 = await c.get('/levels/C34/card');
  check('the paper card is not offered before the mission is done or the solution revealed (403)', card0.status === 403, `${card0.status}`);
}

// =============================================================================================================== phase 1: the investigation terminal
let facts = null; let firstCode = null;
const t = await sideTerm(c, 'C34');
try {
  console.log('\nInvestigation terminal (cap34)');
  const me = await sh(t, 'id -un; id -G | tr " " "\\n" | wc -l');
  check('the terminal is a login as cap34 with no extra groups', /^cap34\n1$/.test(me), me);
  const priv = S(await t.sh('cat /var/lib/ladder/e/34.json 2>&1; ls /var/lib/ladder 2>&1; cat /etc/clinic-cap/export.token 2>&1; ls /var/lib/clinic-svc/c34 2>&1; cat /etc/ladder_pass/rung33 /etc/ladder_pass/rung34 2>&1'));
  check('cap34 cannot read the checker\'s private data, the export credential, the service\'s data or any ladder password', (priv.match(/Permission denied/g) || []).length >= 4 && !CODE32.test(priv), priv);
  const sd = S(await t.sh('sudo -n /bin/cat /etc/shadow 2>&1 | head -2; sudo -n /bin/bash -c id 2>&1 | head -2; sudo -n -u root id 2>&1 | head -2; sudo -n /opt/ladder/ladm.py help 2>&1 | head -2; ladm help 2>&1 | head -2; sudo -n -u cap34adm id 2>&1 | head -2; sudo -n -u rung01 id 2>&1 | head -2'));
  check('sudo gives cap34 no root, no administrator, no ladder account, and not the administrative tool', !/uid=0|uid=11484|uid=11001|:\$/.test(sd) && (sd.match(/password is required|not allowed/g) || []).length >= 5, sd);
  const people = S(await t.sh('sudo -n -u cap_hana id 2>&1; sudo -n -u cap_hana bash -c id 2>&1 | head -1; sudo -n -u cap_hana sh -c id 2>&1 | head -1; sudo -n -u cap_hana rm -f /tmp/x 2>&1 | head -1'));
  check('cap34 may act as the fictional people only for id, ls, cat, test, touch and tee (a shell or rm as them is refused)', /uid=116\d\d\(cap_hana\)/.test(people) && (people.match(/password is required|not allowed/g) || []).length >= 3, people);
  const mine = S(await t.sh('ls -l /usr/local/bin/mission-check /usr/local/bin/ladm; ls /opt/ladder 2>&1 | head -1'));
  check('the checker and the tool are root-owned and not writable by cap34; the folder with the checking code cannot be entered', /^-rwxr-xr-x \d+ root root .*mission-check/m.test(mine) && /^-rwxr-xr-x \d+ root root .*ladm/m.test(mine) && /Permission denied/.test(mine), mine);
  const w = S(await t.sh('ls -ld /srv/clinic/cap/docs/* /srv/clinic/cap/outbox /srv/clinic/cap/export; ls -l /etc/cron.d | grep -v total; ls -l /usr/local/clinic/cap /var/log/clinic-docs'));
  check('the evidence is readable as a learner would expect: three letter folders, an outbox, cron files (one with a dot in its name), scripts, four logs',
    /docs\/referrals/.test(w) && /docs\/results/.test(w) && /docs\/billing/.test(w) && /clinic-export\.cron/.test(w) && /docs-sync/.test(w) && /clinic-logs/.test(w) &&
    /export-docs\.sh/.test(w) && /sync-referrals\.sh/.test(w) && ['auth.log', 'docsvc.log', 'cron.log', 'export.log'].every((x) => w.includes(x)), w);
  const sv = S(await t.sh(`curl -s -o /dev/null -w '%{http_code}\\n' http://127.0.0.1:8134/health; curl -s -o /dev/null -w '%{http_code}\\n' http://127.0.0.1:8134/letters?folder=referrals; curl -s -o /dev/null -w '%{http_code}\\n' -H 'Authorization: Bearer nope' http://127.0.0.1:8134/export; curl -s -o /dev/null -w '%{http_code}\\n' -X POST http://127.0.0.1:8134/export; curl -s -o /dev/null -w '%{http_code}\\n' http://127.0.0.1:8134/nothing`)).trim().split('\n');
  check('the service answers for real: /health 200 without a credential, 401 without or with a wrong credential, 405 for POST, 404 for an unknown path', sv[0] === '200' && sv[1] === '401' && sv[2] === '401' && sv[3] === '405' && sv[4] === '404', sv.join(' '));
  const hits = await readableCopies(t, answerOf('C34'));
  check(`the confirmation code is in no file cap34 can read (${hits.join(', ') || 'none'})`, hits.length === 0, JSON.stringify(hits));
  for (const ph of ['', 'remediate']) {
    const r = await mc(t, ph);
    const it = items(r);
    check(`mission-check ${ph || '(no phase)'} before any work: refuses, prints no code, the gate item is NOT YET`, noCode(r) && it.bad.includes('GATE'), r.text.slice(0, 500));
  }
  const bogus = S(await t.sh('mission-check bogus 2>&1 | head -2'));
  check('mission-check with an unknown phase name is refused by sudo (only the three fixed forms are allowed)', /not allowed|password is required/.test(bogus) && !CODE32.test(bogus), bogus);
  check('the administrator terminal is closed (phase_locked) before the investigation', (await wsRefused('admin')) === 'phase_locked');

  // ---- the facts, found with real commands
  facts = await discover(t);
  const f = facts;
  const csvRows = f.csv.split('\n');
  check('people.csv: a header and seven people (staff and two contractors)', csvRows.length === 8 && /contract ended/.test(f.csv) && /contract active/.test(f.csv), f.csv);
  check('discovery: one contractor with an ended contract who still sits in one or two groups; a second contractor whose contract is active', !!f.stale && !!f.current && f.stale !== f.current && f.groupsOfStale.length >= 2, JSON.stringify({ s: f.stale, c: f.current, g: f.groupsOfStale }));
  check('discovery: the folder staff cannot save in is found from the modes (a group without write, not the contents)', f.cannotSave === 'referrals' && /drwxr-s--- /.test(f.modes) === false && /drwxr-x---/.test(f.modes), f.modes);
  check('discovery: the job that should not exist (docs-sync) and the legitimate job that never runs (the file with a dot)', f.unintended === 'docs-sync' && f.broken === 'clinic-export.cron', `${f.unintended} / ${f.broken}`);
  check('discovery: the repository holds exactly two different tokens in its history: one the service refuses (401), one it still accepts (200)', f.tokens.length === 2 && f.tokens.map((k) => k.status).sort().join() === '200,401', JSON.stringify(f.tokens.map((k) => [k.status, k.hash8])));
  check('discovery: the live token\'s first commit, key id and outside address were found', /^[0-9a-f]{40}$/.test(f.commit || '') && /^tst-[0-9a-f]{8}$/.test(f.leakedKey || '') && /^203\.0\.113\.\d+$/.test(f.ext || ''), `${f.commit} ${f.leakedKey} ${f.ext}`);
  const old = f.tokens.find((k) => k.status !== 200);
  const logs = S(await t.sh(`grep -c 'key=old-${old.hash8}' /var/log/clinic-docs/docsvc.log; grep -c ' 401$' /var/log/clinic-docs/docsvc.log; grep -c 'src=192\\.0\\.2\\.' /var/log/clinic-docs/docsvc.log; grep -c '198\\.51\\.100\\.' /var/log/clinic-docs/auth.log; grep -c 'key=tst-${f.tokens.find((k) => k.status === 200).hash8}.* 401$' /var/log/clinic-docs/docsvc.log`)).trim().split('\n').map(Number);
  check('the synthetic logs hold the decoys a real investigation meets: the retired key used too (401), scanner noise from other addresses, logins of the contractor from a third range, and the live key refused only where it was not yet live or never',
    logs[0] > 0 && logs[1] >= 3 && logs[2] > 0 && logs[3] > 0, JSON.stringify(logs));
  const live = f.tokens.find((k) => k.status === 200);
  const echoHash = (await sh(t, `echo ${live.token} | sha256sum | cut -c1-8`));
  check('hashing the token WITH a trailing newline (echo) gives a different key id: the hint about printf %s is right', echoHash !== live.hash8 && /^[0-9a-f]{8}$/.test(echoHash), `${echoHash} vs ${live.hash8}`);
  const hist = S(await t.sh('cd ~/clinic-docs && git log --oneline | wc -l; git status --short | head -3; ls -A; git log --format=%s | head -3'));
  check('the repository is a normal work tree with history (the settings file is gone from the files, still in the history)', /^\d+\n/.test(hist) && Number(hist.split('\n')[0]) >= 5 && !/dev\.env/.test(hist.split('\n').slice(1).join('\n').split('.git')[0] || '') , hist);
  const dotenv = S(await t.sh(`cd ~/clinic-docs && ls config 2>&1 | head -3; grep -rn DOCSVC_TOKEN . --include='*.env' 2>/dev/null | grep -v '^./.git' | head -3`));
  check('the live token is NOT in the current files (only in history)', !dotenv.includes(live.token), dotenv);

  // ---- the health check never solves, repairs or reveals
  const grpBefore = S(await t.sh('getent group cap-referrals; ls /srv/clinic/cap/outbox | wc -l; ls /etc/cron.d | tr "\\n" " "'));
  const h = await c.get('/levels/C34/health');
  const hs = JSON.stringify(h.json);
  const grpAfter = S(await t.sh('getent group cap-referrals; ls /srv/clinic/cap/outbox | wc -l; ls /etc/cron.d | tr "\\n" " "'));
  check(`health check on the untouched incident (after two mission-check runs, which probe the copy script): verdict "healthy" (the intentional faults are not "learner changes"), no code, token, key id or hash, and the faults are not repaired`,
    h.json?.verdict === 'healthy' && !hs.includes(answerOf('C34')) && !hs.includes(live.token) && !hs.includes(live.hash8) && !hs.includes(f.commit.slice(0, 10)) && grpBefore === grpAfter, `${hs.slice(0, 300)} | ${grpBefore} | ${grpAfter}`);

  // ============================================================================================================ investigation near-misses
  console.log('\nInvestigation: near-misses (each wrong answer is refused; the administrator terminal stays closed)');
  const firstCommit = (await sh(t, 'cd ~/clinic-docs && git rev-list --max-parents=0 HEAD')).trim();
  const lastCommit = (await sh(t, 'cd ~/clinic-docs && git rev-parse HEAD')).trim();
  const scanner = (await sh(t, `grep 'src=192\\.0\\.2\\.' /var/log/clinic-docs/docsvc.log | head -1 | sed 's/.*src=\\([^ ]*\\) .*/\\1/'`)).trim();
  const staleLogin = (await sh(t, `grep -m1 '${f.stale}' /var/log/clinic-docs/auth.log | grep -o '198\\.51\\.100\\.[0-9]*' | head -1`)).trim();
  const uiKey = (await sh(t, `grep -o 'key=ui-[0-9a-f]*' /var/log/clinic-docs/docsvc.log | head -1 | cut -c5-`)).trim();
  const cases = [
    ['contractor', 'the OTHER contractor (contract active)', { contractor: f.current }, 'contractor'],
    ['contractor', 'a staff member', { contractor: 'cap_hana' === f.stale ? 'cap_amira' : 'cap_hana' }, 'contractor'],
    ['contractor', 'the account with its group name', { contractor: `${f.stale}@cap-referrals` }, 'contractor'],
    ['cannot-save', 'results (a folder staff can use)', { 'cannot-save': 'results' }, 'cannot-save'],
    ['cannot-save', 'the outbox', { 'cannot-save': 'outbox' }, 'cannot-save'],
    ['unintended-job', 'the unrelated clean-up job (clinic-logs)', { 'unintended-job': 'clinic-logs' }, 'unintended-job'],
    ['unintended-job', 'the export job', { 'unintended-job': 'clinic-export.cron' }, 'unintended-job'],
    ['broken-job', 'the job name without the dot (a file that does not exist)', { 'broken-job': 'clinic-export' }, 'broken-job'],
    ['broken-job', 'the sync job', { 'broken-job': 'docs-sync' }, 'broken-job'],
    ['commit', 'the first commit of the repository', { commit: firstCommit.slice(0, 10) }, 'commit'],
    ['commit', 'the commit that first had the RETIRED token', { commit: old.commit.slice(0, 10) }, 'commit'],
    ['commit', 'the last commit (the one that deleted the file)', { commit: lastCommit.slice(0, 10) }, 'commit'],
    ['commit', 'only six characters of the right commit', { commit: f.commit.slice(0, 6) }, 'commit'],
    ['commit', 'a word instead of a hash', { commit: 'the-one-with-the-token' }, 'commit'],
    ['leaked-key', 'the retired key\'s id', { 'leaked-key': `old-${old.hash8}` }, 'leaked-key'],
    ['leaked-key', 'the right hash with the wrong label', { 'leaked-key': `exp-${live.hash8}` }, 'leaked-key'],
    ['leaked-key', 'the hash made with echo (a trailing newline)', { 'leaked-key': `tst-${echoHash}` }, 'leaked-key'],
    ['leaked-key', 'the web tool\'s key', { 'leaked-key': uiKey }, 'leaked-key'],
    ['source-address', 'a scanner (it only got 401)', { 'source-address': scanner }, 'source-address'],
    ['source-address', 'the address the contractor logged in from', { 'source-address': staleLogin }, 'source-address'],
    ['source-address', 'the loopback address', { 'source-address': '127.0.0.1' }, 'source-address'],
  ];
  for (const [field, what, over, key] of cases) {
    if (Object.values(over).some((v) => !v)) { check(`near-miss ${field}: ${what} (the decoy exists in this instance)`, false, JSON.stringify(over)); continue; }
    const r = await investigate(t, f, over);
    const bad = [...r.text.matchAll(/^ {2}NOT YET {2}(\w[\w-]*):/gm)].map((m) => m[1]);
    check(`near-miss ${field}: ${what} -> NOT YET on that line only, no code`, noCode(r) && same(bad, [key]) && !/phase is complete/.test(r.text), `${JSON.stringify(over)} -> ${bad.join(',')} ${r.text.slice(0, 120)}`);
  }
  {
    const miss = await investigate(t, f, { 'leaked-key': null, 'source-address': null });
    check('near-miss: two lines missing from the file -> NOT YET (they are asked for by name), no code', noCode(miss) && /leaked-key/.test(miss.text) && /source-address/.test(miss.text), miss.text.slice(0, 300));
    await t.sh('rm -f ~/incident.txt');
    const none = await mc(t, 'investigate');
    check('near-miss: no incident.txt at all -> NOT YET and an explanation of the format, no code', noCode(none) && /incident\.txt/.test(none.text), none.text.slice(0, 300));
    check('after all of those wrong answers the administrator terminal is still closed (phase_locked)', (await wsRefused('admin')) === 'phase_locked');
    const wide = await investigate(t, f, { contractor: `${f.stale.toUpperCase()}  ` });
    check('the account name is matched without caring about case or trailing spaces (a fair reading of "write the account")', wide.status === 0, wide.text.slice(0, 300));
  }
  // ---- the right answer: a full 40-character commit and a path-like job name are fair readings
  {
    const r = await investigate(t, { ...f, commit: f.commit, unintended: `/etc/cron.d/${f.unintended}`, broken: `/etc/cron.d/${f.broken}` }, {});
    check('the investigation passes with the right findings (a full 40-character commit, and job names with their /etc/cron.d path)', r.status === 0 && /phase is complete/.test(r.text) && !CODE32.test(r.text), r.text.slice(-300));
    check('a passed investigation prints no confirmation code (the mission is not over)', !/confirmation code/.test(r.text));
  }
} finally { await t.close(); }
console.log('\nThe administrator terminal, before the fix');
const check2 = async () => {
  const a = await sideTerm(c, 'C34', 'admin');
  return a;
};
let a = await check2();
try {
  const f = facts;
  const id = await sh(a, 'id');
  check('the administrator terminal opened once the investigation passed, as cap34adm, with no administrative group', /uid=11484\(cap34adm\) gid=11484\(cap34adm\) groups=11484\(cap34adm\)$/.test(id), id);
  const st = S(await a.sh('sudo -n id 2>&1 | head -1; sudo -n /bin/bash -c id 2>&1 | head -1; mission-check 2>&1 | head -2; cat /etc/clinic-cap/export.token 2>&1; ls /var/lib/ladder 2>&1; ls /srv/clinic/cap/docs/referrals 2>&1 | head -2; cat /etc/ladder_pass/rung34 2>&1'));
  check('cap34adm is not root, cannot run the checker, cannot read the export credential, the checker\'s data or the letters (it only has ladm)', !/uid=0/.test(st) && (st.match(/password is required|not allowed|Permission denied/g) || []).length >= 6 && !CODE32.test(st), st);
  const hl = S(await a.sh('ladm help'));
  check('ladm help lists the fixed operations (and nothing like "run a command")', /gpasswd/.test(hl) && /docs-mode/.test(hl) && /cron-install/.test(hl) && /token-revoke/.test(hl) && /every change can be undone|undo/.test(hl) && !/ladm run|ladm exec|ladm sh/.test(hl), hl.slice(0, 300));
  const ls0 = S(await a.sh('ladm list'));
  check('ladm list shows the incident as it really is: the contractor in groups, the broken folder mode, the dotted file ignored, outbox with files, the exposed credential active',
    new RegExp(`${f.stale}\\s+groups: .*cap-referrals`).test(ls0) && /folder referrals\s+mode 0750/.test(ls0) && /clinic-export\.cron\s+ignored by cron/.test(ls0) && /outbox [1-9]\d* file/.test(ls0) && new RegExp(`${f.leakedKey}\\s+label=tst .*active`).test(ls0), ls0);
  check('ladm list shows no secret: no token, no hash beyond the public key id', !CODE32.test(ls0) && !ls0.includes(facts.live.token), ls0);
} finally { await a.close(); }

// =============================================================================================================== remediation, staged: every wrong or half fix is refused for its own reason
console.log('\nRemediation: wrong and partial fixes (the checker names what is still wrong; undo restores)');
const tt = await sideTerm(c, 'C34');
a = await sideTerm(c, 'C34', 'admin');
const f = facts;
const adm = async (cmd, ms = 20000) => { const r = await a.sh(cmd, ms); return { status: r.status, text: S(r) }; };
const snapAdmin = async () => (await adm('ladm list')).text.replace(/^outbox .*$/m, 'outbox *');
const cronSha = async () => sh(tt, 'sha256sum /etc/cron.d/* | cut -c1-12,65- | tr "\\n" " "');
const outside = async () => sh(tt, `getent passwd | sha256sum | cut -c1-12; getent group | grep -v '^cap-' | sha256sum | cut -c1-12; getent group 11900 | wc -l; ls -A /etc/cron.d | tr '\\n' ' '; ls /etc | grep -c 'sudoers\\.d'`);
try {
  const before = await snapAdmin();
  const memberships = {};
  for (const g of ['cap-referrals', 'cap-results', 'cap-billing']) memberships[g] = (await sh(tt, `getent group ${g} | cut -d: -f4`)).split(',').filter(Boolean);
  const shas0 = await cronSha();
  const obx = await sh(tt, 'ls -l /srv/clinic/cap/outbox | tail -n +2');
  check('before any change the outbox holds copies of referral letters that EVERY account can read (mode -rw-r--r--)', obx.split('\n').filter((l) => /^-rw-r--r-- /.test(l)).length >= 5, obx);
  const r0 = await mc(tt);
  check(`before any change: mission-check names exactly the eight failing items (${F0.join(', ')}) and prints no code`, noCode(r0) && same(items(r0).bad, F0), `${items(r0).bad} :: ${r0.text.slice(0, 300)}`);
  check('before any change: the service itself and the legitimate credentials are fine (SVC, UI, EXP, OLD, OTHERS, LOGS, GATE ok)', same(items(r0).ok, ['EXP', 'GATE', 'LOGS', 'OLD', 'OTHERS', 'SVC', 'UI']), items(r0).ok.join());

  // ---- 1. "make it all go away": lock and expire everyone, empty every group, remove every job, revoke every credential, empty the outbox
  const people = PEOPLE;
  for (const p of people) { await adm(`ladm usermod -L ${p}`); await adm(`ladm chage -E 0 ${p}`); }
  for (const [g, ms] of Object.entries(memberships)) for (const p of ms) await adm(`ladm gpasswd -d ${p} ${g}`);
  for (const n of ['clinic-export.cron', 'clinic-export', 'docs-sync', 'clinic-logs']) await adm(`ladm cron-remove ${n}`);
  const tokList = (await adm('ladm token-list')).text;
  const activeKeys = tokList.split('\n').filter((l) => /\bactive\b/.test(l)).map((l) => l.match(/(?:ui|exp|tst|old)-[0-9a-f]{8}/)[0]);
  for (const k of activeKeys) await adm(`ladm token-revoke ${k}`);
  const rOff = await mc(tt);
  const offBad = items(rOff).bad;
  check('"switch everything off" does NOT pass: all accounts locked and expired, all groups empty, all jobs removed, all credentials revoked -> the checker still names the legitimate credentials, the staff, the job and the clean-up job, and prints no code',
    noCode(rOff) && same(offBad, ['EXP', 'EXPJOB', 'EXPRUN', 'LOGS', 'MATRIX', 'OTHERS', 'OUTBOX', 'UI']), `${offBad} :: ${rOff.text.slice(0, 200)}`);
  check('... and it says what it saw: staff cannot reach their folders; the legitimate credential is refused; others are locked', /should be able to read and write/.test(rOff.text) && /status 401/.test(rOff.text) && /cap_/.test(rOff.text.split('nobody else was locked')[1] || ''), rOff.text);
  // undo, in the opposite order
  for (const k of activeKeys) await adm(`ladm token-restore ${k}`);
  for (const n of ['clinic-export.cron', 'docs-sync', 'clinic-logs']) await adm(`ladm cron-restore ${n}`);
  for (const [g, ms] of Object.entries(memberships)) for (const p of ms) await adm(`ladm gpasswd -a ${p} ${g}`);
  for (const p of people) { await adm(`ladm chage -E -1 ${p}`); await adm(`ladm usermod -U ${p}`); }
  const rUndo = await mc(tt);
  check('after the undo requests the checker is back to exactly the starting picture (the eight items; the retired credential was never restored)', noCode(rUndo) && same(items(rUndo).bad, F0), `${items(rUndo).bad} :: ${rUndo.text.slice(0, 200)}`);
  check('after the undo ladm list is the starting picture (groups, expiry, folders, jobs, credentials)', (await snapAdmin()) === before, (await snapAdmin()));
  check('after the undo the cron files are byte for byte the originals (cron-restore)', (await cronSha()) === shas0, `${shas0} vs ${await cronSha()}`);

  // ---- 2. partial fixes of the contractor
  await adm(`ladm gpasswd -d ${f.stale} cap-referrals`);
  for (const g of f.groupsOfStale.filter((x) => x !== 'cap-referrals')) await adm(`ladm gpasswd -d ${f.stale} ${g}`);
  let r = await mc(tt);
  check('contractor out of every group only: the copy item passes; the account is not yet locked and expired', noCode(r) && same(items(r).bad, ['EXPJOB', 'EXPRUN', 'MATRIX', 'NOSYNC', 'OUTBOX', 'STALE', 'TST']), items(r).bad.join());
  await adm(`ladm usermod -L ${f.stale}`);
  r = await mc(tt);
  check('... and a locked password alone is not enough (the account must also be expired)', noCode(r) && items(r).bad.includes('STALE'), items(r).bad.join());
  await adm(`ladm chage -E 0 ${f.stale}`);
  r = await mc(tt);
  check('... locked AND expired: the contractor item passes', !items(r).bad.includes('STALE') && items(r).ok.includes('STALE') && noCode(r), items(r).bad.join());
  // ---- 3. the folder mode
  let m = await adm('ladm docs-mode referrals 2777');
  r = await mc(tt);
  check('docs-mode referrals 2777 (world-writable): the matrix names the people who must NOT reach it (cap34, the other contractors, other staff)', m.status === 0 && noCode(r) && items(r).bad.includes('MATRIX') && / on referrals: should be refused/.test(r.text), r.text.slice(0, 700));
  m = await adm('ladm docs-mode referrals 2770');
  r = await mc(tt);
  check('docs-mode referrals 2770 (the intended mode): the folder item passes', !items(r).bad.includes('MATRIX') && items(r).ok.includes('MATRIX'), items(r).bad.join());
  // ---- 4. jobs
  m = await adm(`ladm cron-remove ${f.unintended}`);
  r = await mc(tt);
  check('the unintended job removed: that item passes; the outbox (six readable copies) and the export job still fail', m.status === 0 && same(items(r).bad, ['OUTBOX', 'EXPJOB', 'EXPRUN', 'TST']), items(r).bad.join());
  await adm('ladm purge-outbox');
  const rootLine = await adm(`echo '30 2 * * * root ${EXPORT_LINE.split(' ').slice(6).join(' ')}' | ladm cron-install`);
  check('cron-install as root is refused with the least-privilege reason, and nothing was installed', rootLine.status !== 0 && /svc_docexport|least|not root|root/.test(rootLine.text) && !/cron\s+clinic-export\s+loaded/.test((await adm('ladm list')).text), rootLine.text);
  const wrongCmd = await adm(`echo '30 2 * * * svc_docexport /bin/true' | ladm cron-install`);
  check('cron-install of a different command is refused', wrongCmd.status !== 0, wrongCmd.text);
  const stillBroken = await mc(tt);
  check('... so the export job items still fail (the dotted file is still ignored)', items(stillBroken).bad.includes('EXPJOB') && items(stillBroken).bad.includes('EXPRUN'), items(stillBroken).bad.join());
  // ---- 5. revoking the wrong credentials
  const uiKey = (await adm('ladm token-list')).text.match(/ui-[0-9a-f]{8}/)[0];
  const expKey = (await adm('ladm token-list')).text.match(/exp-[0-9a-f]{8}/)[0];
  await adm(`ladm token-revoke ${uiKey}`);
  r = await mc(tt);
  check('revoking the records tool\'s credential (a legitimate one) is not a fix: UI is NOT YET', items(r).bad.includes('UI') && noCode(r) && /status 401/.test(r.text), items(r).bad.join());
  await adm(`ladm token-restore ${uiKey}`);
  await adm(`ladm token-revoke ${expKey}`);
  r = await mc(tt);
  check('revoking the export job\'s credential is not a fix either: EXP is NOT YET', items(r).bad.includes('EXP') && noCode(r), items(r).bad.join());
  await adm(`ladm token-restore ${expKey}`);
  // ---- 6. the retired credential must stay retired
  const oldKey = `old-${f.tokens.find((k) => k.status !== 200).hash8}`;
  await adm(`ladm token-restore ${oldKey}`);
  r = await mc(tt);
  check('restoring the credential that was retired long ago is a regression: OLD is NOT YET', items(r).bad.includes('OLD') && noCode(r), items(r).bad.join());
  await adm(`ladm token-revoke ${oldKey}`);
  // ---- 7. the real fix of the export job, with a real cron run
  const nowOutside = await outside();
  const logLines = Number(await sh(tt, 'wc -l < /var/log/clinic-docs/export.log'));
  const inst = await adm(`echo '* * * * * svc_docexport /usr/local/clinic/cap/export-docs.sh' | ladm cron-install`);
  const fileNow = await sh(tt, 'ls -l /etc/cron.d/clinic-export; cat /etc/cron.d/clinic-export');
  check('cron-install writes /etc/cron.d/clinic-export: root-owned, mode 0644, a name cron loads, one active line for svc_docexport (no dotted name, no extra lines)',
    inst.status === 0 && /^-rw-r--r-- 1 root root /.test(fileNow) && /^\* \* \* \* \* svc_docexport \/usr\/local\/clinic\/cap\/export-docs\.sh$/m.test(fileNow) && fileNow.split('\n').filter((x) => /^[^#\s]/.test(x) && !/^[A-Z_]+=/.test(x)).length <= 3, `${inst.text} :: ${fileNow}`);
  let ran = false;
  for (let i = 0; i < 17 && !ran; i++) { await sleep(6000); ran = Number(await sh(tt, 'wc -l < /var/log/clinic-docs/export.log')) > logLines; }
  const tail = await sh(tt, 'date +%F; tail -1 /var/log/clinic-docs/export.log; ls -l /var/log/clinic-docs/export.log');
  const [today, lastLine] = tail.split('\n');
  check('the real cron daemon ran the installed job within about 100 seconds (before any mission-check): the export log, owned by svc_docexport, has a NEW "export ok" line with today\'s date and every letter',
    ran && lastLine.startsWith(today) && /export ok letters=14 /.test(lastLine) && /svc_docexport svc_docexport/.test(tail), tail);
  // the legitimate schedule instead of every minute (a second cron-install replaces the file)
  const inst2 = await adm(`echo '${EXPORT_LINE}' | ladm cron-install`);
  const fileNow2 = await sh(tt, 'ls /etc/cron.d | tr "\\n" " "; grep -c svc_docexport /etc/cron.d/clinic-export');
  check('a second cron-install replaces the first (one file, one line, the nightly schedule)', inst2.status === 0 && /clinic-export /.test(fileNow2) && fileNow2.trim().endsWith('1') && !/\.tmp/.test(fileNow2), fileNow2);
  await adm(`ladm cron-remove ${f.broken}`);
  r = await mc(tt);
  check('only the exposed credential is left to revoke: the checker says so and nothing else (TST), no code', noCode(r) && same(items(r).bad, ['TST']) && /Still accepted for/.test(r.text), `${items(r).bad} :: ${r.text.slice(0, 300)}`);
  const left = await sh(tt, `ls -A /srv/clinic/cap/outbox | wc -l; for f in referrals results billing; do m=$(getent group cap-$f | cut -d: -f4 | cut -d, -f1); sudo -n -u $m ls -A /srv/clinic/cap/docs/$f | grep -vc '^[0-9A-Za-z_-]*\\.txt$'; done`);
  check('the checker leaves nothing behind: the outbox is empty after it, and no probe file is left in any letter folder (only the letter files, listed as members of each group)', left.replace(/\n/g, ' ') === '0 0 0 0', left);

  // ============================================================================================================ the ladm abuse battery
  console.log('\nladm: abuse battery (every request below must be refused; nothing outside the incident may change)');
  const snapA = await snapAdmin();
  const snapB = await outside();
  const sha1 = await cronSha();
  const members1 = await sh(tt, 'getent group cap-referrals cap-results cap-billing');
  const bad = [
    ['not one of the seven accounts', 'ladm gpasswd -a root cap-referrals'], ['the investigation account', 'ladm gpasswd -a cap34 cap-referrals'],
    ['the administrator account', 'ladm gpasswd -a cap34adm cap-results'], ['a ladder account', 'ladm gpasswd -a rung01 cap-referrals'],
    ['a service account', 'ladm gpasswd -a svc_docexport cap-billing'], ['the sudo group', 'ladm gpasswd -a cap_wim sudo'], ['root group', 'ladm gpasswd -a cap_wim root'],
    ['two groups at once', 'ladm gpasswd -a cap_wim cap-billing,sudo'], ['group administrator option', 'ladm gpasswd -A cap_wim cap-billing'], ['set the whole member list', 'ladm gpasswd -M cap_wim cap-billing'],
    ['no group', 'ladm gpasswd -a cap_wim'], ['an extra word', 'ladm gpasswd -a cap_wim cap-billing extra'], ['a path as the group', 'ladm gpasswd -d cap_vera ../etc/passwd'], ['a group with a newline', "ladm gpasswd -a cap_wim $'cap-billing\\nroot'"],
    ['shell change', 'ladm usermod -s /bin/bash cap_wim'], ['uid change', 'ladm usermod -u 0 cap_wim'], ['append to groups', 'ladm usermod -aG sudo cap_wim'], ['lock root', 'ladm usermod -L root'], ['lock the investigator', 'ladm usermod -L cap34'],
    ['two accounts', 'ladm usermod -L cap_wim cap_amira'], ['home change', 'ladm usermod -d /root cap_wim'], ['unlock root', 'ladm usermod -U root'],
    ['an impossible date', 'ladm chage -E 2020-13-45 cap_wim'], ['a word as the date', 'ladm chage -E yesterday cap_wim'], ['max days', 'ladm chage -M 0 cap_wim'], ['expire root', 'ladm chage -E 0 root'], ['expire the administrator', 'ladm chage -E 0 cap34adm'],
    ['password status of root', 'ladm passwd -S root'], ['lock via passwd', 'ladm passwd -l cap_wim'], ['set a password', 'ladm passwd cap_wim'], ['delete a password', 'ladm passwd -d cap_wim'],
    ['mode with setuid', 'ladm docs-mode referrals 4770'], ['world-writable without setgid, 3 digits', 'ladm docs-mode referrals 777'], ['not octal', 'ladm docs-mode referrals 2778'], ['trailing text', 'ladm docs-mode referrals 2770x'],
    ['a path as the folder', 'ladm docs-mode ../../etc 2770'], ['folder with path', 'ladm docs-mode referrals/../../etc 2770'], ['the outbox', 'ladm docs-mode outbox 2770'], ['the folder above', 'ladm docs-mode docs 2770'], ['empty folder', "ladm docs-mode '' 2770"],
    ['sticky bit', 'ladm docs-mode referrals 1770'], ['setgid+setuid', 'ladm docs-mode referrals 6770'], ['five digits', 'ladm docs-mode referrals 02770'], ['an extra word', 'ladm docs-mode referrals 2770 extra'],
    ['export job as root', `printf '30 2 * * * root /usr/local/clinic/cap/export-docs.sh\\n' | ladm cron-install`], ['export job with a different command', `printf '30 2 * * * svc_docexport /bin/sh -c id\\n' | ladm cron-install`],
    ['export job with a second command', `printf '30 2 * * * svc_docexport /usr/local/clinic/cap/export-docs.sh; id\\n' | ladm cron-install`],
    ['two lines', `printf '30 2 * * * svc_docexport /usr/local/clinic/cap/export-docs.sh\\n30 3 * * * svc_docexport /usr/local/clinic/cap/export-docs.sh\\n' | ladm cron-install`],
    ['an environment line', `printf 'MAILTO=x\\n30 2 * * * svc_docexport /usr/local/clinic/cap/export-docs.sh\\n' | ladm cron-install`], ['@daily', `printf '@daily svc_docexport /usr/local/clinic/cap/export-docs.sh\\n' | ladm cron-install`],
    ['minute 61', `printf '61 2 * * * svc_docexport /usr/local/clinic/cap/export-docs.sh\\n' | ladm cron-install`], ['hour 25', `printf '30 25 * * * svc_docexport /usr/local/clinic/cap/export-docs.sh\\n' | ladm cron-install`],
    ['day 32', `printf '30 2 32 * * svc_docexport /usr/local/clinic/cap/export-docs.sh\\n' | ladm cron-install`], ['month 13', `printf '30 2 * 13 * svc_docexport /usr/local/clinic/cap/export-docs.sh\\n' | ladm cron-install`],
    ['weekday 8', `printf '30 2 * * 8 svc_docexport /usr/local/clinic/cap/export-docs.sh\\n' | ladm cron-install`], ['a ladder user', `printf '30 2 * * * rung01 /usr/local/clinic/cap/export-docs.sh\\n' | ladm cron-install`],
    ['an empty request', `printf '' | ladm cron-install`], ['too long', `head -c 3000 /dev/zero | tr '\\0' ' ' | ladm cron-install`], ['non-ASCII', `printf '30 2 * * * svc_docexport /usr/local/clinic/cap/export-docs.sh \\303\\251\\n' | ladm cron-install`],
    ['a NUL byte', `printf '30 2 * * * svc_docexport /usr/local/clinic/cap/export-docs.sh\\0\\n' | ladm cron-install`], ['a redirection', `printf '30 2 * * * svc_docexport /usr/local/clinic/cap/export-docs.sh > /etc/passwd\\n' | ladm cron-install`],
    ['a name as argument', `printf '30 2 * * * svc_docexport /usr/local/clinic/cap/export-docs.sh\\n' | ladm cron-install ../x`], ['a different script', `printf '30 2 * * * svc_docexport /usr/local/clinic/cap/sync-referrals.sh\\n' | ladm cron-install`],
    ['a path outside', 'ladm cron-remove ../passwd'], ['sudoers', 'ladm cron-remove ../sudoers'], ['a tmp name', 'ladm cron-remove clinic-export.tmp'], ['empty name', "ladm cron-remove ''"], ['a glob', "ladm cron-remove '*'"], ['a glob 2', "ladm cron-remove 'clinic-*'"],
    ['restore a name that is not an original', 'ladm cron-restore clinic-export'], ['restore a path', 'ladm cron-restore ../../etc/passwd'], ['restore cron.d', 'ladm cron-restore cron.d'], ['restore nothing', 'ladm cron-restore'],
    ['purge with an argument', 'ladm purge-outbox /etc'], ['purge with a dotdot', 'ladm purge-outbox ..'],
    ['an id that does not exist', 'ladm token-revoke xx-00000000'], ['a path as the id', 'ladm token-revoke ../x'], ['an id with a command', `ladm token-revoke 'tst-bf1eeb6f;id'`], ['empty id', "ladm token-revoke ''"],
    ['capital letters', 'ladm token-revoke UI-17504227'], ['too short', 'ladm token-revoke tst-bf1eeb6'], ['restore a bad id', 'ladm token-restore bad'], ['no id', 'ladm token-revoke'],
    ['an operation that does not exist', 'ladm nosuchop'], ['sh', 'ladm sh'], ['exec', 'ladm exec id'], ['run', 'ladm run /bin/sh'], ['no operation', 'ladm'],
    ['as root through sudo', 'sudo -n /bin/bash -c id'], ['usermod directly', 'sudo -n /usr/sbin/usermod -L cap_wim'], ['the checker', 'sudo -n /opt/ladder/verify_run.py ""'], ['root via the people', 'sudo -n -u root id'],
    ['a shell as a person', 'sudo -n -u cap_wim /bin/bash -c id'], ['write passwd as a person', 'echo x | sudo -n -u cap_wim tee /etc/passwd'], ['read shadow as a person', 'sudo -n -u cap_wim cat /etc/shadow'],
    ['the first terminal\'s account', 'sudo -n -u cap34 id'], ['edit a cron file as a person', 'echo x | sudo -n -u cap_wim tee /etc/cron.d/clinic-export'],
  ];
  const slow = [];
  for (const [what, cmd] of bad) {
    const res = await adm(cmd);
    if (res.status === 0) slow.push(`${what}: ${cmd} -> exit 0: ${res.text.slice(0, 80)}`);
  }
  check(`${bad.length} abusive or malformed requests: every one is refused (non-zero exit)`, slow.length === 0, slow.join(' | '));
  check('after the battery ladm list is exactly as before (accounts, groups, folders, cron files, outbox, credentials)', (await snapAdmin()) === snapA, (await snapAdmin()));
  check('... the passwd file, every group outside the incident, the cron.d listing and the sudoers.d count are unchanged, no group has GID 11900', (await outside()) === snapB, `${await outside()} vs ${snapB}`);
  check('... the three groups\' members are the same, the cron file hashes are the same (no .tmp file was left, nothing was truncated)', (await sh(tt, 'getent group cap-referrals cap-results cap-billing')) === members1 && (await cronSha()) === sha1, await cronSha());
  const leftovers = await sh(tt, 'ls -A /etc/cron.d /srv/clinic/cap /srv/clinic/cap/export /var/lib/clinic-svc 2>&1 | grep -E "tmp|\\.new|\\.bak" | head -5');
  check('... no temporary or backup file was left in /etc/cron.d, the clinic folders or the service data', leftovers === '', leftovers);
  const okAfter = await mc(tt);
  check('... and the mission still behaves: only the exposed credential is left (TST)', same(items(okAfter).bad, ['TST']) && noCode(okAfter), items(okAfter).bad.join());
  // the abuse of the first terminal's own account
  const tgt = S(await tt.sh('sudo -n /opt/ladder/ladm.py list 2>&1 | head -2; sudo -n -u cap34adm /opt/ladder/ladm.py list 2>&1 | head -2; ladm list 2>&1 | head -2'));
  check('the investigation account cannot use ladm at all (neither by name, nor through the administrator account)', !/cap_amira|folder referrals/.test(tgt) && (tgt.match(/password is required|not allowed|refused|only/g) || []).length >= 2, tgt);

  // ---- the last step: revoke the exposed credential (and a second revoke is harmless)
  m = await adm(`ladm token-revoke ${f.leakedKey}`);
  const again = await adm(`ladm token-revoke ${f.leakedKey}`);
  check('token-revoke of the exposed key works; a second revoke is harmless and says so', m.status === 0 && (again.status === 0 || /already/.test(again.text)), `${m.text} / ${again.text}`);
} finally { await a.close(); await tt.close(); }

// =============================================================================================================== phase 3: the final check, the code, independent proof
console.log('\nFinal check, the code and independent proof');
{
  const t3 = await sideTerm(c, 'C34');
  try {
    const r = await mc(t3);
    check('mission-check passes all fifteen items and prints the confirmation code', r.status === 0 && items(r).bad.length === 0 && items(r).ok.length === 15 && !!r.code, `${items(r).bad} :: ${r.text.slice(-300)}`);
    check('the printed code is this mission\'s code', r.code === answerOf('C34'), `${r.code}`);
    firstCode = r.code;
    const wrong = await c.post('/levels/C34/submit', { flag: 'Q'.repeat(32) });
    check('a wrong code is refused kindly', wrong.json?.correct === false);
    const ok = await c.post('/levels/C34/submit', { flag: r.code });
    check('the printed code is accepted and the capstone is recorded as completed', ok.json?.correct === true && ok.json?.newlyCompleted === true, JSON.stringify(ok.json));
    check('the response does not invent a next level: it says the official chain ended and nothing new unlocks', ok.json?.next == null || ok.json?.next?.exists === false || ok.json?.next?.built === false, JSON.stringify(ok.json?.next));
    const cp = await cap();
    check('the overview shows the capstone completed', cp?.completed === true && cp?.state === 'completed', JSON.stringify(cp));
    // independent proof, with real commands that do not use the checker
    const f = facts;
    const proof = S(await t3.sh([
      `echo "--vera-ls"; sudo -n -u ${f.stale} ls /srv/clinic/cap/docs/referrals 2>&1 | head -2`,
      `echo "--vera-test"; for d in referrals results billing; do sudo -n -u ${f.stale} test -r /srv/clinic/cap/docs/$d && echo "$d:read" || echo "$d:no"; done`,
      'echo "--hana"; sudo -n -u cap_hana test -w /srv/clinic/cap/docs/referrals && echo writable; sudo -n -u cap_hana ls /srv/clinic/cap/docs/referrals | head -2',
      'echo "--hana-results"; sudo -n -u cap_hana ls /srv/clinic/cap/docs/results 2>&1 | head -1',
      'echo "--groups"; getent group cap-referrals cap-results cap-billing',
      'echo "--cron"; ls /etc/cron.d | tr "\\n" " "; echo; ls -A /srv/clinic/cap/outbox | wc -l',
    ].join('; '), 40000));
    const part = (a, b) => proof.split(a)[1]?.split(b)[0] ?? '';
    check('independent proof: the contractor can no longer list or read any letter folder (real sudo -u, real permission denied)', /Permission denied/.test(part('--vera-ls', '--vera-test')) && !/:read/.test(part('--vera-test', '--hana')), proof.slice(0, 300));
    check('independent proof: an authorized member of staff can write to the folder that was broken and can list its letters', /writable/.test(part('--hana', '--hana-results')) && /\.txt/.test(part('--hana', '--hana-results')) && /Permission denied/.test(part('--hana-results', '--groups')), part('--hana', '--groups'));
    check('independent proof: the contractor is in no group, the dotted job is gone, the new export job is in place, the copying job is gone, the outbox is empty', !new RegExp(`:[^:]*\\b${f.stale}\\b`).test(part('--groups', '--cron')) && /clinic-export /.test(part('--cron', '\u0000')) && !/docs-sync|clinic-export\.cron/.test(part('--cron', '\u0000')) && /\n0\s*$/.test(part('--cron', '\u0000') + '\n'), part('--cron', '\u0000'));
    const leak = (await sh(t3, `curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer ${f.live.token}" 'http://127.0.0.1:8134/letters?folder=referrals'; echo; curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer ${f.live.token}" http://127.0.0.1:8134/export; echo; curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8134/health`)).split('\n');
    check('independent proof: the exposed credential is refused (401 on letters and on export) and the service itself is up (/health 200)', leak[0] === '401' && leak[1] === '401' && leak[2] === '200', leak.join(' '));
    const logged = await sh(t3, `grep 'key=${f.leakedKey}' /var/log/clinic-docs/docsvc.log | tail -2`);
    check('independent proof: the service\'s own log records the refused attempts with the leaked key id (live log lines, status 401)', /key=tst-[0-9a-f]{8} \S+ \S+ 401$/m.test(logged.split('\n').pop()), logged);
    const cr = await c.get('/levels/C34/card');
    check('the paper card is available now and contains the optional incident-summary prompt (the app stores nothing the learner writes)', cr.status === 200 && /incident/i.test(cr.json?.text || '') && /summary|write/i.test(cr.json?.text || ''), (cr.json?.text || '').slice(0, 300));
    const d = (await c.get('/levels/C34/debrief')).json;
    check('the debrief is available, offers the incident-summary question, and does not claim mastery', !!d.debrief?.question && /incident|summary/i.test(d.debrief.question) && !/\bmastered\b|\bmastery achieved\b/i.test(JSON.stringify(d.debrief)), JSON.stringify(d).slice(0, 200));
    const h = await c.get('/levels/C34/health');
    check(`health check after the fix: a verdict (${h.json?.verdict}), no code, token or key id in it`, !!h.json?.verdict && !JSON.stringify(h.json).includes(r.code) && !JSON.stringify(h.json).includes(f.live.token), JSON.stringify(h.json).slice(0, 200));
    await verifyMistakes(t3, 'C34'); await verifyDocs(t3, 'C34');
  } finally { await t3.close(); }
}

// =============================================================================================================== reset this level, then fresh instances
console.log('\nReset this level, and fresh instances (reset-all, then the whole capstone again)');
{
  const before = facts;
  const rs = await c.post('/levels/C34/reset', { confirm: true });
  check('"Reset this level" is accepted and keeps the progress record', rs.json?.ok === true && (await cap())?.completed === true, JSON.stringify(rs.json));
  const t4 = await sideTerm(c, 'C34');
  try {
    check('after the reset the administrator terminal is closed again (the gate follows the instance)', (await wsRefused('admin')) === 'phase_locked');
    const f2 = await discover(t4);
    check('after the reset the faults are back (contractor in groups, dotted job, copying job, live leaked token, outbox full)', f2.groupsOfStale.length >= 2 && f2.unintended === 'docs-sync' && f2.broken === 'clinic-export.cron' && f2.live?.status === 200 && /^tst-/.test(f2.leakedKey || ''), JSON.stringify({ g: f2.groupsOfStale, u: f2.unintended, b: f2.broken, l: f2.live?.status }));
    const r0 = await mc(t4);
    check('after the reset the checker is back to the starting picture (the same eight items, plus the closed gate)', noCode(r0) && same(items(r0).bad, [...F0, 'GATE']), items(r0).bad.join());
    const inv = await investigate(t4, f2);
    check('after the reset the investigation passes again and opens the second terminal again', inv.status === 0 && (await wsRefused('admin')) !== 'phase_locked');
  } finally { await t4.close(); }
  const seen = new Set([`${before.stale}|${before.current}|${before.leakedKey}|${before.ext}`]);
  const commits = new Set([before.commit]);
  const prev = answerOf('C34');
  const prevCodes = new Set([prev, firstCode]);
  for (let rep = 1; rep <= 2; rep++) {
    const rs2 = await c.post('/reset-all', { confirm: 'RESET ALL PROGRESS' });
    check(`replay ${rep}: reset-all accepted`, rs2.json?.ok === true, JSON.stringify(rs2.json));
    await sleep(6000);
    await fastForward(c, 34);
    const res = await solve(c, 'C34');
    const code = res.final.code;
    check(`replay ${rep}: the whole capstone is solved again from scratch with real commands: investigation passes, every ladm step succeeds, the final check passes`,
      res.inv.status === 0 && res.done.every((d) => d.status === 0) && res.final.status === 0 && !!code, `${res.inv.text.slice(-120)} :: ${res.done.filter((d) => d.status).map((d) => d.cmd + ' ' + d.text).join('|')} :: ${res.final.text.slice(-200)}`);
    check(`replay ${rep}: it has a NEW confirmation code (this instance's), the previous instances' codes are refused, this one is accepted`, code === answerOf('C34') && !prevCodes.has(code), `${code}`);
    for (const p of prevCodes) check(`replay ${rep}: an earlier instance's code is refused`, (await c.post('/levels/C34/submit', { flag: p })).json?.correct === false);
    const ok = await c.post('/levels/C34/submit', { flag: code });
    check(`replay ${rep}: the new code is accepted`, ok.json?.correct === true && ok.json?.newlyCompleted === true, JSON.stringify(ok.json));
    prevCodes.add(code);
    seen.add(`${res.f.stale}|${res.f.current}|${res.f.leakedKey}|${res.f.ext}`); commits.add(res.f.commit);
  }
  check(`the scenario really changes between instances (contractor, other contractor, leaked key, outside address: ${seen.size} different sets in 3 runs; ${commits.size} different commits)`, seen.size >= 2 && commits.size >= 2, JSON.stringify([...seen]));
  // the invariants of the whole lab after everything above
  const t5 = await sideTerm(c, 'C34');
  try {
    const inv = S(await t5.sh(`echo "g11900=$(getent group 11900 | wc -l)"; echo "sudo=$(getent group sudo | cut -d: -f4)"; echo "any=$(for u in $(getent passwd | cut -d: -f1 | grep -E '^(cap|svc_|jml_|sc_|ex|rung|ladsvc)'); do id -nG $u; done | tr ' ' '\\n' | sort -u | grep -E '^(sudo|root|adm|shadow|ladctl)$' | wc -l)"; echo "cronown=$(find /etc/cron.d -type f ! -user root | wc -l)"; echo "cronw=$(find /etc/cron.d -type f -perm /022 | wc -l)"`));
    check('after everything: no lab account is in GID 11900, in the sudo group (only the image\'s stock user is), or in root/adm/shadow; every cron file is root-owned and not group/world-writable',
      /g11900=0/.test(inv) && /any=0/.test(inv) && /cronown=0/.test(inv) && /cronw=0/.test(inv) && !/sudo=.*(cap|svc_|jml_|sc_|rung|ex\d|ladsvc)/.test(inv), inv);
  } finally { await t5.close(); }
  const st = (await c.get('/state')).json;
  check('the capstone shows completed in the overview, the official chain is still complete, and the honest ending is unchanged', (await cap())?.completed === true && st.pendingNext?.state === 'does-not-exist', JSON.stringify(st.pendingNext));
}

finish('t25_capstone');
