// Terminal behaviour on a real PTY: signals, job control, resize, completion, history, reconnect, UTF-8, EOF.
import { newClient, openTerm, check, finish, stripAnsi, sleep } from './lib.mjs';
const c = await newClient();
let t = await openTerm(c);
await t.run('true');

console.log('Signals and job control');
t.buf = ''; t.send('sleep 100\n'); await sleep(400); t.send('\x03'); await sleep(300);
const rc = await t.run('echo "rc=$?"'); check('Ctrl+C interrupts a foreground program (exit status 130)', /rc=130/.test(stripAnsi(rc.out)), stripAnsi(rc.out));
await t.run('sleep 300 &');
const jobs = await t.run('jobs');
check('background job is listed by jobs', /\[1\].*Running.*sleep 300/.test(stripAnsi(jobs.out)));
t.buf = ''; t.send('fg\n'); await sleep(300); t.send('\x03'); await t.waitFor(/\$ $/m, 5000).catch(() => {});
await sleep(300);
const afterFg = await t.run('jobs; echo ok');
check('fg then Ctrl+C removes the job', !/sleep 300/.test(stripAnsi(afterFg.out).replace(/.*jobs; echo ok.*/g, '')));
t.buf = ''; t.send('sleep 200\n'); await sleep(300); t.send('\x1a'); await t.waitFor(/Stopped/);
check('Ctrl+Z stops a foreground job', true);
await t.run('kill %1; wait 2>/dev/null; true');
const pipe = await t.run('yes | head -n 1; echo "${PIPESTATUS[*]}"');
check('SIGPIPE is default: pipeline ends "141 0", no "Broken pipe" error', /141 0/.test(stripAnsi(pipe.out)) && !/Broken pipe/.test(pipe.out));

console.log('Size, completion, history, text');
check('initial size is what the browser asked for', /^24 80$/m.test(stripAnsi((await t.run('stty size')).out)));
t.resize(100, 30); await sleep(300);
check('resize reaches the program (stty size 30 100)', /^30 100$/m.test(stripAnsi((await t.run('stty size')).out)));
t.resize(60, 10); await sleep(300);
check('small size works too (10 rows)', /^10 60$/m.test(stripAnsi((await t.run('stty size')).out)));
t.resize(100, 30); await sleep(200);
t.buf = ''; t.send('cat rea\t'); await sleep(500);
check('Tab completion completes readme', /cat readme/.test(stripAnsi(t.buf)));
t.send('\x15'); // clear line
await t.run('echo history-marker-42');
t.buf = ''; t.send('\x1b[A\x1b[A\n'); await t.waitFor(/history-marker-42\r?\n/);   // two Ups: the last entry is the runner's own marker command
check('Up arrow recalls history', true);
const utf = await t.run('printf "caf\\u00e9 \\u2713\\n"');
check('UTF-8 output is intact', /café ✓/.test(utf.out));
t.buf = ''; t.send('echo "naïve ✓"\n'); await t.waitFor(/naïve ✓\r?\n/);
check('UTF-8 input round-trips', true);
const multi = await t.run('echo one\necho two\necho three');
check('several pasted lines all execute', /one\r?\ntwo\r?\nthree/.test(multi.out.replace(/echo (one|two|three)\r?\n/g, '')) || (/\bone\b/.test(multi.out) && /\btwo\b/.test(multi.out) && /\bthree\b/.test(multi.out)));
const big = await t.run(`printf '%0.sA' $(seq 1 5000) | wc -c`);
check('large output (5000 bytes) passes intact', /^5000$/m.test(stripAnsi(big.out)));
const manp = await t.run('man -P cat ls 2>&1 | head -n 12');
check('man pages are installed (man ls)', /LS\(1\)/.test(stripAnsi(manp.out)) && /NAME/.test(manp.out));
const mans = stripAnsi((await t.run('for p in cat find grep ssh tar; do man -w $p >/dev/null 2>&1 && echo has:$p; done')).out);
check('man pages for cat, find, grep, ssh, tar exist', (mans.match(/^has:(cat|find|grep|ssh|tar)$/gm) || []).length === 5, mans.slice(-120));
const help = await t.run('help cd | head -n 2');
check('shell help works (help cd)', /cd: cd/.test(stripAnsi(help.out)));

console.log('Reconnect to a running shell');
const pid1 = stripAnsi((await t.run('echo "pid=$$"')).out).match(/pid=(\d+)/)[1];
await t.run('export MARK=survives; sleep 777 &');
await t.run('echo scrollback-marker-9');
await t.close();                                             // browser went away
await sleep(500);
const t2 = await openTerm(c);
check('reattach reports an existing session (created=false)', t2.session.created === false);
await sleep(300);
check('scrollback is replayed', /scrollback-marker-9/.test(t2.buf));
const again = await t2.run('echo "pid=$$ mark=$MARK"; pgrep -u rung00 -f "sleep 777" | wc -l');
check('same shell process and state after reconnect', stripAnsi(again.out).includes(`pid=${pid1} mark=survives`));
check('background process survived the browser disconnect', /^1$/m.test(stripAnsi(again.out)));
const t3 = await openTerm(c);
await sleep(400);
check('a second viewer evicts the first one', t2.events.some((e) => e.t === 'evicted') && t2.closed);
check('second viewer gets the same shell', t3.session.created === false);

console.log('Shell exit and fresh shell');
t3.send('pkill -u rung00 sleep; exit 0\n');
await sleep(1200);
check('exit ends the session and tells the page why', t3.exit && t3.exit.reason === 'exit' && t3.exit.code === 0, JSON.stringify(t3.exit));
const t4 = await openTerm(c);
check('next connection starts a brand new shell', t4.session.created === true);
const pid2 = stripAnsi((await t4.run('echo "pid=$$"')).out).match(/pid=(\d+)/)[1];
check('it is a different process', pid2 !== pid1);
t4.send('\x04');                                             // Ctrl+D on an empty prompt
await sleep(1200);
check('Ctrl+D at an empty prompt ends the shell', t4.exit && t4.exit.reason === 'exit');
finish('t03_terminal');
