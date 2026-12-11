// Milestone D, batch 1: the original practical missions E01 (streams), E02 (file names), E04 (ACLs) and E06 (reliable scripting).
// Each one is solved from its own account (ex01..) with real commands in the real terminal. The completion code is printed only by
// the root-owned checker `mission-check` (through a narrow sudo rule), so these tests also check what must NOT work: the code is not
// in any readable file, near-miss solutions are refused, the checker prints no code until every item passes, and the sudo rule is narrow.
import { newClient, check, finish, tryUpgrade, ORIGIN } from './lib.mjs';
import { fastForward } from './levelkit.mjs';
import { sideTerm, answerOf, sideIsolation, readableCopies, verifyMistakes, verifyDocs, codeIn, stripAnsi, sleep } from './sidekit.mjs';

const c = await newClient();
const S = (r) => stripAnsi(typeof r === 'string' ? r : r.out);
const detail = async (id) => (await c.get(`/levels/${id}`)).json;
const extra = async (id) => (await c.get('/state')).json.extra.find((v) => v.id === id);
const CODE32 = /\b[A-Za-z0-9]{32}\b/;

/** Write a file from the terminal, byte for byte, without a heredoc (base64 pieces of 1200 chars stay under the tty line limit). */
async function put(t, path, text) {
  const b64 = Buffer.from(text).toString('base64');
  const r0 = await t.sh(`: > ${path}`);
  if (r0.status !== 0) throw new Error(`cannot write ${path}: ${r0.out}`);
  for (let i = 0; i < b64.length; i += 1200) await t.sh(`printf %s '${b64.slice(i, i + 1200)}' | base64 -d >> ${path}`);
}
const mc = async (t) => { const r = await t.sh('mission-check', 90000); return { ...r, text: S(r), code: S(r).match(/confirmation code: ([A-Za-z0-9]{32})/)?.[1] ?? null }; };
const notYet = (r, re) => r.status !== 0 && r.code === null && !CODE32.test(r.text) && (!re || re.test(r.text));

const GOOD_E06 = [
  '#!/bin/bash',
  '[ $# -eq 2 ] || { echo "usage: backup-notes.sh SRC DEST" >&2; exit 2; }',
  'src=$1; dest=$2',
  '[ -d "$src" ] || { echo "backup-notes.sh: $src is not a directory" >&2; exit 1; }',
  'mkdir -p -- "$dest" || exit 1',
  'shopt -s nullglob dotglob',
  'ok=0; bad=0; : > "$dest/summary.txt"',
  'for f in "$src"/*; do',
  '  [ -f "$f" ] || continue',
  '  n=${f##*/}',
  '  if cp -- "$f" "$dest/$n.bak" 2>/dev/null; then ok=$((ok+1)); echo "copied: $n" >> "$dest/summary.txt"',
  '  else bad=$((bad+1)); echo "failed: $n" >> "$dest/summary.txt"; fi',
  'done',
  'echo "done: $ok copied, $bad failed" >> "$dest/summary.txt"',
  '[ "$bad" -eq 0 ]', ''].join('\n');

// ------------------------------------------------------------------ locks follow the ladder
console.log('\nLocks');
{
  const st = (await c.get('/state')).json;
  const mine = (st.extra || []).filter((v) => ['E01', 'E02', 'E04', 'E06'].includes(v.id));   // later batches add their own missions to the same list
  check('four practical missions are listed, all locked on a fresh game, each saying when it opens',
    mine.length === 4 && mine.every((v) => v.state === 'locked' && /Opens when you finish Level \d+/.test(v.unlockNote || '')), JSON.stringify(mine));
  const r = await c.get('/levels/E01');
  check('a locked practical mission is refused with the reason', r.status === 403 && /Level 8/.test(r.json?.message || ''), JSON.stringify(r.json));
  const ws = await tryUpgrade({ origin: ORIGIN, cookie: c.cookie, path: '/ws/terminal?level=E01&role=target' });
  check('a locked practical mission has no terminal (the WebSocket upgrade is refused with 403)', ws === 403, String(ws));
  const un = await c.get('/levels/E03');
  check('a mission that is not built yet is reported honestly', [404, 409].includes(un.status) && !/ex03/.test(JSON.stringify(un.json)), `${un.status} ${JSON.stringify(un.json)}`);
}

