// Level 0 end to end, through the real PTY: solve it, submit, hints, solution hiding, isolation from future secrets.
import { newClient, openTerm, check, finish, stripAnsi } from './lib.mjs';
const content = (await import('/app/src/content/L00.js')).default;
const c = await newClient();

console.log('Start state');
let st = (await c.get('/state')).json;
check('Level 0 is available', st.levels[0].id === 'L00' && st.levels[0].state === 'available');
const built = (await import('/app/src/content/index.js')).LEVELS.length;
check('only built levels are listed, none pretend to exist', st.levels.length === built && st.pendingNext === null);
check('Level 1 is locked', (await c.get('/levels/L01')).status === 403);

console.log('Hidden until asked');
const detail = (await c.get('/levels/L00')).json;
const blob = JSON.stringify(detail);
check('detail carries no solution or debrief', !('solution' in detail) && !('debrief' in detail));
check('no hint text before it is revealed', detail.hints.length === 0 && content.hints.every((h) => !blob.includes(h)));
check('solution text is not in the detail payload', !blob.includes(content.solution.text));
check('debrief is refused before completion', (await c.get('/levels/L00/debrief')).status === 403);
check('solution refuses without explicit confirm', (await c.post('/levels/L00/solution', {})).status === 400);
const page = (await c.get('/state')).text + (await (await import('node:fs')).promises.readFile('/app/public/app.js', 'utf8'));
check('front end bundle does not contain hints or solution text', content.hints.every((h) => !page.includes(h)) && !page.includes(content.solution.text));

console.log('Solve it in a real shell');
const t = await openTerm(c);
check('terminal is a real login as rung00', (await t.run('id -un')).out.includes('rung00'));
const who = await t.run('id -un; echo "home=$HOME"; pwd; echo "shell=$0"');
check('starts in the home directory', /\/home\/rung00\n/.test(stripAnsi(who.out)));
check('login shell (argv0 starts with a dash)', /shell=-bash/.test(stripAnsi(who.out)));
const wrongName = await t.run('cat Readme');
check('real error for the wrong case: No such file', /No such file or directory/.test(wrongName.out) && wrongName.status !== 0);
const cmdNotFound = await t.run('readme');
check('real error for running a file name: command not found', /command not found/.test(cmdNotFound.out) && cmdNotFound.status === 127);
const cat = await t.run('cat readme');
const m = stripAnsi(cat.out).match(/^([A-Za-z0-9]{32})$/m);
check('cat readme prints a 32 character code', !!m);
const code = m[1];
const lsl = await t.run('ls -l readme');
check('readme is rung01:rung00 mode 0640 as designed', /-rw-r----- 1 rung01 rung00/.test(lsl.out));
const alt = await t.run('less -FX readme | grep -c "level 0"; head -n 3 ~/readme | grep -c "level 0"; (cat < readme) | grep -c "level 0"; cat /home/rung00/readme | grep -c "level 0"; tail -n 20 readme | grep -c "level 0"');
check('other valid ways to read it also work (less, head ~, redirect, absolute path, tail)', stripAnsi(alt.out).split('\n').filter((l) => /^1$/.test(l.trim())).length === 5, JSON.stringify(stripAnsi(alt.out).slice(-120)));

console.log('Submission');
const wrong = (await c.post('/levels/L00/submit', { flag: 'x'.repeat(32) })).json;
check('wrong code is rejected without shaming', wrong.correct === false && !/stupid|wrong!|fail/i.test(wrong.message));
check('empty submission is a 400', (await c.post('/levels/L00/submit', { flag: '   ' })).status === 400);
check('Level 1 still locked after a wrong code', (await c.get('/levels/L01')).status === 403);
const good = (await c.post('/levels/L00/submit', { flag: `  ${code}\n` })).json;
check('correct code with surrounding whitespace is accepted', good.correct === true);
check('the page is told that whitespace was trimmed', good.trimmed === true && /removed/.test(good.note || ''));
const again = (await c.post('/levels/L00/submit', { flag: code })).json;
check('resubmitting is fine and not a new completion', again.correct === true && again.newlyCompleted === false && again.trimmed === false);
st = (await c.get('/state')).json;
check('Level 0 shows completed', st.levels[0].completed === true && st.levels[0].attempts >= 3);
check('Level 1 is unlocked and available now', st.levels[1].state === 'available' && st.pendingNext === null);
check('Level 1 opens (200)', (await c.get('/levels/L01')).status === 200);
check('Level 2 is still locked (403)', (await c.get('/levels/L02')).status === 403);
check('debrief is now available', (await c.get('/levels/L00/debrief')).status === 200);

