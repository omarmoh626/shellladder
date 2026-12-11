// Batch 4: levels 25-33. A restricted login shell reached with a real key (more -> editor -> shell), the same shell as the
// terminal's own entry, five Git levels against the real sshd (a real server-side hook), a setuid "uppercase" login shell,
// and the honest ending of the official chain.
import { newClient, check, finish, stripAnsi, sleep, openTerm } from './lib.mjs';
import { fastForward, term, levelRunner, codeIn, flagOf, passwordOf, lid, finishLevel, verifyMistakes, verifyDocs, readableCopies } from './levelkit.mjs';

const c = await newClient();
const S = (r) => stripAnsi(typeof r === 'string' ? r : r.out);
/** Wait until the VISIBLE text (colour codes removed) matches. The default bash prompt has colour codes inside it. */
async function waitS(t, re, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (re.test(stripAnsi(t.buf))) return; await sleep(30); }
  throw new Error(`timeout waiting for ${re}; visible tail: ${JSON.stringify(stripAnsi(t.buf).slice(-300))}`);
}
const level = levelRunner(c);

/** Run a command that asks for a password, answer it, and return the command's own output (see t12). */
async function withPassword(t, cmd, pw, ms = 40000) {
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

// ---------------------------------------------------------------- the pager / editor escape, driven like a person would
/** With a small terminal: start `cmd` (an ssh login, or nothing when the terminal itself is the restricted shell),
 *  wait for more's prompt, open the editor with v, point its shell option at bash and start it. */
async function breakOut(t, who, cmd) {
  if (cmd) { t.buf = ''; t.send(`${cmd}\r`); }
  await waitS(t, /--More--/, 25000);
  t.send('v'); await sleep(1500);
  t.send(':set shell=/bin/bash\r'); await sleep(400);
  t.buf = '';
  t.send(':shell\r');
  await waitS(t, new RegExp(`${who}@lab:`), 20000);
}
/** From the bash inside the editor, back out through the editor and the pager to the previous prompt. */
async function leave(t, back) {
  t.buf = '';
  t.send('exit\r'); await sleep(600);
  t.send('\r'); await sleep(300);
  t.send(':q!\r'); await sleep(900);
  t.send('q');
  await waitS(t, /Connection to localhost closed/, 20000);
  await waitS(t, new RegExp(`${back}@lab:`), 10000);
}
const small = async (t) => { t.resize(80, 5); await sleep(300); };
const normal = async (t) => { t.resize(80, 24); await sleep(300); };

await fastForward(c, 25);

await level(25, async (t) => {
  const pw = await t.sh('getent passwd rung26');
  check('L25: the login shell of rung26 is /usr/local/bin/showtext', /:\/usr\/local\/bin\/showtext$/m.test(S(pw)), S(pw));
  const sc = await t.sh('cat /usr/local/bin/showtext');
  check('L25: that shell is a readable script that runs more on a notice', /exec more/.test(S(sc)), S(sc));
  const key = await t.sh('stat -c "%U %a" rung26.sshkey; ssh-keygen -y -f rung26.sshkey | cut -c1-11');
  check('L25: the private key belongs to rung25, mode 600, and is a valid ed25519 key', /^rung25 600$/m.test(S(key)) && /^ssh-ed25519$/m.test(S(key)), S(key));
  const bm = await t.sh('ssh -o BatchMode=yes -o StrictHostKeyChecking=accept-new rung26@localhost');
  check('L25: without the key the server refuses (batch mode cannot type a password)', bm.status !== 0 && /Permission denied/.test(S(bm)), S(bm));
  const tall = await t.sh('ssh -i rung26.sshkey rung26@localhost', 25000);
  check('L25: in a tall terminal the notice fits, more ends and the session ends with it', /RUNG 26/.test(S(tall)) && /Connection to localhost closed/.test(S(tall)) && !/--More--/.test(S(tall)), S(tall));

  // the real way: a small terminal, the pager waits, v opens the editor, the editor starts bash
  await small(t);
  await breakOut(t, 'rung26', 'ssh -i rung26.sshkey rung26@localhost');
  const inside = await t.sh('id -un; echo shell=$SHELL; cat /etc/ladder_pass/rung26');
  check('L25: the editor\'s shell option gave a bash running as rung26', /^rung26$/m.test(S(inside)), S(inside));
  check('L25: SHELL still names the restricted login shell (so :shell alone would not have worked)', /^shell=\/usr\/local\/bin\/showtext$/m.test(S(inside)), S(inside));
  const code = codeIn(inside.out);
  await leave(t, 'rung25');
  await normal(t);
  const who = await t.sh('id -un');
  check('L25: back on the first prompt as rung25 afterwards', S(who).trim() === 'rung25', S(who));

  // alternative: read the file from inside the editor, no shell at all
  await small(t);
  t.buf = ''; t.send('ssh -i rung26.sshkey rung26@localhost\r');
  await waitS(t, /--More--/, 25000);
  t.send('v'); await sleep(1500);
  t.buf = '';
  t.send(':r /etc/ladder_pass/rung26\r'); await sleep(1200);
  check('L25: alternative: `:r FILE` in the editor shows the file (the editor runs as rung26)', stripAnsi(t.buf).includes(code), JSON.stringify(stripAnsi(t.buf).slice(-200)));
  t.send(':q!\r'); await sleep(900); t.send('q');
  await waitS(t, /Connection to localhost closed/, 20000);
  await waitS(t, /rung25@lab:/, 10000);
  await normal(t);

  // alternative to the UI control: stty rows in the terminal itself
  t.buf = '';
  t.send('stty rows 5; ssh -i rung26.sshkey rung26@localhost\r');
  const paged = await waitS(t, /--More--/, 25000).then(() => true).catch(() => false);
  check('L25: alternative: `stty rows 5` also makes more wait', paged);
  t.send('q');
  await waitS(t, /Connection to localhost closed/, 20000);
  await waitS(t, /rung25@lab:/, 10000);
  await t.sh('stty rows 24');
  return code;
}, { copies: 0 });

// ---------------------------------------------------------------- level 26: the terminal itself opens through the restricted shell
{
  console.log('\nLevel 26');
  const nav = (await c.get('/levels/L26')).json;
  check('L26: detail names the level, its official step and the terminal', nav.number === 26 && /→/.test(nav.official) && nav.terminals[0].role === 'target');
  const t0 = await openTerm(c, { level: 'L26', rows: 24 });
  try {
    await t0.waitFor(/RUNG 26/, 15000);
    for (let i = 0; i < 40 && !t0.exit; i++) await sleep(100);
    check('L26: in a tall terminal the real login shell shows its notice and the session ends (no bash was opened)', !!t0.exit && !/rung26@lab:/.test(stripAnsi(t0.buf)), JSON.stringify(stripAnsi(t0.buf).slice(0, 120)));
  } finally { await t0.close(); }
  const t = await openTerm(c, { level: 'L26', rows: 5 });
  try {
    await breakOut(t, 'rung26', null);
    const me = await t.sh('id -un; echo shell=$SHELL; pwd');
    check('L26: the shell you reach is rung26, in its own home, entered through the restricted login shell', /^rung26$/m.test(S(me)) && /^shell=\/usr\/local\/bin\/showtext$/m.test(S(me)) && /^\/home\/rung26$/m.test(S(me)), S(me));
    const np = await t.sh('cat /etc/ladder_pass/rung27');
    check('L26: rung27\'s password file exists but is denied', np.status !== 0 && /Permission denied/.test(S(np)), S(np));
    const nh = await t.sh('ls /home/rung27');
    check('L26: rung27\'s home is denied', nh.status !== 0 && /Permission denied/.test(S(nh)));
    const own = await t.sh('cat /etc/ladder_pass/rung26');
    check('L26: own password file is readable and is the code earned at the previous level', codeIn(own.out) === passwordOf(26));
    const ls = await t.sh('ls -l rung27-do; stat -c "%a %U %G" rung27-do');
    check('L26: rung27-do is a setuid helper owned by rung27, group rung26 (4750)', /^-rwsr-x--- 1 rung27 rung26 /m.test(S(ls)) && /^4750 rung27 rung26$/m.test(S(ls)), S(ls));
    const mnt = await t.sh('findmnt -n -o OPTIONS --target "$HOME"; grep NoNewPrivs /proc/self/status');
    check('L26: the home is not on a nosuid file system and no_new_privs is off', !/nosuid/.test(S(mnt)) && /NoNewPrivs:\s+0/.test(S(mnt)), S(mnt));
    const id = await t.sh('./rung27-do id');
    check('L26: the helper runs a command with euid rung27', /euid=11027\(rung27\)/.test(S(id)), S(id));
    const code = codeIn((await t.sh('./rung27-do cat /etc/ladder_pass/rung27')).out);
    for (const alt of ['./rung27-do bash -p -c "cat /etc/ladder_pass/rung27"', './rung27-do head -n 1 /etc/ladder_pass/rung27']) {
      check(`L26: alternative \`${alt}\` prints the code`, codeIn((await t.sh(alt)).out) === code);
    }
    const hits = await readableCopies(t, flagOf(26));
    check(`L26: the next code appears verbatim in 0 file(s) the learner can read (${hits.join(', ') || 'none'})`, hits.length === 0, JSON.stringify(hits));
    await verifyMistakes(t, 26);
    await verifyDocs(t, 26);
    await finishLevel(c, 26, code);
  } finally { await t.close(); }
}

// ---------------------------------------------------------------- Git levels: the workbench is the client, git{N} the server
const GSSH = "GIT_SSH_COMMAND='ssh -o StrictHostKeyChecking=accept-new -o NumberOfPasswordPrompts=1'";
const earnedOf = async (n) => (await c.get(`/levels/${lid(n)}`)).json.earned.value;
const url = (n) => `ssh://git${n}@localhost/home/git${n}/repo`;
const clone = async (t, n, dir = 'repo') => withPassword(t, `cd ~ && rm -rf ${dir} && ${GSSH} git clone -q ${url(n)} ${dir}`, await earnedOf(n), 60000);

async function gitCommon(t, n) {
  const nav = (await c.get(`/levels/${lid(n)}`)).json;
  check(`L${n}: the page hands out the password of git${n} (the earned code of the previous level)`, nav.earned?.value === passwordOf(n) && new RegExp(`git${n}`).test(nav.earned.label), JSON.stringify(nav.earned?.label));
  check(`L${n}: the terminal is the workbench, labelled as the Git client`, nav.context.user === 'bench' && /bench@lab/.test(nav.terminals[0].label));
  const hd = await t.sh(`cat /home/git${n}/repo/README.md; ls /home/git${n}`);
  check(`L${n}: the server side is closed to the client account`, hd.status !== 0 && /Permission denied/.test(S(hd)), S(hd));
  const bad = await withPassword(t, `cd ~ && rm -rf nope && ${GSSH} git clone -q ${url(n)} nope`, 'not-the-password', 60000);
  check(`L${n}: a wrong password is refused by the real sshd and nothing is cloned`, bad.status !== 0 && /Permission denied/.test(S(bad)) && /Could not read from remote repository/.test(S(bad)), S(bad));
  const ex = await t.sh('ls -d ~/nope 2>&1 | head -n 1');
  check(`L${n}: no folder was created by the refused clone`, /No such file/.test(S(ex)), S(ex));
}

await level(27, async (t) => {
  const pw = await earnedOf(27);
  // the first connection asks whether to trust the host: answer it like a person
  t.buf = ''; const id = 'tr' + Math.random().toString(36).slice(2, 6);
  t.send(`cd ~ && rm -rf trustrepo && git -c core.sshCommand='ssh -o NumberOfPasswordPrompts=1' clone -q ${url(27)} trustrepo; printf '\\n@@END%s:%s@@\\n' ${id} $?\n`);
  const asked = await t.waitFor(/continue connecting|password: ?$/im, 30000);
  if (/continue connecting/.test(asked[0])) { t.send('yes\r'); await t.waitFor(/password: ?$/im, 20000); }
  check('L27: the first connection asks about the host key before the password (known_hosts is empty on the workbench)', /continue connecting/.test(asked[0]), asked[0]);
  t.send(`${pw}\n`);
  await t.waitFor(new RegExp(`@@END${id}:(\\d+)@@`), 60000);
  const kh = await t.sh('grep -c . ~/.ssh/known_hosts');
  check('L27: the answer was saved to ~/.ssh/known_hosts', Number(S(kh).trim()) >= 1, S(kh));
  await t.sh('rm -rf ~/trustrepo');
  await gitCommon(t, 27);
  const ls = await withPassword(t, `${GSSH} git ls-remote ${url(27)}`, pw);
  check('L27: git ls-remote lists the server\'s branch without cloning (and shows no file contents)', /refs\/heads\/master/.test(S(ls)) && ls.status === 0, S(ls));
  const sh = await withPassword(t, 'ssh -o StrictHostKeyChecking=accept-new -o NumberOfPasswordPrompts=1 git27@localhost', pw);
  check('L27: a plain ssh login to the git account is refused by git-shell', /Interactive git shell is not enabled/.test(S(sh)) && sh.status !== 0, S(sh));
  const cl = await clone(t, 27);
  check('L27: the clone succeeds', cl.status === 0, S(cl));
  const rd = await t.sh('cd ~/repo && ls && cat README.md');
  const code = codeIn(rd.out);
  check('L27: the readme in the clone holds the code; a CHANGELOG.md comes along', code === flagOf(27) && /CHANGELOG\.md/.test(S(rd)), S(rd));
  const lg = await t.sh('cd ~/repo && git log --oneline | wc -l && git remote -v | head -n 1');
  check('L27: the clone has one commit and remembers its origin', /^1$/m.test(S(lg)) && /origin\tssh:\/\/git27@localhost\/home\/git27\/repo/.test(S(lg)), S(lg));
  await t.sh('cd ~');
  return code;
}, { copies: 1, who: 'bench', ownReadable: false });

await level(28, async (t) => {
  await gitCommon(t, 28);
  const cl = await clone(t, 28);
  check('L28: the clone succeeds', cl.status === 0, S(cl));
  const n = await t.sh('cd ~/repo && git log --oneline | wc -l');
  check('L28: the history has four commits', S(n).trim() === '4', S(n));
  const head = await t.sh('cd ~/repo && cat README.md');
  check('L28: the checked-out readme has the value replaced by xxxxxxxx and no code', /xxxxxxxx/.test(S(head)) && !codeIn(head.out));
  const log = await t.sh('cd ~/repo && git log -p | grep -F "code:"');
  const code = codeIn(log.out);
  check('L28: `git log -p` shows the code in the commit that added the login (and the line that replaced it)', code === flagOf(28) && /^\+\s+code: xxxxxxxx$/m.test(S(log)) && /^-\s+code: [A-Za-z0-9]{32}$/m.test(S(log)), S(log));
  for (const alt of ['git show HEAD~2', 'git diff HEAD~3 HEAD~2']) {
    const r = await t.sh(`cd ~/repo && ${alt}`);
    check(`L28: alternative \`${alt}\` shows the code`, codeIn(r.out.split('\n').filter((l) => /code:/.test(l)).join('\n')) === code, S(r).slice(0, 120));
  }
  const sx = await t.sh('cd ~/repo && git log -S"xxxxxxxx" --oneline | wc -l');
  check('L28: `git log -S` finds the commit that introduced the replacement text', S(sx).trim() === '1', S(sx));
  await t.sh('cd ~');
  return code;
}, { copies: 0, who: 'bench', ownReadable: false });

await level(29, async (t) => {
  await gitCommon(t, 29);
  const cl = await clone(t, 29);
  check('L29: the clone succeeds', cl.status === 0, S(cl));
  const rd = await t.sh('cd ~/repo && cat README.md');
  check('L29: the default branch says nothing sensitive is kept on it', /Nothing sensitive/.test(S(rd)) && !codeIn(rd.out));
  const br = await t.sh('cd ~/repo && git branch');
  check('L29: `git branch` shows only the one local branch', S(br).trim() === '* master', S(br));
  const ba = await t.sh('cd ~/repo && git branch -a');
  check('L29: `git branch -a` shows the server\'s other branches (dev, docs, old-experiment)', ['remotes/origin/dev', 'remotes/origin/docs', 'remotes/origin/old-experiment', 'remotes/origin/master'].every((b) => S(ba).includes(b)), S(ba));
  const sh = await t.sh('cd ~/repo && git show origin/dev:README.md');
  const code = codeIn(sh.out);
  check('L29: `git show origin/dev:README.md` prints the developer login with the code', code === flagOf(29), S(sh));
  const decoy = await t.sh('cd ~/repo && git show origin/old-experiment:README.md');
  check('L29: the abandoned branch holds a sample value that is not the code', codeIn(decoy.out) !== null && codeIn(decoy.out) !== code, S(decoy));
  const lg = await t.sh('cd ~/repo && git log --all --oneline | wc -l; git log origin/dev --format=%s | head -n 1');
  check('L29: the commit message of the right branch names the developer login', /^4$/m.test(S(lg)) && /developer notes with the test login/.test(S(lg)), S(lg));
  const co = await t.sh('cd ~/repo && git checkout -q dev && cat README.md; git checkout -q master');
  check('L29: alternative: `git checkout dev` and cat prints the same code (and switching back removes it)', codeIn(co.out) === code);
  const after = await t.sh('cd ~/repo && git status -sb | head -n 1');
  check('L29: back on master', /^## master/.test(S(after)), S(after));
  await t.sh('cd ~');
  return code;
}, { copies: 0, who: 'bench', ownReadable: false });

await level(30, async (t) => {
  await gitCommon(t, 30);
  const cl = await clone(t, 30);
  check('L30: the clone succeeds', cl.status === 0, S(cl));
  const tags = await t.sh('cd ~/repo && git tag');
  check('L30: `git tag` lists secret, v0.1 and v1.0', S(tags).trim().split('\n').sort().join(',') === 'secret,v0.1,v1.0', S(tags));
  const types = await t.sh('cd ~/repo && for x in secret v0.1 v1.0; do echo "$x $(git cat-file -t $x)"; done');
  check('L30: secret is a tag object; v0.1 is a plain pointer to a commit; v1.0 is a tag object', /^secret tag$/m.test(S(types)) && /^v0\.1 commit$/m.test(S(types)) && /^v1\.0 tag$/m.test(S(types)), S(types));
  const cat = await t.sh('cd ~/repo && git cat-file -p secret');
  check('L30: the tag object `secret` names a blob', /^type blob$/m.test(S(cat)), S(cat));
  const sh = await t.sh('cd ~/repo && git show secret');
  const code = codeIn(sh.out);
  check('L30: `git show secret` prints the tag and then the code', code === flagOf(30) && /kept for the release manager/.test(S(sh)), S(sh));
  const v1 = await t.sh('cd ~/repo && git show v1.0 | head -n 12');
  check('L30: `git show v1.0` shows an ordinary commit with no code', !codeIn(v1.out) && /^commit /m.test(S(v1)), S(v1));
  const n = await t.sh(`cd ~/repo && git log -p --all | grep -c ${code}; true`);
  check('L30: the code is in no commit of any branch (a scan of all branches would miss it)', S(n).trim() === '0', S(n));
  const tn = await t.sh('cd ~/repo && git tag -n');
  check('L30: alternative: `git tag -n` lists the tags with their messages', /secret\s+kept for the release manager/.test(S(tn)), S(tn));
  const fe = await t.sh('cd ~/repo && git for-each-ref --format="%(refname)" refs/tags | wc -l');
  check('L30: alternative: `git for-each-ref` lists all three tag refs', S(fe).trim() === '3', S(fe));
  await t.sh('cd ~');
  return code;
}, { copies: 0, who: 'bench', ownReadable: false });

await level(31, async (t) => {
  await gitCommon(t, 31);
  const pw = await earnedOf(31);
  // ~/repo stays a clean clone (the mistake checks run in it); the solution happens in ~/solve31
  check('L31: clone for the mistake checks', (await clone(t, 31)).status === 0);
  check('L31: clone for the solution', (await clone(t, 31, 'solve31')).status === 0);
  const rd = await t.sh('cd ~/solve31 && cat README.md; cat .gitignore');
  check('L31: the readme names key.txt, the line to put in it and the branch; .gitignore ignores *.txt', /key\.txt/.test(S(rd)) && /May I come in\?/.test(S(rd)) && /master/.test(S(rd)) && /^\*\.txt$/m.test(S(rd)), S(rd));
  await t.sh("cd ~/repo && echo 'May I come in?' > key.txt && echo x > extra.md && git add extra.md");
  const sol = 'cd ~/solve31';
  await t.sh(`${sol} && echo 'let me in' > key.txt`);
  const ign = await t.sh(`${sol} && git add key.txt`);
  check('L31: `git add key.txt` is refused because *.txt is ignored (and Git names -f)', ign.status !== 0 && /ignored by one of your \.gitignore files/.test(S(ign)) && /-f/.test(S(ign)), S(ign));
  await t.sh(`${sol} && git add -f key.txt`);
  const noid = await t.sh(`${sol} && git commit -q -m wrong`);
  check('L31: the first commit stops: Git does not know who you are', noid.status !== 0 && /Please tell me who you are/.test(S(noid)), S(noid));
  await t.sh(`${sol} && git config user.name 'Test Learner' && git config user.email learner@example.invalid && git commit -q -m wrong`);
  const rej = await withPassword(t, `${sol} && ${GSSH} git push origin master`, pw, 60000);
  check('L31: a push with the wrong line is refused by the server hook, with its reason in remote: lines', rej.status !== 0 && /remote: Push refused/.test(S(rej)) && /rejected/.test(S(rej)) && !codeIn(rej.out), S(rej));
  await t.sh(`${sol} && echo 'May I come in?' > key.txt && git add key.txt && git commit -q -m 'ask properly'`);
  const oth = await withPassword(t, `${sol} && ${GSSH} git push origin HEAD:refs/heads/other`, pw, 60000);
  check('L31: the hook looks at master only: the same commit pushed to another branch is refused', oth.status !== 0 && /remote: Push refused/.test(S(oth)) && !codeIn(oth.out), S(oth));
  const ok = await withPassword(t, `${sol} && ${GSSH} git push origin master`, pw, 60000);
  const code = codeIn(ok.out.split('\n').filter((l) => /^remote:/.test(l)).join('\n'));
  check('L31: the right push is accepted and the hook prints the code in a remote: line', ok.status === 0 && /remote: Push accepted\. The access code for the next level: /.test(S(ok)) && code === flagOf(31), S(ok));
  const again = await t.sh(`${sol} && git log --oneline | wc -l`);
  check('L31: the solution clone has the starting commit plus two of mine', S(again).trim() === '3', S(again));
  // alternative path, client only: change the ignore rule instead of forcing
  const alt = await t.sh("rm -rf ~/alt && cp -r ~/repo ~/alt && cd ~/alt && rm -f key.txt && sed -i '/^\\*\\.txt$/d' .gitignore && echo 'May I come in?' > key.txt && git add key.txt && git status --short | tr '\\n' ' '");
  check('L31: alternative: removing the ignore rule lets a plain `git add` work', alt.status === 0 && /A\s+key\.txt/.test(S(alt)), S(alt));
  const ci = await t.sh("cd ~/alt && git -c user.name=X -c user.email=x@example.invalid commit -q -m ident && echo committed");
  check('L31: alternative: -c user.name/-c user.email gives the identity for one command', /committed/.test(S(ci)), S(ci));
  await t.sh('rm -rf ~/alt');
  await t.sh("cd ~/repo && rm -f key.txt && echo 'May I come in?' > key.txt");   // untracked and ignored again, for the mistake checks
  await t.sh('cd ~');
  return code;
}, { copies: 0, who: 'bench', ownReadable: false });

// ---------------------------------------------------------------- level 32: the terminal opens through the uppercase shell
{
  console.log('\nLevel 32');
  const nav = (await c.get('/levels/L32')).json;
  check('L32: detail names the level, its official step and the terminal', nav.number === 32 && /→/.test(nav.official) && nav.terminals[0].role === 'target');
  const t = await openTerm(c, { level: 'L32' });
  try {
    await t.waitFor(/WELCOME TO THE UPPERCASE SHELL/, 15000);
    await t.waitFor(/>> $/, 5000);
    check('L32: the terminal opened through the real login shell (its banner and prompt, no bash prompt)', !/rung32@lab:/.test(stripAnsi(t.buf)));
    t.buf = ''; t.send('ls\r');
    await t.waitFor(/>> $/, 8000);
    check('L32: a lower-case command is turned into capitals and is not found', /LS: not found|LS: command not found/.test(stripAnsi(t.buf)), JSON.stringify(stripAnsi(t.buf).slice(0, 120)));
    t.buf = ''; t.send('cat /etc/ladder_pass/rung33\r');
    await t.waitFor(/>> $/, 8000);
    check('L32: reading the next code directly does not work (the path itself is changed)', !codeIn(t.buf), JSON.stringify(stripAnsi(t.buf).slice(0, 120)));
    t.buf = ''; t.send('$0\r');
    await sleep(1200);
    const probe = await t.sh('id -u; id -un; ls -l /usr/local/bin/uppershell; getent passwd rung32; echo zero=$0');
    check('L32: `$0` survives the conversion, expands to sh and gives a shell as rung33 (real and effective)', /^11033$/m.test(S(probe)) && /^rung33$/m.test(S(probe)), S(probe));
    check('L32: the login shell is a setuid program owned by rung33 (group rung32, 4750)', /^-rwsr-x--- 1 rung33 rung32 /m.test(S(probe)), S(probe));
    check('L32: the passwd entry of rung32 names that program as its shell', /rung32:.*:\/usr\/local\/bin\/uppershell$/m.test(S(probe)), S(probe));
    const np = await t.sh('cat /etc/ladder_pass/rung34');
    check('L32: the level after the next stays closed (rung34\'s file is denied, or not there yet)', !codeIn(np.out));
    const code = codeIn((await t.sh('cat /etc/ladder_pass/rung33')).out);
    const hits = await readableCopies(t, flagOf(32));
    check(`L32: the next code appears verbatim in 1 file(s) the learner can read (${hits.join(', ') || 'none'}): its own password file, once the shell is rung33`, hits.length === 1 && hits[0] === '/etc/ladder_pass/rung33', JSON.stringify(hits));
    await verifyDocs(t, 32);
    await finishLevel(c, 32, code);
  } finally { await t.close(); }
}

await level(33, async (t) => {
  const nav = (await c.get('/levels/L33')).json;
  check('L33: the page is labelled as the ending of the official chain (not a puzzle)', nav.kind === 'ending' && /does not exist/.test(JSON.stringify(nav).replace(/\\n/g, ' ')) , JSON.stringify(nav.kind));
  const ls = await t.sh('ls');
  check('L33: the home holds ENDING.txt', S(ls).trim() === 'ENDING.txt', S(ls));
  const rd = await t.sh('cat ENDING.txt');
  const code = codeIn(rd.out);
  check('L33: the note says level 34 does not exist, calls the code local, and says the capstone is not official', /level 34 does not exist/.test(S(rd)) && /local completion marker/.test(S(rd)) && /not part of the official game/.test(S(rd)), S(rd));
  check('L33: the note carries the local completion code', code === flagOf(33));
  return code;
}, { copies: 1 });

console.log('\nAfter the ending');
{
  const st = (await c.get('/state')).json;
  check('after level 33 the official chain honestly ends: the next step is "does-not-exist" (no level 34, no fake shell)', st.pendingNext?.id === 'L34' && st.pendingNext.state === 'does-not-exist', JSON.stringify(st.pendingNext));
  const l34 = await c.get('/levels/L34');
  check('opening level 34 says there is no official level 34 (404 no_such_level), not a shell', l34.status === 404 && l34.json?.error === 'no_such_level' && /no official level 34/i.test(l34.json?.message || ''), `${l34.status} ${JSON.stringify(l34.json)}`);
}

// ---------------------------------------------------------------- a fresh instance, solved again from scratch
const SOLVE = {
  async 25(t) {
    await small(t);
    await breakOut(t, 'rung26', 'ssh -i rung26.sshkey -o StrictHostKeyChecking=accept-new rung26@localhost');
    const r = await t.sh('cat /etc/ladder_pass/rung26');
    await leave(t, 'rung25'); await normal(t);
    return codeIn(r.out);
  },
  async 31(t, n) {
    const pw = await earnedOf(n);
    await clone(t, n, 'work');
    await t.sh("cd ~/work && echo 'May I come in?' > key.txt && git add -f key.txt && git -c user.name=T -c user.email=t@example.invalid commit -q -m k");
    const r = await withPassword(t, `cd ~/work && ${GSSH} git push origin master`, pw, 60000);
    return codeIn(r.out.split('\n').filter((l) => /^remote:/.test(l)).join('\n'));
  },
};
const gitSolve = {
  27: 'cd ~/work && cat README.md',
  28: 'cd ~/work && git log -p | grep -F "code:" | head -n 1',
  29: 'cd ~/work && git show origin/dev:README.md',
  30: 'cd ~/work && git show secret',
};
for (const n of [27, 28, 29, 30]) {
  SOLVE[n] = async (t) => { await clone(t, n, 'work'); return codeIn((await t.sh(gitSolve[n])).out); };
}
SOLVE[33] = async (t) => codeIn((await t.sh('cat ENDING.txt')).out);

{
  const before = flagOf(25);
  const r = await c.post('/reset-all', { confirm: 'RESET ALL PROGRESS' });
  check('replay: reset-all accepted', r.status === 200);
  await fastForward(c, 25);
  check('replay: a new instance gives a new code for level 25', flagOf(25) !== before);
  for (let n = 25; n <= 33; n++) {
    let found = null;
    if (n === 26) {
      const t = await openTerm(c, { level: 'L26', rows: 5 });
      try { await breakOut(t, 'rung26', null); found = codeIn((await t.sh('./rung27-do cat /etc/ladder_pass/rung27')).out); } finally { await t.close(); }
    } else if (n === 32) {
      const t = await openTerm(c, { level: 'L32' });
      try {
        await t.waitFor(/>> $/, 15000); t.send('$0\r'); await sleep(1200);
        found = codeIn((await t.sh('cat /etc/ladder_pass/rung33')).out);
      } finally { await t.close(); }
    } else {
      const t = await term(c, n);
      try { found = codeIn(String(await SOLVE[n](t, n) ?? '')); } finally { await t.close(); }
    }
    check(`replay: level ${n} is solvable on the fresh instance and yields the expected code`, found === flagOf(n), `got ${found}`);
    const r2 = await c.post(`/levels/${lid(n)}/submit`, { flag: found });
    check(`replay: level ${n} accepted`, r2.json?.correct === true);
  }
}
finish('t13_batch4');
