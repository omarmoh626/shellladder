// Batch 3: levels 17-24. diff, a login that logs you out (from the workbench account), two setuid helpers
// (one needs two terminals), three cron levels (cron really fires: some checks wait up to two minutes) and a pin service.
import { newClient, check, finish, stripAnsi, sleep } from './lib.mjs';
import { fastForward, term, levelRunner, codeIn, flagOf, passwordOf, lid } from './levelkit.mjs';
import { SOLUTION } from './solutions.mjs';

const SOLUTION_18 = 'ssh -o StrictHostKeyChecking=accept-new rung18@localhost cat readme';
const c = await newClient();
await fastForward(c, 17);
const level = levelRunner(c);
const S = (r) => stripAnsi(r.out);
const num = async (t, cmd) => Number(S(await t.sh(cmd)).trim().split('\n').pop());

/** Run a command line that asks for a password (ssh), type it at the prompt, return the command's own output. */
async function withPassword(t, cmd, pw, ms = 30000) {
  const id = Math.random().toString(36).slice(2, 8);
  t.buf = '';
  t.send(`printf '\\n@@BEG%s@@\\n' ${id}; ${cmd}; printf '\\n@@END%s:%s@@\\n' ${id} $?\n`);
  await t.waitFor(/password: ?$/im, ms);
  t.send(`${pw}\n`);
  const m = await t.waitFor(new RegExp(`@@END${id}:(\\d+)@@`), ms);
  const head = t.buf.slice(0, m.index);
  const b = head.indexOf(`@@BEG${id}@@`);
  const out = (b < 0 ? head : head.slice(b + `@@BEG${id}@@`.length)).replace(/\r/g, '').replace(/^\n/, '').replace(/\n$/, '');
  return { out, status: Number(m[1]) };
}

await level(17, async (t) => {
  check('L17: both files have 100 lines', (await num(t, 'cat passwords.old passwords.new | wc -l')) === 200 && (await num(t, 'wc -l < passwords.new')) === 100);
  const d = await t.sh('diff passwords.old passwords.new');
  check('L17: diff reports exactly one changed line (NcN, <, ---, >)', /^\d+c\d+\n< [A-Za-z0-9]{32}\n---\n> [A-Za-z0-9]{32}\n?$/.test(S(d)), S(d));
  check('L17: diff exits with status 1 when files differ', d.status === 1);
  const r = await t.sh(SOLUTION[17]);
  const code = codeIn(r.out);
  const rev = await t.sh("diff passwords.new passwords.old | grep '^<' | cut -c3-");
  check('L17: swapping the arguments swaps the markers (< is now the new line)', codeIn(rev.out) === code);
  for (const alt of ['grep -vxFf passwords.old passwords.new', 'comm -13 <(sort passwords.old) <(sort passwords.new)', "diff passwords.old passwords.new | grep '^>' | cut -c3-"]) {
    check(`L17: alternative \`${alt}\` prints the new line`, codeIn((await t.sh(alt)).out) === code && S(await t.sh(alt)).trim().split('\n').length === 1);
  }
  const old = await t.sh('diff passwords.old passwords.new | grep "^<" | cut -c3-');
  check('L17: the line marked < is an old line (not the answer)', codeIn(old.out) !== code && codeIn(old.out) !== null);
  return code;
}, { copies: 1 });