console.log('Hints reveal one at a time');
const h1 = (await c.post('/levels/L00/hint')).json; const h2 = (await c.post('/levels/L00/hint')).json; const h3 = (await c.post('/levels/L00/hint')).json; const h4 = (await c.post('/levels/L00/hint')).json;
check('hint 1, 2, 3 arrive in order', h1.index === 1 && h1.text === content.hints[0] && h2.index === 2 && h2.text === content.hints[1] && h3.index === 3 && h3.text === content.hints[2]);
check('a fourth request gives nothing new', h4.done === true && h4.text === null);
check('revealed hints persist in the detail view', (await c.get('/levels/L00')).json.hints.length === 3);
const sol = await c.post('/levels/L00/solution', { confirm: true });
check('solution is returned only on explicit request', sol.status === 200 && sol.json.solution.commands.includes('cat readme'));
check('progress records hints used and solution revealed', (await c.get('/state')).json.levels[0].hintsUsed === 3 && (await c.get('/state')).json.levels[0].solutionRevealed === true);

console.log('Learner cannot reach trusted material or future credentials');
const denied = async (name, cmd, re = /Permission denied/) => { const r = await t.run(cmd); check(name, r.status !== 0 && re.test(stripAnsi(r.out)), JSON.stringify(stripAnsi(r.out).slice(-160))); };
// Future levels are not provisioned yet, so their password files do not exist. "Not there" is also safe. The permission
// mechanism itself is proven against a real file by run.sh (another UID cannot read rung00's password file).
await denied("cannot read the next level's password file (denied or not yet created)", 'cat /etc/ladder_pass/rung01', /Permission denied|No such file/);
await denied("cannot read level 5's password file (denied or not yet created)", 'cat /etc/ladder_pass/rung05', /Permission denied|No such file/);
await denied("cannot list the next user's home", 'ls /home/rung01');
await denied('cannot list lab agent and level sources', 'ls /opt/ladder');
await denied('cannot read provisioning manifests', 'cat /var/lib/ladder/manifests/L00.json');
await denied('cannot list the control socket directory', 'ls /run/ladder');
await denied('cannot read the control token', 'cat /run/ladder/token');
await denied('cannot connect to the control socket', `python3 -c "import socket;s=socket.socket(socket.AF_UNIX);s.connect('/run/ladder/ctl.sock')" 2>&1 | tail -n 1; test \${PIPESTATUS[0]} -eq 0 && exit 0 || (echo; false)`, /PermissionError/);
const own = await t.run('cat /etc/ladder_pass/rung00');
check('can read its own password file', own.status === 0 && /[A-Za-z0-9]{32}/.test(stripAnsi(own.out)));
const ids = stripAnsi((await t.run('id -G; id -un')).out);
check('learner is not in the app group 11900', !/\b11900\b/.test(ids));
const env = await t.run('env | grep -i -E "ladder|secret|token|master|password" ; echo rc=$?');
check('learner environment carries no secrets', /rc=1/.test(env.out));
const sudo = await t.run('sudo -n true 2>&1');
check('learner has no sudo', sudo.status !== 0);
const mk = await t.run('find / -xdev -name master.key 2>/dev/null | wc -l');
check('master key is not on the lab filesystem', /^0$/m.test(stripAnsi(mk.out)));
const where = await t.run(`grep -rIl --exclude-dir=proc --exclude-dir=sys --exclude-dir=dev --exclude-dir=usr --exclude-dir=lib --exclude-dir=bin --exclude-dir=sbin --exclude-dir=boot "${code}" / 2>/dev/null; echo end`, 60000);
const hits = stripAnsi(where.out).split('\n').map((s) => s.trim()).filter((s) => s.startsWith('/'));
check('the next code appears only in the readme the level hands out', hits.length === 1 && hits[0] === '/home/rung00/readme', JSON.stringify(hits));
const setuid = await t.run('/opt/ladder-selftest/suid_probe');
check('setuid helper really runs as rung01 (real 11000, effective 11001)', /^11000 11001 11000 11000/m.test(stripAnsi(setuid.out)), stripAnsi(setuid.out));
await t.close();
finish('t02_level0');
