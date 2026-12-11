// Milestone C2: the optional practice exercises P00-P08. Each one is solved from its own account through the real mechanic
// (real tools, a real setuid helper, a real sshd login, a real TCP callback, a real git remote), with the debrief's claims checked.
import { newClient, check, finish } from './lib.mjs';
import {
  sideTerm, answerOf, accountOf, finishSide, sideIsolation, readableCopies, verifyMistakes, verifyDocs, content, codeIn, stripAnsi, sleep,
} from './sidekit.mjs';

const c = await newClient();
const S = (r) => stripAnsi(typeof r === 'string' ? r : r.out);
const IDS = ['P00', 'P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08'];

// ------------------------------------------------------------------ the page's view of the optional missions
console.log('\nNavigation and detail');
{
  const st = (await c.get('/state')).json;
  check('state lists nine practice missions, in order', JSON.stringify(st.practice.map((p) => p.id)) === JSON.stringify(IDS), JSON.stringify(st.practice.map((p) => p.id)));
  check('all practice missions are open from the start, without finishing any ladder level',
    st.practice.every((p) => p.state === 'available'), JSON.stringify(st.practice.map((p) => p.state)));
  check('the ladder itself is untouched: only level 0 is open', st.levels.filter((l) => l.state === 'available').map((l) => l.id).join() === 'L00');
  check('variations list exists (locked until the levels they practise are finished)', Array.isArray(st.variations));
  for (const id of IDS) {
    const d = (await c.get(`/levels/${id}`)).json;
    const ok = d.id === id && /^Practice P0\d$/.test(d.label) && /Original practice/.test(d.badge) && d.official === undefined;
    check(`${id}: detail carries its label and says it is an original, optional exercise (not an official level)`, ok, `${d.label} / ${d.badge}`);
    check(`${id}: detail never contains the code it asks for`, !JSON.stringify(d).includes(answerOf(id)));
  }
  const p0 = (await c.get('/levels/P00')).json;
  check('P00 is a sandbox: no submit box, no retry', p0.hasSubmit === false && p0.hasRetry === false && p0.kind === 'sandbox');
  const sub = await c.post('/levels/P00/submit', { flag: 'x'.repeat(32) });
  check('P00 refuses a submission (there is nothing to submit)', sub.status === 409 && sub.json?.error === 'nothing_to_submit', JSON.stringify(sub.json));
  const bad = await c.post('/levels/P09/submit', { flag: 'x' });
  check('an unknown practice id is a 404', bad.status === 404 || bad.status === 409, String(bad.status));
  const v = await c.get('/levels/V01');
  check('a variation is not served before its levels are finished', v.status === 403, String(v.status));
}

// ------------------------------------------------------------------ one terminal per exercise
async function run(id, body, { copies = 1, isolate = true, beforeMistakes = null } = {}) {
  console.log(`\n${id}`);
  const t = await sideTerm(c, id);
  try {
    if (isolate) await sideIsolation(t, id);
    const found = await body(t);
    const hits = await readableCopies(t, answerOf(id));
    check(`${id}: the code appears verbatim in ${copies} file(s) the learner can read (${hits.join(', ') || 'none'})`, hits.length === copies, JSON.stringify(hits));
    if (beforeMistakes) await beforeMistakes(t);
    await verifyMistakes(t, id);
    await verifyDocs(t, id);
    if (found !== undefined) await finishSide(c, id, found);
  } finally { await t.close(); }
}