/** Facts true of every practical mission's terminal. */
async function commonFacts(t, id, n2) {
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
  check(`${id}: sudo does not give ${me} root (no command outside the checker is allowed)`, !/root|uid=0|:\$/.test(S(sudoAll).replace(/not allowed|password is required/g, '')) && /password is required|not allowed/.test(S(sudoAll)), S(sudoAll));
  const other = await t.sh('sudo -n -u rung01 id 2>&1 | head -2');
  check(`${id}: ${me} cannot act as a ladder user either`, !/uid=11001/.test(S(other)) && /password is required|not allowed/.test(S(other)), S(other));
  const mine = await t.sh('ls -l /usr/local/bin/mission-check; ls /opt/ladder 2>&1 | head -1; sudo -n -l 2>&1 | grep -c "verify_run.py"');
  check(`${id}: the checker program is root-owned and not writable by ${me}; the folder with the checking code cannot be entered`,
    /^-rwxr-xr-x \d+ root root /.test(S(mine).split('\n')[0]) && /Permission denied/.test(S(mine)), S(mine));
  const hits = await readableCopies(t, answerOf(id));
  check(`${id}: the mission's confirmation code is in no file ${me} can read (${hits.join(', ') || 'none'})`, hits.length === 0, JSON.stringify(hits));
  const first = await mc(t);
  check(`${id}: mission-check before any work: refuses, shows NOT YET items, prints no code`, notYet(first, /NOT YET/), first.text.slice(0, 400));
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

// ================================================================== E01 streams
await fastForward(c, 9);
{
  console.log('\nE01 streams and command flow');
  const v = await extra('E01');
  check('E01 opens after Level 8; E04 and E06 are still locked, E02 (Level 5) is open',
    v?.state === 'available' && (await extra('E02')).state === 'available' && (await extra('E04')).state === 'locked' && (await extra('E06')).state === 'locked');
  const t = await sideTerm(c, 'E01');
  try {
    await commonFacts(t, 'E01', '01');
    const q = S(await t.sh('cat QUESTION.txt'));
    check('E01: the question names the files and the checker', /pipeline\.sh/.test(q) && /mission-check/.test(q) && /pharmacy\.txt/.test(q), q.slice(0, 200));
    const feedStat = await t.sh('wc -l < visits.log; stat -c "%U %a" visits.log bin/feed-reader');
    check('E01: the feed has 64 lines; feed-reader is root-owned and executable', /^64/.test(S(feedStat).trim()) && /root 755/.test(S(feedStat)), S(feedStat));
    const alone = await t.sh('bin/feed-reader visits.log > /tmp/e01.out 2> /tmp/e01.err; echo "rc=$? out=$(wc -l < /tmp/e01.out) err=$(wc -l < /tmp/e01.err)"');
    check('E01: feed-reader splits its two streams (57 good lines on stdout, 7 complaints on stderr, status 3)', /rc=3 out=57 err=7/.test(S(alone)), S(alone));
    const decoy = await t.sh('grep -c "pharmacy" visits.log; grep -ci " PHARMACY " visits.log');
    check('E01: look-alike material exists (lower-case "pharmacy" appears in item names or damaged lines)', Number(S(decoy).trim().split('\n')[0]) >= 1, S(decoy));
    await t.sh('rm -f /tmp/e01.out /tmp/e01.err');

    // near miss 1: filter the raw feed, never use the reader
    await put(t, '~/out/pipeline.sh', '#!/bin/bash\ngrep " PHARMACY " "$1" | sort > "$2/pharmacy.txt"\n"$HOME/bin/feed-reader" "$1" 2> "$2/errors.txt" > /dev/null\n');
    await t.sh('bash ~/out/pipeline.sh ~/visits.log ~/out; printf "%s\\n" "read the feed" "keep PHARMACY lines" "sort them" > ~/out/stages.txt');
    let r = await mc(t);
    check('E01 near miss: filtering the raw feed lets damaged PHARMACY lines through, so it is refused and prints no code', notYet(r, /NOT YET\s+out\/pharmacy\.txt/), r.text.slice(0, 500));
    // near miss 2: complaints sent into the pipe
    await put(t, '~/out/pipeline.sh', '#!/bin/bash\n"$HOME/bin/feed-reader" "$1" 2>&1 | grep -E " PHARMACY |feed-reader" | sort > "$2/pharmacy.txt"\n"$HOME/bin/feed-reader" "$1" 2> "$2/errors.txt" > /dev/null\n');
    await t.sh('bash ~/out/pipeline.sh ~/visits.log ~/out');
    r = await mc(t);
    check('E01 near miss: sending the complaints down the pipe (2>&1) puts them in pharmacy.txt, so it is refused', notYet(r, /NOT YET\s+out\/pharmacy\.txt/), r.text.slice(0, 500));
    // near miss 3: right on the real feed, wrong on an unseen feed (hard-coded to this input)
    await put(t, '~/out/pipeline.sh', '#!/bin/bash\ncp ~/out/pharmacy.txt "$2/pharmacy.txt" 2>/dev/null; "$HOME/bin/feed-reader" "$HOME/visits.log" 2> "$2/errors.txt" | grep " PHARMACY " | sort > ~/out/pharmacy.txt\n');
    await t.sh('bash ~/out/pipeline.sh ~/visits.log ~/out');
    r = await mc(t);
    check('E01 near miss: a script that only works for this one file is refused (the checker runs it on an unseen feed)', notYet(r, /NOT YET\s+the script also gives the right pharmacy\.txt on a feed it has never seen/), r.text.slice(0, 600));

    // the real solution, but with too little explanation first
    await put(t, '~/out/pipeline.sh', '#!/bin/bash\n"$HOME/bin/feed-reader" "$1" 2> "$2/errors.txt" | grep \' PHARMACY \' | sort > "$2/pharmacy.txt"\n');
    await t.sh('bash ~/out/pipeline.sh ~/visits.log ~/out; echo "just one line about the pipeline" > ~/out/stages.txt');
    r = await mc(t);
    check('E01: files right, script right, but one explanation line for three stages: still refused, and the output says it only counts lines', notYet(r, /NOT YET\s+out\/stages\.txt[\s\S]*only counts/) && /ok\s+out\/pharmacy\.txt/.test(r.text) && /ok\s+the script also gives the right/.test(r.text), r.text.slice(0, 700));
    await t.sh('printf "%s\\n" "feed-reader: prints good lines, complaints go to errors.txt" "grep: keeps the whole word PHARMACY between spaces" "sort: puts the survivors in order" > ~/out/stages.txt');
    // damaging the input is caught, and a reset brings it back
    await t.sh('cp ~/visits.log /tmp/visits.keep; tac ~/visits.log > /tmp/s.tmp; cat /tmp/s.tmp > ~/visits.log');
    r = await mc(t);
    check('E01: changing visits.log is caught ("the input is preserved") even though the outputs would still look right', notYet(r, /NOT YET\s+visits\.log is exactly as it was handed out/), r.text.slice(0, 400));
    await t.sh('cp /tmp/visits.keep ~/visits.log; rm -f /tmp/s.tmp /tmp/visits.keep');
    r = await mc(t);
    await finishMission(t, 'E01', r);
    check('E01: the checker changed none of the learner\'s files (the script is still what was written)', S(await t.sh('grep -c "PHARMACY" ~/out/pipeline.sh')).trim() === '1');
    await verifyMistakes(t, 'E01'); await verifyDocs(t, 'E01');
    const sudoCheck = await t.sh('mission-check >/dev/null 2>&1; echo $?');
    check('E01: running mission-check again after completion still works and still passes', S(sudoCheck).trim() === '0');
  } finally { await t.close(); }
  const other = await sideTerm(c, 'E02');
  try {
    const x = await other.sh('sudo -n -u ph_amira id 2>&1 | head -2');
    check('E02 account: sudo as the fictional staff is not allowed (only E03 and E04 have that rule)', /password is required|not allowed/.test(S(x)) && !/uid=116/.test(S(x)), S(x));
    const peek = await other.sh('cat /home/ex01/visits.log 2>&1 | head -1');
    check('E02 account cannot read E01\'s files', /Permission denied/.test(S(peek)), S(peek));
  } finally { await other.close(); }
}

// ================================================================== E02 file names
{
  console.log('\nE02 arguments and file names');
  const t = await sideTerm(c, 'E02');
  try {
    await commonFacts(t, 'E02', '02');
    const ls = await t.sh('ls -A1 inbox | wc -l; ls -A1 approved | wc -l');
    check('E02: 16 documents in the inbox, none approved yet', S(ls).trim().split('\n').map((x) => x.trim()).join() === '16,0', S(ls));
    const names = await t.sh('ls -A1 inbox | tr "\\n" "|"');
    check('E02: awkward names really exist (leading dash, space, star, brackets, dollar, semicolon)', /-draft notes\.txt/.test(S(names)) && /\*\.txt/.test(S(names)) && /\[urgent\]\.txt/.test(S(names)) && /a;b\.txt/.test(S(names)) && /weekly \$summary\.txt/.test(S(names)), S(names));
    // the careless attempts do harm, and the checker sees only the end state
    const bad1 = await t.sh('(cd ~/inbox && ls -l Report March.txt 2>&1 | head -2)');
    check('E02 mistake: an unquoted name with a space is two names', /cannot access 'Report'/.test(S(bad1)), S(bad1));
    // the classic wildcard on names: it matches 15 of the 16 names (everything ending in .txt), look-alikes included, and not "-n"
    const wild = await t.sh('(cd ~/inbox && printf "%s\\n" *.txt | wc -l; ls -A | wc -l)');
    check('E02 mistake: a glob on names (*.txt) selects 15 of 16 documents, look-alikes included, and misses the one called -n', S(wild).trim().split('\n').map((x) => x.trim()).join() === '15,16', S(wild));
    let r;
    // near miss: only the approved ones moved, rejected ones forgotten
    await t.sh("cd ~/inbox && find . -maxdepth 1 -type f -exec grep -q '^status: approved' {} \\; -exec mv -t ../approved -- {} +");
    r = await mc(t);
    check('E02 near miss: approved documents moved but rejected ones still in the inbox: refused, no code', notYet(r, /NOT YET\s+~\/inbox holds exactly the pending/), r.text.slice(0, 500));
    // near miss: over-deleting (everything that is not approved, pending included)
    await t.sh('rm -rf /tmp/e02y && mkdir /tmp/e02y && cp -a ~/inbox /tmp/e02y/inbox && cp -a ~/approved /tmp/e02y/approved');
    await t.sh("cd ~/inbox && find . -maxdepth 1 -type f -exec grep -q '^status: rejected' {} \\; -exec rm -- {} +; find . -maxdepth 1 -type f -exec grep -q '^status: pending' {} \\; -exec rm -- {} +");
    r = await mc(t);
    check('E02 near miss: deleting pending documents as well is refused (nothing pending may be lost)', notYet(r, /NOT YET\s+~\/inbox holds exactly the pending/), r.text.slice(0, 500));
    // put back what was deleted (the learner has the original files in /tmp/e02y only because this test copied them)
    await t.sh('cp -a /tmp/e02y/inbox/. ~/inbox/ && rm -rf /tmp/e02y');
    // edit a kept document: content check
    await t.sh("cd ~/inbox && find . -maxdepth 1 -type f -exec grep -q '^status: rejected' {} \\; -exec rm -- {} +");
    await t.sh('f=$(ls -A ~/inbox | head -1); echo extra >> ~/inbox/"$f"');
    r = await mc(t);
    check('E02: changing the content of a kept document is caught', notYet(r, /NOT YET\s+every document kept still has its original content/), r.text.slice(0, 500));
    await t.sh('f=$(ls -A ~/inbox | head -1); sed -i "\\$d" ~/inbox/"$f"');
    r = await mc(t);
    await finishMission(t, 'E02', r);
    const left = await t.sh('ls -A1 ~/inbox | wc -l; ls -A1 ~/approved | wc -l');
    check('E02: end state is what the question asked (pending left, approved moved)', /^\d+\s*\n\s*\d+$/.test(S(left).trim()), S(left));
    await verifyMistakes(t, 'E02'); await verifyDocs(t, 'E02');
    // the retry gives the whole inbox back
    await t.close();
    const rs = await c.post('/levels/E02/reset', { confirm: true });
    check('E02: "Reset this level" recreates the inbox with all 16 documents', rs.json?.ok === true, JSON.stringify(rs.json));
  } finally { await t.close().catch(() => {}); }
  const t2 = await sideTerm(c, 'E02');
  try {
    const ls = await t2.sh('ls -A1 ~/inbox | wc -l; ls -A1 ~/approved | wc -l');
    check('E02: after the reset the inbox is full again and approved is empty', S(ls).trim().split('\n').map((x) => x.trim()).join() === '16,0', S(ls));
    const again = await mc(t2);
    check('E02: the checker refuses the reset state again, with no code', notYet(again, /NOT YET/), again.text.slice(0, 200));
  } finally { await t2.close(); }
}

// ================================================================== E04 ACLs
await fastForward(c, 20);
{
  console.log('\nE04 ACL diagnosis');
  check('E04 opens after Level 19', (await extra('E04'))?.state === 'available');
  const t = await sideTerm(c, 'E04');
  const FILE = '/srv/clinic/e04/dispensing/log.csv'; const TOP = '/srv/clinic/e04'; const DIR = '/srv/clinic/e04/dispensing';
  /** Can `who` read / write the log? (through the allowed sudo rule, as the question says) */
  const can = async (who, op) => (await t.sh(op === 'r' ? `sudo -n -u ${who} cat ${FILE} >/dev/null 2>&1` : `sudo -n -u ${who} touch ${FILE} >/dev/null 2>&1`)).status === 0;
  const matrix = async () => ({ aR: await can('ph_amira', 'r'), aW: await can('ph_amira', 'w'), bR: await can('ph_boris', 'r'), bW: await can('ph_boris', 'w'),
    dR: await can('nu_dalia', 'r'), dW: await can('nu_dalia', 'w'), gR: await can('hd_goran', 'r'), gW: await can('hd_goran', 'w') });
  const GOOD = { aR: true, aW: true, bR: true, bW: false, dR: false, dW: false, gR: false, gW: false };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  try {
    await commonFacts(t, 'E04', '04');
    const own = await t.sh(`stat -c "%U:%G %a" ${TOP} ${DIR} ${FILE}`);
    check('E04: the learner owns the folders and the log', S(own).trim().split('\n').every((l) => /^ex04:ex04 /.test(l.trim())), S(own));
    const idr = await t.sh('sudo -n -u ph_amira id -un; sudo -n -u ph_boris id -un; sudo -n -u nu_dalia id -un; sudo -n -u hd_goran id -un');
    check('E04: the learner can act as the four people to test access (id works as each of them)', S(idr).trim().split('\n').map((x) => x.trim()).join() === 'ph_amira,ph_boris,nu_dalia,hd_goran', S(idr));
    const shell = await t.sh('sudo -n -u ph_amira /bin/bash -c id 2>&1 | head -1; sudo -n -u ph_amira /bin/sh -c id 2>&1 | head -1; sudo -n -u ph_amira rm -f ' + FILE + ' 2>&1 | head -1; ls ' + FILE);
    check('E04: no shell, rm or other write-capable command can be run as the staff (only id, ls, cat, test, touch, tee)', !/uid=116/.test(S(shell)) && /password is required|not allowed/.test(S(shell)) && S(shell).includes('log.csv'), S(shell));
    const asDalia = await t.sh('sudo -n -u nu_dalia id -un; sudo -n -u nu_dalia ls /home/ex04 2>&1 | head -1');
    check('E04: acting as a person gives that person\'s access, not the learner\'s (nu_dalia cannot list the learner\'s home)', /nu_dalia/.test(S(asDalia)) && /Permission denied/.test(S(asDalia)), S(asDalia));

    // warm-up: the scratch folder lets the learner see an ACL work, fail on traversal, and be taken back
    await t.sh('setfacl -m u:ph_amira:r /srv/clinic/e04w/scratch.txt');
    const w1 = await t.sh('sudo -n -u ph_amira cat /srv/clinic/e04w/scratch.txt 2>&1 | head -1');
    check('E04 warm-up: an entry on the file alone is not enough while the folder cannot be searched', /Permission denied/.test(S(w1)), S(w1));
    await t.sh('setfacl -m u:ph_amira:x /srv/clinic/e04w');
    const w2 = await t.sh('sudo -n -u ph_amira cat /srv/clinic/e04w/scratch.txt 2>&1 | head -1');
    check('E04 warm-up: after x on the folder, she can read it', /practice file/.test(S(w2)), S(w2));
    await t.sh('setfacl -b /srv/clinic/e04w /srv/clinic/e04w/scratch.txt');
    const w3 = await t.sh('sudo -n -u ph_amira cat /srv/clinic/e04w/scratch.txt 2>&1 | head -1; getfacl -c /srv/clinic/e04w/scratch.txt | grep -c "^user:ph_"');
    check('E04 warm-up: setfacl -b takes every extra entry back', /Permission denied/.test(S(w3)) && /\n?0\s*$/.test(S(w3)), S(w3));

    // diagnose the variant this instance really has, from the people's outcomes alone
    const start = await matrix();
    check('E04: one of the three faults is present (at least one of the four people behaves wrongly)', !same(start, GOOD), JSON.stringify(start));
    let r = await mc(t);
    check('E04: the checker refuses the faulty start, prints which people are wrong, and no code', notYet(r, /NOT YET/), r.text.slice(0, 500));

    // 1. the wrong repair: open it to everyone
    await t.sh(`chmod 777 ${TOP} ${DIR}; chmod 666 ${FILE}`);
    const open = await matrix();
    r = await mc(t);
    check('E04 near miss: chmod 777/666 makes people succeed but opens it to everyone, so it is refused', notYet(r, /NOT YET\s+nothing was opened to everyone/), r.text.slice(0, 600));
    check('E04 near miss: and the colleagues who must have no access can now get in (why it is wrong)', open.dR === true || open.gR === true, JSON.stringify(open));

    // build each of the three faults by hand, as the owner, and repair only the smallest thing
    const base = [`setfacl -b ${TOP} ${DIR} ${FILE}`, `chmod 750 ${TOP} ${DIR}`, `chmod 660 ${FILE}`,
      `setfacl -m u:ph_amira:x,u:ph_boris:x ${TOP} ${DIR}`];
    // fault A: the mask cuts the entry down
    await t.sh([...base, `setfacl -m u:ph_amira:rw,u:ph_boris:r,m::r ${FILE}`].join(' && '));
    let m = await matrix();
    check('E04 fault "mask": amira can read but not write although her entry says rw (the effective rights are cut by the mask)', m.aR && !m.aW && m.bR && !m.bW && !m.dR && !m.gR, JSON.stringify(m));
    const gf = await t.sh(`getfacl -c ${FILE}`);
    check('E04 fault "mask": getfacl shows #effective:r-- next to her rw- entry', /user:ph_amira:rw-\s+#effective:r--/.test(S(gf)), S(gf));
    r = await mc(t);
    check('E04 fault "mask": refused (amira cannot write), no code', notYet(r, /NOT YET\s+ph_amira can write to the log/), r.text.slice(0, 500));
    await t.sh(`setfacl -m m::rw ${FILE}`);
    m = await matrix();
    check('E04 fault "mask" repaired by setting the mask only: all four people behave as required', same(m, GOOD), JSON.stringify(m));
    // fault B: she cannot walk to the file
    await t.sh([...base, `setfacl -x u:ph_amira ${DIR}`, `setfacl -m u:ph_amira:rw,u:ph_boris:r ${FILE}`].join(' && '));
    m = await matrix();
    check('E04 fault "traversal": amira cannot even read (no x on the folder), the others are right', !m.aR && !m.aW && m.bR && !m.bW && !m.dR && !m.gR, JSON.stringify(m));
    const nm = await t.sh(`namei -l ${FILE}`);
    check('E04 fault "traversal": namei -l shows the folder on the path', /dispensing/.test(S(nm)), S(nm));
    r = await mc(t);
    check('E04 fault "traversal": refused, no code', notYet(r, /NOT YET\s+ph_amira can read the log/), r.text.slice(0, 500));
    await t.sh(`setfacl -m u:ph_amira:x ${DIR}`);
    m = await matrix();
    check('E04 fault "traversal" repaired by one entry on the folder', same(m, GOOD), JSON.stringify(m));
    // fault C: the right access went to the wrong person
    await t.sh([...base, `setfacl -m u:nu_dalia:x ${TOP} ${DIR}`, `setfacl -m u:nu_dalia:rw,u:ph_boris:r ${FILE}`].join(' && '));
    m = await matrix();
    check('E04 fault "wrong person": the nurse can read and write, amira cannot', m.dR && m.dW && !m.aR && !m.aW, JSON.stringify(m));
    r = await mc(t);
    check('E04 fault "wrong person": refused, no code', notYet(r, /NOT YET/), r.text.slice(0, 500));
    // an over-broad repair: also give amira access but leave the nurse in
    await t.sh(`setfacl -m u:ph_amira:rw ${FILE}`);
    r = await mc(t);
    check('E04 near miss: giving amira access but leaving the nurse\'s entry is refused (she must lose access)', notYet(r, /NOT YET\s+nu_dalia has no access|NOT YET\s+the file's ACL names nobody/), r.text.slice(0, 600));
    await t.sh(`setfacl -x u:nu_dalia ${TOP} ${DIR} ${FILE}`);
    m = await matrix();
    check('E04 fault "wrong person" repaired: removing her entries and giving amira rw', same(m, GOOD), JSON.stringify(m));
    r = await mc(t);
    check('E04: after the three repairs the checker accepts (the earlier fault states are gone)', r.status === 0 && r.code === answerOf('E04'), r.text.slice(-400));
    await finishMission(t, 'E04', r);
    await verifyMistakes(t, 'E04'); await verifyDocs(t, 'E04');
    // a final sanity check of the end state through the people
    const end = await matrix();
    check('E04: the end state still behaves (amira rw, boris r, the others nothing)', same(end, GOOD), JSON.stringify(end));
  } finally { await t.close(); }
}

// ================================================================== E06 reliable scripting
await fastForward(c, 24);
{
  console.log('\nE06 reliable scripting');
  check('E06 opens after Level 23', (await extra('E06'))?.state === 'available');
  const t = await sideTerm(c, 'E06');
  const GOOD = GOOD_E06;
  try {
    await commonFacts(t, 'E06', '06');
    const orig = await t.sh('cd ~ && rm -rf /tmp/e06a && bash bin/backup-notes.sh notes /tmp/e06a 2>&1 | head -4; echo "rc=$?"; ls /tmp/e06a 2>&1 | head -5; rm -rf /tmp/e06a');
    check('E06: the faulty original really breaks on the note called "ward round.txt" (word splitting)', /No such file or directory/.test(S(orig)), S(orig));
    const rc0 = await t.sh('bash ~/bin/backup-notes.sh /nonexistent /tmp/e06b >/dev/null 2>&1; echo "rc=$?"; test -d /tmp/e06b && echo CREATED; rm -rf /tmp/e06b');
    check('E06: the faulty original exits 0 on a missing source and still creates the destination (the faults the rules name)', /rc=0/.test(S(rc0)) && /CREATED/.test(S(rc0)), S(rc0));
    let r = await mc(t);
    check('E06: the checker refuses the original script, names failing rules, no code', notYet(r, /NOT YET\s+every file is copied/), r.text.slice(0, 500));
    await verifyMistakes(t, 'E06');           // the debrief's mistakes describe the faulty original, so they are run before it is repaired

    // near misses, each one rule short
    const variants = [
      ['summary is appended to instead of rewritten', GOOD.replace(': > "$dest/summary.txt"', ': >> "$dest/summary.txt"'), /NOT YET\s+running it twice/],
      ['exit status is always 0', GOOD.replace('[ "$bad" -eq 0 ]', 'exit 0'), /NOT YET\s+(and the run exits with status 1|an unreadable file)/],
      ['the file name is not quoted in the copy (names with spaces split)', GOOD.replace('cp -- "$f"', 'cp -- $f'), /NOT YET\s+every file is copied/],
      ['the destination is created before the source is checked', GOOD.replace('[ -d "$src" ] || { echo "backup-notes.sh: $src is not a directory" >&2; exit 1; }\nmkdir -p -- "$dest" || exit 1', 'mkdir -p -- "$dest"\n[ -d "$src" ] || { echo "backup-notes.sh: $src is not a directory" >&2; exit 1; }'), /NOT YET\s+a missing source/],
      ['a hidden file is skipped (no dotglob)', GOOD.replace('shopt -s nullglob dotglob', 'shopt -s nullglob'), /NOT YET\s+every file is copied/],
      ['usage exit status is 1 instead of 2', GOOD.replace('exit 2; }', 'exit 1; }'), /NOT YET\s+the wrong number of arguments/],
      ['the run stops at the first failed copy (set -e style)', GOOD.replace('  else bad=$((bad+1)); echo "failed: $n" >> "$dest/summary.txt"; fi', '  else echo "failed: $n" >> "$dest/summary.txt"; exit 1; fi'), /NOT YET\s+an unreadable file/],
    ];
    for (const [what, script, re] of variants) {
      check(`E06 near miss prepared (${what}) differs from the good script`, script !== GOOD);
      await put(t, '~/bin/backup-notes.sh', script);
      r = await mc(t);
      check(`E06 near miss: ${what}: refused, no code`, notYet(r, re), r.text.slice(0, 600));
    }
    await put(t, '~/bin/backup-notes.sh', GOOD);
    const mine = await t.sh('cd ~ && rm -rf /tmp/e06c && bash bin/backup-notes.sh notes /tmp/e06c; echo "rc=$?"; cat /tmp/e06c/summary.txt; ls -A /tmp/e06c; rm -rf /tmp/e06c');
    check('E06: the good script handles the "ward round.txt" and "stock order March.txt" notes with spaces', /rc=0/.test(S(mine)) && /copied: ward round\.txt/.test(S(mine)) && /done: 3 copied, 0 failed/.test(S(mine)), S(mine));
    r = await mc(t);
    await finishMission(t, 'E06', r);
    await verifyDocs(t, 'E06');
    const left = await t.sh('ls /var/tmp | grep -c "^check-" ; true');
    check('E06: the checker leaves none of its scratch folders behind', S(left).trim().split('\n')[0].trim() === '0', S(left));
  } finally { await t.close(); }
}

// ================================================================== fresh instances: every mission is solvable again, with new data and a new code
const E01_SCRIPT = '#!/bin/bash\n"$HOME/bin/feed-reader" "$1" 2> "$2/errors.txt" | grep \' PHARMACY \' | sort > "$2/pharmacy.txt"\n';
const SOLVERS = {
  E01: async (t) => {
    await put(t, '~/out/pipeline.sh', E01_SCRIPT);
    await t.sh('bash ~/out/pipeline.sh ~/visits.log ~/out; printf "%s\\n" "feed-reader: prints good lines, complaints go to errors.txt" "grep: keeps the whole word PHARMACY between spaces" "sort: puts the survivors in order" > ~/out/stages.txt');
    return { r: await mc(t), sig: S(await t.sh('md5sum < ~/visits.log')).trim() };
  },
  E02: async (t) => {
    await t.sh("cd ~/inbox && find . -maxdepth 1 -type f -exec grep -q '^status: approved' {} \\; -exec mv -t ../approved -- {} +");
    await t.sh("cd ~/inbox && find . -maxdepth 1 -type f -exec grep -q '^status: rejected' {} \\; -exec rm -- {} +");
    return { r: await mc(t), sig: S(await t.sh('cd ~ && ls -A1 approved | md5sum')).trim() };
  },
  E04: async (t) => {
    const F = '/srv/clinic/e04/dispensing/log.csv', TOP = '/srv/clinic/e04', DIR = '/srv/clinic/e04/dispensing';
    const ok = async (who, op) => (await t.sh(op === 'r' ? `sudo -n -u ${who} cat ${F} >/dev/null 2>&1` : `sudo -n -u ${who} touch ${F} >/dev/null 2>&1`)).status === 0;
    const aR = await ok('ph_amira', 'r'), aW = await ok('ph_amira', 'w'), dR = await ok('nu_dalia', 'r');
    const variant = dR ? 'wrong-person' : (aR && !aW) ? 'mask' : (!aR && !aW) ? 'traversal' : 'unknown';
    if (variant === 'mask') await t.sh(`setfacl -m m::rw ${F}`);
    else if (variant === 'traversal') await t.sh(`setfacl -m u:ph_amira:x ${TOP} ${DIR}`);
    else if (variant === 'wrong-person') await t.sh(`setfacl -x u:nu_dalia ${TOP} ${DIR} ${F}; setfacl -m u:ph_amira:rw ${F}`);
    return { r: await mc(t), sig: variant };
  },
  E06: async (t) => { await put(t, '~/bin/backup-notes.sh', GOOD_E06); return { r: await mc(t), sig: 'script' }; },
};
{
  console.log('\nFresh instances (reset-all, then each mission again)');
  const seen = { E01: new Set(), E02: new Set() };
  const prev = Object.fromEntries(['E01', 'E02', 'E04', 'E06'].map((id) => [id, answerOf(id)]));
  const variants = [];
  for (let rep = 1; rep <= 4; rep++) {
    const rs = await c.post('/reset-all', { confirm: 'RESET ALL PROGRESS' });
    check(`replay ${rep}: reset-all accepted`, rs.json?.ok === true, JSON.stringify(rs.json));
    await sleep(6000);
    await fastForward(c, 24);
    for (const id of ['E01', 'E02', 'E04', 'E06']) {
      const t = await sideTerm(c, id);
      try {
        const nowAnswer = answerOf(id);
        check(`replay ${rep}: ${id} has a new code on the new instance`, nowAnswer !== prev[id]);
        const { r, sig } = await SOLVERS[id](t);
        check(`replay ${rep}: ${id} is solvable on the fresh instance and the checker prints its code`, r.status === 0 && r.code === nowAnswer, r.text.slice(-300));
        const old = await c.post(`/levels/${id}/submit`, { flag: prev[id] });
        const now = await c.post(`/levels/${id}/submit`, { flag: r.code });
        check(`replay ${rep}: ${id}: the previous instance's code is refused, the new one accepted`, old.json?.correct === false && now.json?.correct === true, JSON.stringify([old.json?.correct, now.json?.correct]));
        if (seen[id]) seen[id].add(sig);
        if (id === 'E04') variants.push(sig);
        prev[id] = nowAnswer;
      } finally { await t.close(); }
    }
  }
  check(`the data really changes between instances (E01 feeds: ${seen.E01.size} different in 4 runs)`, seen.E01.size === 4, JSON.stringify([...seen.E01]));
  check(`E02 statuses change between instances (${seen.E02.size} different in 4 runs)`, seen.E02.size >= 3, JSON.stringify([...seen.E02]));
  check(`every provisioned E04 fault was one of the three planned ones (${variants.join(', ')})`, variants.every((v) => ['mask', 'traversal', 'wrong-person'].includes(v)), variants.join());
  console.log(`  (E04 variants seen across 4 fresh instances: ${variants.join(', ')})`);
}

// ================================================================== across missions
{
  console.log('\nAcross the four missions');
  const st = (await c.get('/state')).json;
  const four = st.extra.filter((v) => ['E01', 'E02', 'E04', 'E06'].includes(v.id));
  check('all four practical missions show completed in the overview', four.length === 4 && four.every((v) => v.completed === true), JSON.stringify(st.extra.map((v) => [v.id, v.state])));
  const rec = (await c.get('/record')).json.levels.map((l) => l.id);
  check('the record lists them under their own ids', ['E01', 'E02', 'E04', 'E06'].every((id) => rec.includes(id)), rec.join());
  const hint = await c.post('/levels/E04/hint', {});
  check('E04: a hint can be shown after completion, with the hint count recorded', !!hint.json?.text, JSON.stringify(hint.json));
  const stray = await c.post('/levels/E04/new-seed', { confirm: true });
  check('a practical mission has no "new data" (it is not a variation)', stray.status === 409, JSON.stringify(stray.json));
  const h = await c.get('/levels/E01/health');
  const hs = JSON.stringify(h.json);
  check(`E01 health check: reports a verdict (${h.json?.verdict}) and reveals no code`, !!h.json?.verdict && !hs.includes(answerOf('E01')), hs.slice(0, 300));
}

finish('t21_extra_batch1');