// ---- level 18: starts on the workbench account; real ssh; a real login that logs out again
await level(18, async (t) => {
  const nav = (await c.get('/levels/L18')).json;
  check('L18: the page hands out the earned password of rung18 (the code of level 17)', nav.earned?.value === passwordOf(18) && /rung18/.test(nav.earned.label), JSON.stringify(nav.earned && nav.earned.label));
  check('L18: the earlier level has no such box', (await c.get('/levels/L17')).json.earned === null);
  check('L18: the terminal is labelled as the workbench', /bench@lab/.test(nav.terminals[0].label) && nav.context.user === 'bench');
  const hm = await t.sh('echo $HOME; pwd');
  check('L18: the shell starts in the bench home', /^\/home\/bench$/m.test(S(hm)), S(hm));
  const direct = await t.sh('cat /home/rung18/readme');
  check('L18: the readme is not readable from the workbench', direct.status !== 0 && /Permission denied/.test(S(direct)));
  const pw = nav.earned.value;
  // a wrong password is refused by the real sshd
  t.buf = '';
  t.send('ssh -o StrictHostKeyChecking=accept-new -o NumberOfPasswordPrompts=1 rung18@localhost\n');
  await t.waitFor(/password: ?$/im, 15000);
  t.send('notthepassword\n');
  await t.waitFor(/Permission denied/, 15000);
  await t.waitFor(/bench@lab:/, 10000);
  check('L18: a wrong password is refused ("Permission denied")', true);
  // the real thing: log in interactively and be logged out again
  t.buf = '';
  t.send('ssh rung18@localhost\n');
  await t.waitFor(/password: ?$/im, 15000);
  t.send(`${pw}\n`);
  const bye = await t.waitFor(/Byebye!/, 15000).then(() => true).catch(() => false);
  await t.waitFor(/bench@lab:/, 15000);
  check('L18: an interactive login prints the farewell and returns to the workbench prompt', bye && /Connection to localhost closed/.test(stripAnsi(t.buf)), stripAnsi(t.buf).slice(-200));
  const flags = await withPassword(t, "ssh rung18@localhost 'echo flags=$-; whoami'", pw);
  check('L18: a command run through ssh is a non-interactive shell as rung18 (no i in $-)', /^flags=[a-zA-Z]*$/m.test(S(flags)) && !/^flags=.*i/m.test(S(flags)) && /^rung18$/m.test(S(flags)), S(flags));
  const r = await withPassword(t, SOLUTION_18, pw);
  const code = codeIn(r.out);
  check('L18: `ssh rung18@localhost cat readme` returns the code without any logout', code === flagOf(18), S(r));
  const sh = await withPassword(t, "ssh -t rung18@localhost '/bin/sh -c \"id -un; echo shell=\\$0\"'", pw);
  check('L18: alternative: -t with /bin/sh runs and does not read .bashrc (no Byebye)', /^rung18$/m.test(S(sh)) && !/Byebye/.test(S(sh)), S(sh));
  const scp = await withPassword(t, 'scp -q -o StrictHostKeyChecking=accept-new rung18@localhost:readme /tmp/readme19 && cat /tmp/readme19; rm -f /tmp/readme19', pw);
  check('L18: alternative: scp copies the file without a shell', codeIn(scp.out) === code, S(scp));
  const bx = await withPassword(t, 'ssh -t rung18@localhost "bash --norc -c \\"id -un\\""', pw);
  check('L18: alternative: bash --norc skips the startup file', /^rung18$/m.test(S(bx)) && !/Byebye/.test(S(bx)), S(bx));
  return code;
}, { copies: 0, who: 'bench', ownReadable: false });

// ---- level 19: setuid helper
await level(19, async (t) => {
  const ls = await t.sh('ls -l rung20-do; stat -c "%a %U %G" rung20-do');
  check('L19: the helper is -rwsr-x--- owned by rung20, group rung19 (mode 4750)', /^-rwsr-x--- 1 rung20 rung19 /m.test(S(ls)) && /^4750 rung20 rung19$/m.test(S(ls)), S(ls));
  const mnt = await t.sh('findmnt -n -o OPTIONS --target "$HOME"; grep NoNewPrivs /proc/self/status');
  check('L19: the file system under the home is not nosuid, and the shell has no_new_privs off', !/nosuid/.test(S(mnt)) && /NoNewPrivs:\s+0/.test(S(mnt)), S(mnt));
  const id = await t.sh('./rung20-do id');
  check('L19: the helper runs a command with euid rung20 and uid rung19', /uid=11019\(rung19\)/.test(S(id)) && /euid=11020\(rung20\)/.test(S(id)), S(id));
  const b = await t.sh('./rung20-do bash -c id');
  check('L19: bash drops the effective identity by itself (no euid in its id output)', /uid=11019\(rung19\)/.test(S(b)) && !/euid=/.test(S(b)), S(b));
  const bp = await t.sh('./rung20-do bash -p -c id');
  check('L19: bash -p keeps it', /euid=11020\(rung20\)/.test(S(bp)), S(bp));
  const nox = await t.sh('./rung20-do nosuchprogram');
  check('L19: an unknown program is reported by the helper itself', nox.status === 127 && /cannot run 'nosuchprogram'/.test(S(nox)), S(nox));
  const code = codeIn((await t.sh(SOLUTION[19])).out);
  for (const alt of ['./rung20-do bash -p -c "cat /etc/ladder_pass/rung20"', './rung20-do head -n 1 /etc/ladder_pass/rung20']) {
    check(`L19: alternative \`${alt}\` prints the code`, codeIn((await t.sh(alt)).out) === code);
  }
  const other = await t.sh('./rung20-do cat /etc/ladder_pass/rung21');
  check('L19: the helper acts as rung20 only: the code of level 21 is not reachable through it', other.status !== 0 && !codeIn(other.out), S(other));
  return code;
}, { copies: 0 });