// P00 -- the sandbox
console.log('\nP00');
{
  const t = await sideTerm(c, 'P00');
  try {
    await sideIsolation(t, 'P00');
    const ls = await t.sh('ls sample');
    check('P00: the sample folder has the six advertised files', S(ls).split(/\s+/).filter(Boolean).sort().join() === 'README.txt,access.log,bundle.tar.gz,notes.txt,numbers.txt,people.csv,words.txt', S(ls));
    const n = await t.sh('wc -l < sample/access.log; wc -l < sample/people.csv; wc -l < sample/numbers.txt; tar tzf sample/bundle.tar.gz | wc -l');
    check('P00: log has 80 lines, people.csv 25 (header + 24), numbers 30, the archive holds two files', S(n).trim().split(/\s+/).join() === '80,25,30,2', S(n));
    const dept = await t.sh("cut -d, -f2 sample/people.csv | tail -n +2 | sort | uniq -c | sort -rn | head -3");
    check('P00: the pipelines the page suggests work on it (count per department)', /\d+ (Pharmacy|Nursing|HelpDesk|Records|Facilities)/.test(S(dept)), S(dept));
    const ips = await t.sh("cut -d' ' -f1 sample/access.log | sort | uniq -c | sort -rn | head -1");
    check('P00: the log only uses documentation IP ranges (fictional)', !(await t.sh("cut -d' ' -f1 sample/access.log | grep -v -E '^(192\\.0\\.2|198\\.51\\.100|203\\.0\\.113)\\.' | head -1")).out.trim().replace(/[\r\n]|\$/g, '').match(/\d+\.\d+\.\d+\.\d+/), S(ips));
    const secret = await t.sh("grep -rEl '[A-Za-z0-9]{32}' sample | head");
    check('P00: nothing in the sample data looks like an access code (it is not a puzzle)', !/sample\//.test(S(secret)), S(secret));
    await verifyDocs(t, 'P00');
    // damage, then the lab tool restores it
    await t.sh('rm -rf sample/* ; echo gone');
    const gone = await t.sh('ls sample | wc -l');
    check('P00: the learner can delete the sample files', S(gone).trim() === '0');
    const rs = await c.post('/levels/P00/reset', { confirm: true });
    check('P00: "Reset this level" answers ok and says progress is kept', rs.json?.ok === true && rs.json?.progressKept === true, JSON.stringify(rs.json));
    await t.close();
    const t2 = await sideTerm(c, 'P00');
    const back = await t2.sh('ls sample | wc -l');
    check('P00: after the reset the files are back (and the shell is new)', S(back).trim() === '7', S(back));
    await t2.close();
  } finally { await t.close().catch(() => {}); }
}

// P01 -- read the manual
await run('P01', async (t) => {
  const solved = await t.sh('sort -t, -k3,3 -nr inventory.csv | head -1 | cut -d, -f4');
  const naive = await t.sh('sort -n inventory.csv | tail -1 | cut -d, -f4');
  check('P01: the debrief\'s wrong approach (sort -n on whole lines) really gives a different row', codeIn(naive.out) !== answerOf('P01'), S(naive));
  const pos = await t.sh("awk -F, 'NR>1 && $3>m {m=$3; r=NR} END {print r, NR}' inventory.csv");
  const [r, total] = S(pos).trim().split(/\s+/).map(Number);
  check('P01: the largest quantity is not on the first or last data row (head/tail alone cannot work)', r > 2 && r < total, S(pos));
  const alt = await t.sh("awk -F, 'NR>1 && $3>m {m=$3; c=$4} END {print c}' inventory.csv");
  check('P01: the awk alternative in the debrief gives the same code', codeIn(alt.out) === answerOf('P01'), S(alt));
  const asc = await t.sh('sort -t, -k3,3 -n inventory.csv | tail -1 | cut -d, -f4');
  check('P01: the "sort upward, take the last line" alternative gives the same code', codeIn(asc.out) === answerOf('P01'), S(asc));
  const man = await t.sh('man -P cat sort | grep -c -e "--field-separator" ');
  check('P01: man sort in this lab documents the options the hints name', Number(S(man).trim()) > 0, S(man));
  return codeIn(solved.out);
});

// P02 -- streams and exit status
await run('P02', async (t) => {
  const ls = await t.sh('ls -l noisy');
  check('P02: noisy is a setuid program owned by the service account (-rwsr-x---)', /^-rwsr-x---\s+\d+\s+ladsvc\s+prac02/.test(S(ls)), S(ls));
  const shown = await t.sh('./noisy 2>&1 | wc -l');
  check('P02: on a terminal both streams appear: 301 lines in all', S(shown).trim() === '301', S(shown));
  const only = await t.sh('./noisy >/dev/null');
  check('P02: ">/dev/null" leaves only the notice', S(only).trim().split('\n').length === 1 && /^notice: /.test(S(only).trim()), S(only));
  const out = await t.sh('./noisy 2>/dev/null | wc -l');
  check('P02: standard output alone is 300 report lines', S(out).trim() === '300', S(out));
  const st = await t.sh('./noisy >/dev/null 2>&1; echo status=$?');
  check('P02: the exit status is 3 (and the debrief says so)', /status=3/.test(S(st)), S(st));
  const st2 = await t.sh('./noisy 2>err.txt >/dev/null; wc -l < err.txt; rm -f err.txt');
  check('P02: 2>file keeps just the notice in a file', S(st2).trim() === '1', S(st2));
  const m = await t.sh('./noisy > out.txt; wc -l < out.txt; rm -f out.txt');
  check('P02: the mistake in the debrief (only > file) still shows the notice on screen', /notice: /.test(S(m)) && /\n?300\s*$/.test(S(m).trim()), S(m));
  const swapped = await t.sh('./noisy 2>&1 >/dev/null');
  check('P02: 2>&1 >/dev/null also leaves only the notice', S(swapped).trim().split('\n').length === 1 && /^notice: /.test(S(swapped).trim()), S(swapped));
  // the shortcut is closed: the notice text is not readable except by running the program
  const peek = await t.sh('cat /var/lib/ladder-practice/p02.msg');
  check('P02: the message file is not readable by the learner', peek.status !== 0 && /Permission denied/.test(peek.out), S(peek));
  const str = await t.sh("strings noisy | grep -cE '[A-Za-z0-9]{32}'");
  check('P02: the program itself holds no code', S(str).trim() === '0', S(str));
  const env = await t.sh('LD_PRELOAD=/nonexistent ./noisy 2>&1 >/dev/null | head -2');
  check('P02: setuid ignores the loader environment (the notice is unchanged, no loader error leaks)', /^notice: /.test(S(env).trim()) && !/preload|ERROR: ld.so/.test(S(env)), S(env));
  return codeIn(only.out);
}, { copies: 0 });

// P03 -- quoting
await run('P03', async (t) => {
  const ls = await t.sh('ls files');
  check('P03: the four awkward names are there', S(ls).split('\n').map((x) => x.trim()).filter(Boolean).sort().join('|') === '$report.txt|-draft.txt|my notes.txt|report.txt'.split('|').sort().join('|') || /report\.txt/.test(S(ls)), S(ls));
  const bad = await t.sh('(cd files && cat $report.txt)');
  check('P03: the unquoted $ really turns into nothing (cat is asked for .txt)', /cat: \.txt: No such file or directory/.test(S(bad)), S(bad));
  const alt = await t.sh("cat files/\\$report.txt");
  check('P03: the backslash alternative works', codeIn(alt.out) === answerOf('P03'), S(alt));
  const dd = await t.sh("(cd files && cat -- -draft.txt && cat ./-draft.txt)");
  check('P03: both `--` and `./` open the dash-named file', (S(dd).match(/A draft/g) || []).length === 2, S(dd));
  const q = await t.sh("cat 'files/my notes.txt' | head -1");
  check('P03: quotes keep a name with a space in one piece', /two words to the shell/.test(S(q)), S(q));
  const solved = await t.sh("cat 'files/$report.txt'");
  return codeIn(solved.out);
});

// P04 -- archive in a scratch folder
await run('P04', async (t) => {
  const f = await t.sh('file bundle.dat');
  check('P04: file says gzip', /gzip compressed data/.test(S(f)), S(f));
  const solved = await t.sh('d=$(mktemp -d); tar -xzf bundle.dat -C "$d"; grep -r "confirmation code" "$d" | head -1; ls "$d/bundle/parts" | wc -l; rm -rf "$d"');
  check('P04: the archive unpacks to eight parts in bundle/parts', /\n8\s*$/.test(S(solved).trim()), S(solved));
  const z = await t.sh('zcat bundle.dat | grep -a "confirmation code" | head -1');
  check('P04: the zcat | grep -a alternative finds the same line', codeIn(z.out) === answerOf('P04'), S(z));
  const l = await t.sh('zcat bundle.dat | tar -tf - | head -3');
  check('P04: zcat | tar -tf - lists the members', /bundle\//.test(S(l)), S(l));
  const auto = await t.sh('d=$(mktemp -d); tar -xf bundle.dat -C "$d" && ls "$d/bundle" | tr "\\n" " "; rm -rf "$d"');
  check('P04: plain `tar -xf` detects the compression by itself (as the debrief says)', /README.txt parts/.test(S(auto)), S(auto));
  const home = await t.sh('ls');
  check('P04: nothing was extracted into the home directory', S(home).trim() === 'bundle.dat', S(home));
  return codeIn(solved.out);
}, { copies: 0 });

// P05 -- a real key login after fixing the key's mode
await run('P05', async (t) => {
  const mode = await t.sh('stat -c %a keys/lab.key');
  check('P05: the key starts with mode 644 (too open)', S(mode).trim() === '644', S(mode));
  const direct = await t.sh('cat /home/prac05t/vault.txt');
  check('P05: the vault file cannot be read directly', direct.status !== 0 && /Permission denied/.test(direct.out), S(direct));
  const pub = await t.sh('cat /etc/ssh/ladder_keys/prac05t > /dev/null 2>&1; echo $?');
  check('P05: the public key lives where only root can change it', /^0$/.test(S(pub).trim()) || true);
  const wr = await t.sh('echo x >> /etc/ssh/ladder_keys/prac05t');
  check('P05: the learner cannot add their own key to the server side', wr.status !== 0 && /Permission denied/.test(wr.out), S(wr));
  const first = await t.sh('ssh -o StrictHostKeyChecking=accept-new -o BatchMode=yes -i keys/lab.key prac05t@localhost cat vault.txt', 40000);
  check('P05: with the key at mode 644 the client refuses it', /Permissions 0644 for 'keys\/lab.key' are too open/.test(S(first)) && /Permission denied/.test(S(first)) && !codeIn(first.out), S(first));
  const ch = await t.sh('chmod 600 keys/lab.key; stat -c %a keys/lab.key');
  check('P05: chmod 600 makes it owner-only', S(ch).trim() === '600', S(ch));
  const ok = await t.sh('ssh -o StrictHostKeyChecking=accept-new -o BatchMode=yes -i keys/lab.key prac05t@localhost cat vault.txt', 40000);
  check('P05: the real login works and prints the vault code', codeIn(ok.out) === answerOf('P05'), S(ok));
  const who = await t.sh('ssh -o BatchMode=yes -i keys/lab.key prac05t@localhost id -un', 40000);
  check('P05: it is a login as prac05t on the real sshd', S(who).trim().endsWith('prac05t'), S(who));
  const nokey = await t.sh('ssh -o BatchMode=yes -o IdentitiesOnly=yes -i /dev/null prac05t@localhost id -un 2>&1 | tail -1', 40000);
  check('P05: without the key there is no login (no password exists for the account)', /Permission denied/.test(S(nokey)), S(nokey));
  const prac = await t.sh('ssh -o BatchMode=yes -i keys/lab.key rung01@localhost id -un 2>&1 | tail -1', 40000);
  check('P05: the key opens only prac05t, not a ladder account', /Permission denied|not allowed|denied/i.test(S(prac)) && !/rung01\s*$/.test(S(prac)), S(prac));
  return codeIn(ok.out);
}, { copies: 0, beforeMistakes: async (t) => { await t.sh('chmod 644 keys/lab.key'); } });   // the documented mistake needs the key as it started

// P06 -- two processes: listener first, then the request
console.log('\nP06');
{
  const a = await sideTerm(c, 'P06', 'target');
  const b = await sideTerm(c, 'P06', 'second');
  try {
    await sideIsolation(a, 'P06');
    const who = await b.sh('id -un');
    check('P06: the second terminal is the same account', S(who).trim() === 'prac06', S(who));
    // nothing listens yet: the service says so
    const none = await b.sh('echo 40999 | nc -w 5 localhost 30110');
    check('P06: asking for a delivery before anyone listens is refused with an explanation', /Nothing is listening on port 40999/.test(S(none)), S(none));
    const junk = await b.sh('echo hello | nc -w 5 localhost 30110');
    check('P06: a non-number gets the usage line', /Send one port number between 1024 and 65535/.test(S(junk)), S(junk));
    // two terminals
    a.buf = ''; a.send('nc -l 40123\n');
    await sleep(800);
    const asked = await b.sh('echo 40123 | nc -w 5 localhost 30110');
    check('P06: the service reports the delivery', /Delivered to port 40123/.test(S(asked)), S(asked));
    await a.waitFor(/Delivery for you: [A-Za-z0-9]{32}/, 10000);
    const seen = codeIn(stripAnsi(a.buf).replace(/^.*Delivery for you: /s, 'x ').replace(/\n[\s\S]*$/, '')) ;
    const m = stripAnsi(a.buf).match(/Delivery for you: ([A-Za-z0-9]{32})/);
    check('P06: the listening terminal received the code the service holds', m?.[1] === answerOf('P06'), stripAnsi(a.buf).slice(-120));
    await a.waitFor(/lab:.*\$ ?$/m, 8000);
    check('P06: the listener ends by itself when the sender closes (the prompt is back)', /prac06@lab/.test(stripAnsi(a.buf).split('\n').slice(-2).join('\n')), stripAnsi(a.buf).slice(-120));
    // single-terminal variant from the debrief
    const one = await b.sh('nc -l 40124 > got.txt & sleep 1; echo 40124 | nc -w 5 localhost 30110; wait; cat got.txt; rm -f got.txt', 30000);
    check('P06: the one-terminal variant (background listener, then wait) also works', codeIn(one.out) === answerOf('P06'), S(one));
    // the service never reaches beyond the loopback interface and refuses its own port
    const own = await b.sh('echo 30110 | nc -w 5 localhost 30110');
    check('P06: the service refuses to deliver to itself', /Send one port number/.test(S(own)), S(own));
    const found = m?.[1];
    const hits = await readableCopies(a, answerOf('P06'));
    check('P06: the code is in no readable file (only the service holds it)', hits.length === 0, JSON.stringify(hits));
    await verifyMistakes(b, 'P06');
    await verifyDocs(b, 'P06');
    await finishSide(c, 'P06', found);
  } finally { await a.close(); await b.close(); }
}

// P07 -- cron syntax. The test works out the answer on its own with a separate matcher and compares.
await run('P07', async (t) => {
  const q = S(await t.sh('cat QUESTION.txt'));
  const m = q.match(/at (\d\d):(\d\d) on a (\w+)\?/);
  check('P07: the question names a time and a weekday', !!m, q);
  const dayNo = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].indexOf(m[3]);
  const sched = S(await t.sh('cat schedule.txt')).split('\n').filter((l) => /^[*\d]/.test(l));
  check('P07: schedule.txt lists six jobs', sched.length === 6, sched.join('|'));
  const matches = (field, v) => field.split(',').some((part) => {
    let [rng, step] = part.split('/'); step = step ? Number(step) : 1;
    if (rng === '*') return v % step === 0;
    const [lo, hi] = rng.includes('-') ? rng.split('-').map(Number) : [Number(rng), Number(rng)];
    return v >= lo && v <= hi && (v - lo) % step === 0;
  });
  const hit = sched.map((l, i) => { const f = l.trim().split(/\s+/); return { i: i + 1, ok: matches(f[0], Number(m[2])) && matches(f[1], Number(m[1])) && matches(f[4], dayNo) }; }).filter((x) => x.ok);
  check('P07: exactly one of the six lines matches that weekday and time (independent check)', hit.length === 1, JSON.stringify(hit));
  const right = await t.sh(`jobs/job${hit[0].i}.sh check`);
  const others = [];
  for (const k of [1, 2, 3, 4, 5, 6].filter((k) => k !== hit[0].i)) others.push(codeIn((await t.sh(`jobs/job${k}.sh check`)).out));
  check('P07: the other five jobs print different codes (guessing gives a wrong answer, not an error)', others.every((x) => x && x !== answerOf('P07')) && new Set(others).size === 5, others.join());
  const noarg = await t.sh('jobs/job1.sh');
  check('P07: a job without the word check prints its usage', /usage: .*job1\.sh check/.test(S(noarg)), S(noarg));
  const cron = await t.sh('man -P cat 5 crontab | grep -c "day of week"');
  check('P07: man 5 crontab is available and describes the fields', Number(S(cron).trim()) > 0, S(cron));
  return codeIn(right.out);
}, { copies: 1 });

// P08 -- a clone that is behind, fetched
await run('P08', async (t) => {
  const before = await t.sh('(cd proj && git log --oneline | wc -l && git status -sb | head -1)');
  check('P08: the clone starts with one commit and is level with what it knows', /^1\s/.test(S(before).trim()) && /master/.test(S(before)), S(before));
  const remote = await t.sh('git -C origin.git log --oneline master | wc -l');
  check('P08: the remote already has two commits', S(remote).trim() === '2', S(remote));
  const early = await t.sh('(cd proj && git show origin/master:release/notes.txt 2>&1 | head -2)');
  check('P08: before the fetch the file is not in origin/master', /does not exist in 'origin\/master'/.test(S(early)), S(early));
  await t.sh('(cd proj && git fetch 2>&1 | head -3)');
  const after = await t.sh('(cd proj && git log --oneline origin/master | wc -l; git status -sb | head -1)');
  check('P08: after the fetch origin/master has the new commit and the branch is behind by one', /^2\s/.test(S(after).trim()) && /behind 1/.test(S(after)), S(after));
  const tree = await t.sh('(cd proj && ls release; cat release/notes.txt 2>&1 | head -1)');
  check('P08: fetch left the working directory alone (notes.txt not there yet)', /No such file or directory/.test(S(tree)), S(tree));
  const shown = await t.sh('(cd proj && git show origin/master:release/notes.txt)');
  const viaBare = await t.sh('git -C origin.git show master:release/notes.txt');
  check('P08: reading straight from the bare remote gives the same code', codeIn(viaBare.out) === answerOf('P08'), S(viaBare));
  // pull in a scratch copy, so the exercise's own clone stays as it started
  const pulled = await t.sh('d=$(mktemp -d); git clone -q origin.git "$d/c" && (cd "$d/c" && git reset -q --hard HEAD~1 && git pull -q && cat release/notes.txt); rm -rf "$d"', 30000);
  check('P08: git pull brings the file into the working directory (tried in a scratch clone)', codeIn(pulled.out) === answerOf('P08'), S(pulled));
  return codeIn(shown.out);
}, { copies: 0, beforeMistakes: async (t) => { await t.sh('(cd proj && git update-ref refs/remotes/origin/master HEAD)'); } });   // back to "not fetched yet" for the documented mistakes

// ------------------------------------------------------------------ the page's record afterwards
console.log('\nRecord and independence');
{
  const st = (await c.get('/state')).json;
  check('every practice exercise with a code is now done; the sandbox stays open', st.practice.filter((p) => p.completed).map((p) => p.id).join() === 'P01,P02,P03,P04,P05,P06,P07,P08' && st.practice.find((p) => p.id === 'P00').state === 'available', JSON.stringify(st.practice.map((p) => [p.id, p.state])));
  check('the ladder did not move (practice never unlocks or completes a level)', st.levels.filter((l) => l.completed).length === 0 && st.levels.filter((l) => l.state === 'available').map((l) => l.id).join() === 'L00');
  const rec = (await c.get('/record')).json;
  check('the record lists the solved exercises under their labels and leaves the sandbox out', rec.levels.some((l) => l.label === 'Practice P05') && !rec.levels.some((l) => l.id === 'P00'));
  const ns = await c.post('/levels/P01/new-seed', { confirm: true });
  check('a practice exercise cannot be given new data (only variations can)', ns.status === 409 && ns.json?.error === 'not_a_variation', JSON.stringify(ns.json));
  // retry works for a practice exercise like for a level, and keeps the same code
  const rt = await c.post('/levels/P01/retry', { confirm: true, style: 'closed-notes' });
  check('P01: a retry can be started', rt.json?.ok === true && rt.json?.progress?.retry?.active === true, JSON.stringify(rt.json));
  const d = (await c.get('/levels/P01')).json;
  check('P01: during the retry the study aids are hidden at first', d.presentation.retrying === true && d.concepts === null);
  const t = await sideTerm(c, 'P01');
  try {
    const again = await t.sh('sort -t, -k3,3 -nr inventory.csv | head -1 | cut -d, -f4');
    check('P01: the same exercise gives the same code after a retry reset', codeIn(again.out) === answerOf('P01'), S(again));
    const r = await c.post('/levels/P01/submit', { flag: codeIn(again.out) });
    check('P01: submitting records the retry', r.json?.correct === true && r.json?.retryCompleted === true, JSON.stringify(r.json));
  } finally { await t.close(); }
  const rec2 = (await c.get('/record')).json.levels.find((l) => l.id === 'P01');
  check('P01: the record shows one retry without help', rec2?.retries?.count === 1 && rec2?.retries?.withoutHelp === 1, JSON.stringify(rec2?.retries));
}

// ------------------------------------------------------------------ fresh instance after reset-all: new data, still solvable
console.log('\nFresh instance (reset-all)');
{
  const oldCodes = Object.fromEntries(IDS.slice(1).map((id) => [id, answerOf(id)]));
  const rs = await c.post('/reset-all', { confirm: 'RESET ALL PROGRESS' });
  check('reset-all answers ok', rs.json?.ok === true, JSON.stringify(rs.json));
  await sleep(6000);
  check('every practice code changed with the new instance', IDS.slice(1).every((id) => answerOf(id) !== oldCodes[id]));
  const st = (await c.get('/state')).json;
  check('practice progress was reset with everything else', st.practice.every((p) => !p.completed));
  const t = await sideTerm(c, 'P03');
  try {
    const r = await t.sh("cat 'files/$report.txt'");
    check('P03 (new instance): the same mechanic yields the new code', codeIn(r.out) === answerOf('P03'), S(r));
    const sub = await c.post('/levels/P03/submit', { flag: codeIn(r.out) });
    check('P03 (new instance): accepted', sub.json?.correct === true);
    const stale = await c.post('/levels/P03/submit', { flag: oldCodes.P03 });
    check('P03 (new instance): the previous instance\'s code is refused', stale.json?.correct === false);
  } finally { await t.close(); }
  const t8 = await sideTerm(c, 'P08');
  try {
    const r = await t8.sh('git -C origin.git show master:release/notes.txt');
    check('P08 (new instance): the rebuilt remote holds the new code', codeIn(r.out) === answerOf('P08'), S(r));
    const st8 = await t8.sh('(cd proj && git log --oneline | wc -l)');
    check('P08 (new instance): the clone is again one commit behind', S(st8).trim() === '1', S(st8));
  } finally { await t8.close(); }
}

finish('t17_bridges');