// ---- level 20: two terminals and a setuid client
{
  console.log('\nLevel 20');
  const t1 = await term(c, 20, 'target');
  const t2 = await term(c, 20, 'second');
  try {
    const nav = (await c.get('/levels/L20')).json;
    check('L20: the page lists two terminals (target and second)', nav.terminals.length === 2 && nav.terminals[1].role === 'second');
    const bad = await (await import('./lib.mjs')).tryUpgrade({ path: '/ws/terminal?level=L20&role=third', cookie: c.cookie });
    check('L20: a terminal role the level does not list is refused', bad !== 'opened', String(bad));
    const w = await Promise.all([t1.sh('id -un; echo $$'), t2.sh('id -un; echo $$')]);
    const pids = w.map((r) => S(r).trim().split('\n').pop());
    check('L20: both terminals are rung20 and they are different shells', S(w[0]).startsWith('rung20') && S(w[1]).startsWith('rung20') && pids[0] !== pids[1]);
    const ls = await t1.sh('ls -l suconnect');
    check('L20: suconnect is setuid rung21 (-rwsr-x--- rung21 rung20)', /^-rwsr-x--- 1 rung21 rung20 /m.test(S(ls)), S(ls));
    const usage = await t1.sh('./suconnect');
    check('L20: with no argument it prints its usage', /^Usage:/m.test(S(usage)) && usage.status === 2);
    const low = await t1.sh('./suconnect 80');
    check('L20: a low port is refused', /must be a number from 1024 to 65535/.test(S(low)));
    const none = await t1.sh('./suconnect 4444');
    check('L20: with nobody listening it reports a refused connection', /Connection refused/.test(S(none)), S(none));
    // wrong line: the program sends nothing
    t1.buf = ''; t1.send('echo not-the-password | nc -l 4445\n'); await sleep(700);
    const wrong = await t2.sh('./suconnect 4445');
    check('L20: a wrong line gets "That is not the password" and nothing is sent', /That is not the password of this level/.test(S(wrong)) && !/Password matches/.test(S(wrong)), S(wrong));
    await t1.waitFor(/rung20@lab:/, 8000);
    check('L20: the listener received nothing back', !codeIn(t1.buf));
    // the real solution, two terminals
    t1.buf = ''; t1.send('cat /etc/ladder_pass/rung20 | nc -l 4444\n'); await sleep(700);
    const ok = await t2.sh('./suconnect 4444');
    check('L20: the helper reads this level\'s code, sees a match and says so', /Password matches/.test(S(ok)) && codeIn(ok.out) === passwordOf(20), S(ok));
    await t1.waitFor(/[A-Za-z0-9]{32}\r?\n/, 8000);
    const code = codeIn(t1.buf);
    check('L20: the next code arrives in the first terminal', code === flagOf(20), stripAnsi(t1.buf));
    // alternatives
    const one = await t2.sh('(cat /etc/ladder_pass/rung20 | nc -l 4446 & sleep 1; ./suconnect 4446; wait)', 20000);
    check('L20: one-terminal alternative with a background listener', codeIn(one.out.replace(/Read: [A-Za-z0-9]{32}/, '')) === code, S(one));
    const nc = await t2.sh('(ncat -l 4447 < /etc/ladder_pass/rung20 & sleep 1; ./suconnect 4447; wait)', 20000);
    check('L20: ncat as the listener works too', /Password matches/.test(S(nc)), S(nc));
    const hits = await (await import('./levelkit.mjs')).readableCopies(t1, flagOf(20));
    check('L20: the next code appears nowhere the learner can read (only inside the exchange)', hits.length === 0, JSON.stringify(hits));
    await (await import('./levelkit.mjs')).verifyMistakes(t1, 20);
    await (await import('./levelkit.mjs')).verifyDocs(t1, 20);
    await (await import('./levelkit.mjs')).finishLevel(c, 20, code);
  } finally { await t1.close(); await t2.close(); }
}

// ---- level 21: a cron job (really fires)
await level(21, async (t) => {
  const ls = await t.sh('ls /etc/cron.d; cat /etc/cron.d/ladder-rung22');
  check('L21: the cron file names the user and the script (every minute)', /^\* \* \* \* \* rung22 \/usr\/local\/bin\/cronjob_rung22\.sh/m.test(S(ls)), S(ls));
  const sc = await t.sh('cat /usr/local/bin/cronjob_rung22.sh; stat -c "%U %a" /usr/local/bin/cronjob_rung22.sh /etc/cron.d/ladder-rung22');
  check('L21: the script and the cron file are root-owned and not writable by the learner', /^root 755$/m.test(S(sc)) && /^root 644$/m.test(S(sc)), S(sc));
  const out = S(await t.sh("grep -o '/tmp/[a-z0-9]*' /usr/local/bin/cronjob_rung22.sh | head -n 1")).trim();
  const st = await t.sh(`stat -c "%U %a %Y" ${out}`);
  check('L21: the output file exists at once, owned by rung22 with mode 644', /^rung22 644 \d+$/m.test(S(st)), S(st));
  const mt0 = Number(S(st).trim().split(' ')[2]);
  const rm = await t.sh(`rm -f ${out}`);
  check('L21: the learner cannot delete the output (sticky /tmp, other owner)', rm.status !== 0, S(rm));
  const r = await t.sh(SOLUTION[21]);
  const code = codeIn(r.out);
  check('L21: reading the script and then the file gives the code', code === flagOf(21));
  // cron really fires: the file is rewritten every minute, so its modification time moves
  let moved = false;
  for (let i = 0; i < 14 && !moved; i++) {
    await sleep(5000);
    const mt = Number(S(await t.sh(`stat -c %Y ${out}`)).trim());
    moved = mt > mt0;
  }
  check('L21: cron really fires: the file is rewritten within about a minute', moved);
  return code;
}, { copies: 1 });

await level(22, async (t) => {
  const cr = await t.sh('cat /etc/cron.d/ladder-rung23; cat /usr/local/bin/cronjob_rung23.sh');
  check('L22: the cron file and the script are readable; the job runs as rung23', /\* \* \* \* \* rung23 /.test(S(cr)) && /md5sum/.test(S(cr)), S(cr));
  const name = S(await t.sh('echo "job output for rung23" | md5sum | cut -d" " -f1')).trim();
  check('L22: the hash has 32 hex characters', /^[0-9a-f]{32}$/.test(name), name);
  const st = await t.sh(`stat -c "%U %a" /tmp/${name}`);
  check('L22: the file named by that hash exists, owned by rung23, mode 644', /^rung23 644$/m.test(S(st)), S(st));
  const wrongName = await t.sh(`echo "job output for rung23" | md5sum | cut -d" " -f1 | tr -d "\\n" | wc -c`);
  check('L22: the name has no stray characters when cut is used', S(wrongName).trim() === '32');
  const dash = await t.sh('echo "job output for rung23" | md5sum');
  check('L22: without cut the hash is followed by a dash', /^[0-9a-f]{32}\s+-$/m.test(S(dash)), S(dash));
  const r = await t.sh(SOLUTION[22]);
  const code = codeIn(r.out);
  const self = await t.sh('bash /usr/local/bin/cronjob_rung23.sh');
  check('L22: running the script yourself publishes YOUR code under YOUR name', /Copying \/etc\/ladder_pass\/rung22 to \/tmp\/[0-9a-f]{32}/.test(S(self)) && S(await t.sh('cat /tmp/$(echo "job output for rung22" | md5sum | cut -d" " -f1)')).includes(passwordOf(22)), S(self));
  await t.sh('rm -f /tmp/$(echo "job output for rung22" | md5sum | cut -d" " -f1)');
  check('L22: the file of rung23 holds the code of level 23', code === flagOf(22), `${code}`);
  const alt = await t.sh("n=$(echo 'job output for rung23' | md5sum | cut -d' ' -f1); cat /tmp/$n");
  check('L22: variable alternative', codeIn(alt.out) === code);
  const alt2 = await t.sh('me=rung23; echo "job output for $me" | md5sum | cut -d" " -f1');
  check('L22: the user-name variable alternative gives the same name', S(alt2).trim() === name);
  const mt0 = Number(S(await t.sh(`stat -c %Y /tmp/${name}`)).trim());
  let moved = false;
  for (let i = 0; i < 14 && !moved; i++) {
    await sleep(5000);
    moved = Number(S(await t.sh(`stat -c %Y /tmp/${name}`)).trim()) > mt0;
  }
  check('L22: cron really fires: the file is rewritten within about a minute', moved);
  return code;
}, { copies: 1 });

await level(23, async (t) => {
  const cr = await t.sh('cat /etc/cron.d/ladder-rung24; cat /usr/local/bin/cronjob_rung24.sh');
  check('L23: the cron file and the script are readable; the job runs as rung24 and runs files owned by rung23', /\* \* \* \* \* rung24 /.test(S(cr)) && /timeout -s 9 60/.test(S(cr)) && /rung23/.test(S(cr)), S(cr));
  const dir = await t.sh('ls -ld /var/spool/rung24/foo');
  check('L23: the drop folder is drwxrwx-wx root rung24', /^drwxrwx-wx \d+ root rung24 /.test(S(dir)), S(dir));
  const lst = await t.sh('ls /var/spool/rung24/foo');
  check('L23: the learner cannot list the drop folder', lst.status !== 0 && /Permission denied/.test(S(lst)));
  const home = await t.sh('cat /etc/ladder_pass/rung24');
  check('L23: rung24\'s code is denied to the learner', home.status !== 0 && /Permission denied/.test(S(home)));
  // two files: one without the execute bit, one proper script. Both must be gone after cron ran; only the second writes the code.
  await t.sh('rm -rf /tmp/w23; mkdir /tmp/w23 && chmod 777 /tmp/w23');
  await t.sh("printf '#!/bin/bash\\necho noexec > /tmp/w23/noexec\\n' > /var/spool/rung24/foo/noexec.sh");
  const mk = await t.sh("printf '#!/bin/bash\\ncat /etc/ladder_pass/rung24 > /tmp/w23/code\\nchmod 644 /tmp/w23/code\\n' > /var/spool/rung24/foo/get.sh && chmod +x /var/spool/rung24/foo/get.sh && cp /var/spool/rung24/foo/get.sh ~/get.sh.keep");
  check('L23: the learner can create files in the drop folder', mk.status === 0, S(mk));
  const exists = await t.sh('[ -e /var/spool/rung24/foo/get.sh ] && echo here');
  check('L23: and can test that a file is there (execute permission on the folder)', /here/.test(S(exists)));
  const noHome = await t.sh("printf '#!/bin/bash\\ncat /etc/ladder_pass/rung24 > ~/never\\n' > /var/spool/rung24/foo/home.sh; chmod +x /var/spool/rung24/foo/home.sh");
  let code = null; let waited = 0;
  for (let i = 0; i < 40 && !code; i++) {
    await sleep(5000); waited += 5;
    const r = await t.sh('cat /tmp/w23/code 2>/dev/null');
    code = codeIn(r.out);
  }
  check(`L23: cron ran the script as rung24 (code appeared after ${waited} s)`, code === flagOf(23), `${code}`);
  await sleep(3000);
  const gone = await t.sh('for f in get.sh noexec.sh home.sh; do [ -e /var/spool/rung24/foo/$f ] && echo "$f still there"; done; echo checked');
  check('L23: all three files were removed after the job ran (the job deletes everything it looks at)', /^checked$/m.test(S(gone)) && !/still there/.test(S(gone)), S(gone));
  const ne = await t.sh('ls /tmp/w23; ls ~/never 2>&1 | head -n 1');
  check('L23: the file without the execute bit did not run, and the script that wrote into the home failed (rung24 cannot write there)', !/noexec/.test(S(ne).split('\n')[0] || '') && !/^never$/m.test(S(ne)) && /No such file|cannot access/.test(S(ne)), S(ne));
  const own = await t.sh('stat -c "%U %a" /tmp/w23/code');
  check('L23: the output file belongs to rung24 (the job really ran as that user)', /^rung24 644$/m.test(S(own)), S(own));
  const keep = await t.sh('[ -s ~/get.sh.keep ] && echo kept');
  check('L23: a copy kept in the home survives while the original in the drop folder is gone', /kept/.test(S(keep)));
  return code;
}, { copies: 1 });

await level(24, async (t) => {
  const peek = await t.sh('echo abcd | timeout 3 nc localhost 30002');
  check('L24: the service prints a banner and refuses a malformed line', /Pin checker/.test(S(peek)) && /Not accepted/.test(S(peek)), S(peek));
  const sq = await t.sh('seq 0 9999 | head -n 3 | tr "\\n" " "; seq -w 0 9999 | head -n 3 | tr "\\n" " "');
  check('L24: seq without -w has no leading zeros, with -w it does', /^0 1 2 0000 0001 0002/.test(S(sq)), S(sq));
  const t0 = Date.now();
  const r = await t.sh(SOLUTION[24], 180000);
  const code = codeIn(r.out);
  check(`L24: the loop through one connection finds the pin and the code (${Math.round((Date.now() - t0) / 1000)} s)`, code === flagOf(24), S(r).slice(-200));
  const full = await t.sh('pw=$(cat /etc/ladder_pass/rung24); for i in $(seq -w 0 9999); do echo "$pw $i"; done | nc localhost 30002 | grep -c "Not accepted"', 180000);
  const refused = Number(S(full).trim().split('\n').pop());
  check('L24: all wrong pins get a refusal on the same connection (the number is below 10000 because it stops at the right pin)', refused > 0 && refused < 10000, String(refused));
  const brace = await t.sh('pw=$(cat /etc/ladder_pass/rung24); for i in {0000..9999}; do echo "$pw $i"; done | nc localhost 30002 | grep -o "[[:alnum:]]\\{32\\}"', 180000);
  check('L24: brace expansion with leading zeros works too', codeIn(brace.out) === code);
  // The right pin is followed by thousands of lines in one order or the other; the reply must survive both (no TCP reset).
  for (let i = 0; i < 3; i++) {
    const desc = await t.sh('pw=$(cat /etc/ladder_pass/rung24); for i in $(seq -w 9999 -1 0); do echo "$pw $i"; done | nc localhost 30002 | grep -o "[[:alnum:]]\\{32\\}"', 180000);
    const asc = await t.sh('pw=$(cat /etc/ladder_pass/rung24); for i in $(seq -w 0 9999); do echo "$pw $i"; done | nc localhost 30002 | grep -o "[[:alnum:]]\\{32\\}"', 180000);
    check(`L24: both orders deliver the reply although many lines are still in flight (round ${i + 1})`, codeIn(desc.out) === code && codeIn(asc.out) === code, `${S(desc).slice(-60)} | ${S(asc).slice(-60)}`);
  }
  const spawn = await t.sh('ss -ltn | grep -c ":30002 "');
  check('L24: the service listens on 127.0.0.1:30002 only', Number(S(spawn).trim()) === 1 && /127\.0\.0\.1:30002/.test(S(await t.sh('ss -ltn'))));
  return code;
}, { copies: 0 });

console.log('\nAfter level 24 the next level is real');
const st = (await c.get('/state')).json;
check('after level 24 the next level (25) is unlocked and built', st.levels.find((l) => l.id === 'L25')?.state === 'available');
check('opening it gives a real level page, not a "not built" answer', (await c.get('/levels/L25')).status === 200);

// ---- replays on fresh instances (cron and services reconfigure; the one-line solutions still work)
const SOLVE = {
  17: (t) => t.sh(SOLUTION[17]),
  18: async (t, n) => withPassword(t, SOLUTION_18, (await c.get(`/levels/${lid(n)}`)).json.earned.value),
  19: (t) => t.sh(SOLUTION[19]),
  21: (t) => t.sh(SOLUTION[21]),
  22: (t) => t.sh(SOLUTION[22]),
  23: (t) => t.sh(SOLUTION[23], 300000),
  24: (t) => t.sh(SOLUTION[24], 180000),
};
for (let round = 1; round <= 2; round++) {
  const before = flagOf(17);
  const r = await c.post('/reset-all', { confirm: 'RESET ALL PROGRESS' });
  check(`replay ${round}: reset-all accepted`, r.status === 200);
  await fastForward(c, 17);
  check(`replay ${round}: new instance gives a new code for level 17`, flagOf(17) !== before);
  for (let n = 17; n <= 24; n++) {
    let found = null;
    if (n === 20) {
      const t1 = await term(c, 20, 'target'); const t2 = await term(c, 20, 'second');
      try {
        t1.buf = ''; t1.send('cat /etc/ladder_pass/rung20 | nc -l 4444\n'); await sleep(700);
        await t2.sh('./suconnect 4444');
        await t1.waitFor(/[A-Za-z0-9]{32}\r?\n/, 8000);
        found = codeIn(t1.buf);
      } finally { await t1.close(); await t2.close(); }
    } else {
      const t = await term(c, n);
      try { found = codeIn((await SOLVE[n](t, n)).out); } finally { await t.close(); }
    }
    check(`replay ${round}: level ${n} is solvable on the fresh instance and yields the expected code`, found === flagOf(n), `got ${found}`);
    const r2 = await c.post(`/levels/${lid(n)}/submit`, { flag: found });
    check(`replay ${round}: level ${n} accepted`, r2.json?.correct === true);
  }
}
finish('t12_batch3');
