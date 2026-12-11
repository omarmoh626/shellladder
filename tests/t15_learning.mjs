// Milestone C1: Guided/Challenge presentation, paper cards, "Explain this error", retry with explanations hidden,
// the honest progress record and review suggestions. Runs inside the app container: node /tests/t15_learning.mjs
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { newClient, raw, check, finish, sleep, stripAnsi, ORIGIN } from './lib.mjs';
import { fastForward, flagOf, codeIn, lid, term, content } from './levelkit.mjs';
import { SOLUTION } from './solutions.mjs';
import { ERROR_TABLE, explainError, computeReview, DAY } from '/app/src/learn.js';

const wdb = new DatabaseSync('/data/ladder.db');
wdb.exec('PRAGMA busy_timeout=5000');
const c = await newClient();
const put = (p, b) => c.api('PUT', p, b);
const ids = (r) => (r.json?.matches || []).map((m) => m.id);

console.log('\n== start from a clean game');
{
  const r = await c.post('/reset-all', { confirm: 'RESET ALL PROGRESS' });
  check('reset-all (confirmed) succeeds', r.status === 200, JSON.stringify(r.json));
  await sleep(5000);
  await put('/settings', { mode: 'guided', reviewEnabled: true, reviewDays: [1, 3, 7] });
}

console.log('\n== Guided and Challenge change the presentation only');
{
  const s = (await c.get('/settings')).json;
  check('the default mode is guided and the review defaults are 1, 3 and 7 days', s.mode === 'guided' && s.reviewEnabled === true && s.reviewDays.join() === '1,3,7', JSON.stringify(s));
  const g = (await c.get('/levels/L00')).json;
  check('guided: study aids are part of the level page', Array.isArray(g.concepts) && g.concepts.length && Array.isArray(g.commands) && Array.isArray(g.docs) && g.presentation.studyHidden === false);
  const l0 = await content(0);
  const gj = JSON.stringify(g);
  check('the level page never carries the solution or the debrief', !('solution' in g) && !('debrief' in g) && !gj.includes(JSON.stringify(l0.solution.text).slice(1, 40)) && l0.solution.commands.filter((x) => x.includes(' ')).every((x) => !gj.includes(x)), gj.slice(0, 120));
  const gDebrief = await c.get('/levels/L00/debrief');
  check('the debrief is closed before the level is solved', gDebrief.status === 403);

  const sw = await put('/settings', { mode: 'challenge' });
  check('mode can be switched to challenge', sw.status === 200 && sw.json.mode === 'challenge');
  const ch = (await c.get('/levels/L00')).json;
  check('challenge: concepts, commands and docs are not shown by themselves', ch.concepts === null && ch.commands === null && ch.docs === null && ch.presentation.studyHidden === true);
  check('challenge: the objective, where you are and the terminal are still there', ch.objective === g.objective && ch.context.user === g.context.user && ch.terminals.length === g.terminals.length);
  check('challenge: hints and the solution are still available on request', ch.hintTotal === 3 && ch.hints.length === 0);
  const ev0 = wdb.prepare("SELECT COUNT(*) n FROM events WHERE type='study'").get().n;
  const st = (await c.get('/levels/L00/study')).json;
  check('challenge: the study aids are one request away and are the same content', JSON.stringify(st.concepts) === JSON.stringify(g.concepts) && JSON.stringify(st.docs) === JSON.stringify(g.docs));
  check('asking for them is recorded as an event, with no judgement attached', wdb.prepare("SELECT COUNT(*) n FROM events WHERE type='study'").get().n === ev0 + 1);
  const h1 = await c.post('/levels/L00/hint');
  check('challenge: a hint can be revealed and costs nothing', h1.status === 200 && typeof h1.json.text === 'string' && h1.json.index === 1);
  const wrong = await c.post('/levels/L00/submit', { flag: 'Z'.repeat(32) });
  check('challenge: a wrong code is refused the same way', wrong.json?.correct === false);
  const ok = await c.post('/levels/L00/submit', { flag: flagOf(0) });
  check('challenge: the very same code completes the level (nothing about the answer changed)', ok.json?.correct === true && ok.json?.newlyCompleted === true);
  const dCh = (await c.get('/levels/L00/debrief')).json;
  await put('/settings', { mode: 'guided' });
  const dGu = (await c.get('/levels/L00/debrief')).json;
  check('the debrief is identical in both modes', JSON.stringify(dCh) === JSON.stringify(dGu));
  for (const bad of ['easy', '', 7, null]) {
    const r = await put('/settings', { mode: bad });
    check(`an invalid mode ${JSON.stringify(bad)} is refused`, r.status === 400);
  }
  check('the mode survives a refused change', (await c.get('/settings')).json.mode === 'guided');
}

console.log('\n== paper cards (copy onto paper; nothing is stored)');
{
  await fastForward(c, 1);
  const early = await c.get('/levels/L01/card');
  check('the reflection card is not offered before the level is finished', early.status === 403, JSON.stringify(early.json));
  const l1 = await content(1);
  const t = await term(c, 1);
  const r = await t.sh(SOLUTION[1]);
  const code = codeIn(r.out);
  check('L01 solved through its real mechanic for the card test', code === flagOf(1));
  const hint1 = await c.post('/levels/L01/hint');
  check('one hint was shown before L01 was solved (it must stay part of the record)', hint1.json.index === 1);
  const done = await c.post('/levels/L01/submit', { flag: code });
  check('L01 accepted', done.json?.correct === true && done.json?.newlyCompleted === true);
  const card = await c.get('/levels/L01/card');
  const text = card.json?.text || '';
  const order = ['Goal:', 'Evidence:', 'Command:', 'Why it worked:', 'Mistake:', 'Next test:', 'Defensive lesson:'].map((k) => text.indexOf(k));
  check('the card has the seven headings in the specified order', order.every((x) => x >= 0) && order.every((x, i) => i === 0 || x > order[i - 1]), JSON.stringify(order));
  check('the card carries this level\'s own question plus a prediction question', text.includes(l1.debrief.question.replace(/`/g, '')) && /Predict/.test(text));
  check('the card does not hand out the code or the solution commands', !text.includes(flagOf(1)) && !text.includes(SOLUTION[1]), text.slice(0, 80));
  const inv = (await c.get('/cards/investigation')).json?.text || '';
  check('the investigation card has the six questions', [1, 2, 3, 4, 5, 6].every((i) => inv.includes(`${i}. `)) && /identity, host and directory/.test(inv));
  const reveal = await c.post('/levels/L02/solution', { confirm: true });
  check('revealing a solution also opens the card (no penalty, just a record)', reveal.status === 200 && (await c.get('/levels/L02/card')).status === 200);

  let anyNotes = false;
  for (const p of ['/notes', '/journal', '/export', '/notes/L01', '/levels/L01/notes', '/levels/L01/journal', '/levels/L01/export']) {
    const g = await c.get(p); const q = await c.post(p, { text: 'x' });
    if (g.status !== 404 || q.status !== 404) anyNotes = true;
  }
  check('there is no notes, journal or export endpoint', !anyNotes);
  const html = (await raw({ path: '/', headers: { Cookie: c.cookie } })).text;
  const js = (await raw({ path: '/app.js', headers: { Cookie: c.cookie } })).text;
  check('the page has no notes editor: its only free-text area is the paste box of "Explain this error"', !/<textarea/i.test(html) && (js.match(/el\('textarea'/g) || []).length === 1 && /id: 'err-in'/.test(js));
  await t.close();
}

console.log('\n== "Explain this error": real messages from real commands');
{
  await fastForward(c, 1);
  const t = await term(c, 0);
  const explain = async (label, cmd, want, { several = false, ms } = {}) => {
    const out = await t.sh(cmd, ms || 15000);
    const text = stripAnsi(out.out);
    const r = await c.post('/explain-error', { text });
    const got = ids(r);
    check(`${label}: ${want.join('+')} recognised from the real output`, r.status === 200 && want.every((w) => got.includes(w)) && r.json.unknown === false, `${JSON.stringify(text.slice(0, 160))} -> ${got.join()}`);
    if (several) check(`${label}: says several causes are possible`, r.json.matches.some((m) => want.includes(m.id) && m.certainty === 'several'));
    return r;
  };
  await explain('read a file you may not read', 'cat /etc/ladder_pass/rung01', ['perm-read'], { several: true });
  await explain('list a folder you may not read', 'ls /root', ['perm-read']);
  await explain('enter a folder you may not enter', 'cd /root', ['perm-cd'], { several: true });
  await explain('create in a folder you may not write', 'mkdir /x', ['perm-create']);
  await explain('run a file without the execute bit', "printf 'echo hi\\n' > /tmp/ne.sh; /tmp/ne.sh", ['perm-denied-shell'], { several: true });
  await explain('a command that does not exist', 'nosuchcmd', ['cmd-not-found']);
  await explain('a file that does not exist', 'cat nosuch', ['no-such-file']);
  await explain('a directory used as a file', 'cat ~', ['is-dir']);
  await explain('a file used as a directory', 'cd /etc/passwd', ['not-dir']);
  await explain('a name that already exists', 'mkdir /tmp', ['file-exists']);
  await explain('a word read as an option', 'cat --bad', ['bad-option']);
  await explain('an empty variable as a redirect target', 'echo hi > $UNSET_FOR_TEST', ['ambiguous-redirect']);
  await explain('a quote that is never closed', "bash -c 'echo \"x'", ['unexpected-eof']);
  await explain('a syntax error', "bash -c 'if then'", ['syntax-error']);
  await explain('data fed to the wrong decompressor', 'echo x | gzip -dc', ['not-compressed']);
  await explain('text that is not base64', "echo '!!!' | base64 -d", ['base64-invalid']);
  await explain('grep stops at binary data', 'grep x /bin/ls', ['binary-matches']);
  await explain('chmod on a file you do not own', 'chmod 644 /etc/passwd', ['op-not-permitted']);
  await explain('a binary that cannot be executed', 'head -c 200 /bin/ls > /tmp/ef; chmod +x /tmp/ef; /tmp/ef', ['exec-format']);
  await explain('a script with a Windows line ending', "printf '#!/bin/bash\\r\\necho hi\\r\\n' > /tmp/crlf.sh; chmod +x /tmp/crlf.sh; /tmp/crlf.sh", ['script-interp']);
  await explain('a name that does not resolve', 'ssh -o BatchMode=yes nosuchhost.invalid true', ['dns']);
  await explain('nothing listening on the port', 'ssh -o BatchMode=yes -p 9 localhost true', ['conn-refused']);
  await explain('git outside a repository', 'git status', ['git-not-repo']);
  await explain('git commit without an identity, and an ignored file', 'd=$(mktemp -d); cd "$d"; git init -q .; echo hi > a; echo "*.txt" > .gitignore; echo x > k.txt; git add k.txt; git add a; git commit -qm x', ['git-ignored', 'git-identity']);
  await explain('git does not know that name', 'git checkout nosuchbranch', ['git-pathspec']);
  await explain('a server hook says no', "b=$(mktemp -d); git init -q --bare \"$b\"; printf '#!/bin/sh\\necho nope >&2\\nexit 1\\n' > \"$b/hooks/pre-receive\"; chmod +x \"$b/hooks/pre-receive\"; git -c user.name=a -c user.email=a@b.invalid commit -qm y; git push \"$b\" HEAD:master", ['git-hook-declined']);
  await t.send('cd ~\n');
  await t.close();

  // unknown text is declared unknown, not guessed
  const unk = await c.post('/explain-error', { text: 'zorp: quux frobnicated the widget' });
  check('a message that is not in the table is reported as not recognised, with no guess', unk.json.unknown === true && unk.json.matches.length === 0 && /not guess/.test(unk.json.note));
  const generic = await c.post('/explain-error', { text: 'Permission denied' });
  check('a bare "Permission denied" is shown as having several possible causes and names no single one', generic.json.matches.length === 1 && generic.json.matches[0].id === 'perm-denied-generic' && generic.json.matches[0].certainty === 'several' && /cannot tell/.test(generic.json.matches[0].explain));
  const mixed = await c.post('/explain-error', { text: 'cat: x: No such file or directory\nzorp: unknown thing' });
  check('lines that are not recognised are counted, the others are still explained', mixed.json.unmatchedLines === 1 && ids(mixed).includes('no-such-file'));

  // the table itself
  const SAMPLE = {
    'ssh-key-perms': '@         WARNING: UNPROTECTED PRIVATE KEY FILE!          @',
    'ssh-hostkey-changed': '@    WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!     @',
    'ssh-too-many': 'Received disconnect from 127.0.0.1 port 22:2: Too many authentication failures',
    'ssh-auth-failed': 'rung14@localhost: Permission denied (publickey,password).',
    'conn-refused': 'nc: connect to localhost (127.0.0.1) port 9 (tcp) failed: Connection refused',
    'conn-timeout': 'ssh: connect to host 10.255.255.1 port 22: Connection timed out',
    'dns': 'ssh: Could not resolve hostname nosuchhost.invalid: Name or service not known',
    'conn-closed': 'kex_exchange_identification: read: Connection reset by peer',
    'openssl-verify': 'verify error:num=18:self-signed certificate',
    'git-ignored': 'The following paths are ignored by one of your .gitignore files:',
    'git-identity': '*** Please tell me who you are.',
    'git-not-repo': 'fatal: not a git repository (or any of the parent directories): .git',
    'git-pathspec': "error: pathspec 'x' did not match any file(s) known to git",
    'git-hook-declined': ' ! [remote rejected] HEAD -> master (pre-receive hook declined)',
    'git-remote-read': 'fatal: Could not read from remote repository.',
    'perm-create': "mkdir: cannot create directory '/x': Permission denied",
    'perm-read': 'cat: f: Permission denied',
    'perm-cd': 'bash: cd: /root: Permission denied',
    'perm-denied-shell': 'bash: ./x: Permission denied',
    'op-not-permitted': "chmod: changing permissions of '/etc/passwd': Operation not permitted",
    'perm-denied-generic': 'Permission denied',
    'cmd-not-found': 'bash: foo: command not found',
    'script-interp': 'bash: ./c.sh: cannot execute: required file not found',
    'exec-format': 'bash: ./bin.x: cannot execute binary file: Exec format error',
    'is-dir': 'cat: /home/u1: Is a directory',
    'not-dir': 'bash: cd: f2: Not a directory',
    'file-exists': "mkdir: cannot create directory 'd1': File exists",
    'no-such-file': 'cat: nosuch: No such file or directory',
    'bad-option': "cat: unrecognized option '--bad'",
    'ambiguous-redirect': 'bash: $f: ambiguous redirect',
    'syntax-error': "s.sh: line 1: syntax error near unexpected token `then'",
    'unexpected-eof': "bash: -c: line 1: unexpected EOF while looking for matching `\"'",
    'not-compressed': 'gzip: stdin: not in gzip format',
    'base64-invalid': 'base64: invalid input',
    'binary-matches': 'grep: /bin/ls: binary file matches',
    'broken-pipe': 'write error: Broken pipe',
    'su-failed': 'su: Authentication failure',
    'arg-too-long': 'bash: /bin/ls: Argument list too long',
    'read-only': 'touch: cannot touch /x: Read-only file system',
    'bad-substitution': 'bash: ${x^^}: bad substitution',
  };
  const missing = ERROR_TABLE.filter((e) => !SAMPLE[e.id]).map((e) => e.id);
  check('every entry of the table has a sample line in this test', missing.length === 0, missing.join());
  const wrongFirst = ERROR_TABLE.filter((e) => explainError(SAMPLE[e.id]).matches[0]?.id !== e.id).map((e) => e.id);
  check('each sample line is explained by its own entry (order of the table is right)', wrongFirst.length === 0, wrongFirst.join());
  check('table ids are unique and each entry has an explanation and a certainty', new Set(ERROR_TABLE.map((e) => e.id)).size === ERROR_TABLE.length && ERROR_TABLE.every((e) => e.explain.length > 40 && ['specific', 'several'].includes(e.certainty) && Array.isArray(e.checks)));
}

console.log('\n== "Explain this error": limits, storage and safety');
{
  const marker = 'MARKER_' + Math.random().toString(36).slice(2) + '_ZZ';
  const r = await c.post('/explain-error', { text: `cat: ${marker}: No such file or directory` });
  check('the text is looked up', r.status === 200 && ids(r).includes('no-such-file'));
  wdb.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  const bytes = fs.readFileSync('/data/ladder.db').toString('latin1') + (fs.existsSync('/data/ladder.db-wal') ? fs.readFileSync('/data/ladder.db-wal').toString('latin1') : '');
  check('what was pasted is not stored anywhere in the database', !bytes.includes(marker));
  check('empty input is refused with a reason', (await c.post('/explain-error', { text: '   ' })).status === 400);
  check('input over 4000 characters is refused with a reason', (await c.post('/explain-error', { text: 'x'.repeat(4001) })).status === 400);
  check('input that is not text is refused', (await c.post('/explain-error', { text: { a: 1 } })).status === 400);
  const html = await c.post('/explain-error', { text: "<img src=x onerror=alert(1)>: No such file or directory" });
  check('markup is only echoed as data inside JSON (the page renders it as text)', html.json.matches[0].line.includes('<img') && /application\/json/.test(html.headers['content-type']));
  const noCookie = await raw({ method: 'POST', path: '/api/explain-error', headers: { Origin: ORIGIN }, body: { text: 'x' } });
  check('without the session cookie the endpoint answers 401', noCookie.status === 401);
  const badOrigin = await raw({ method: 'POST', path: '/api/explain-error', headers: { Cookie: c.cookie, Origin: 'http://evil.example' }, body: { text: 'x' } });
  check('with a foreign Origin the endpoint answers 403', badOrigin.status === 403);
  const retryNoCookie = await raw({ method: 'POST', path: '/api/levels/L01/retry', headers: { Origin: ORIGIN }, body: { confirm: true } });
  check('retry also needs the session cookie', retryNoCookie.status === 401);
}

console.log('\n== retry with the explanations hidden, and the honest record');
{
  const t0 = await c.post('/levels/L02/retry', { confirm: true });
  check('a retry of a level that is not solved is refused', t0.status === 409 && t0.json.error === 'not_completed');
  const noConfirm = await c.post('/levels/L01/retry', {});
  check('a retry needs confirmation', noConfirm.status === 400);
  // before the retry: one hint shown in the first run
  const before = (await c.get('/levels/L01')).json.progress;
  check('the first run used one hint and no solution', before.hintsUsed === 1 && before.solutionRevealed === false);
  const instBefore = wdb.prepare('SELECT instance FROM progress WHERE level_id=?').get('L01').instance;

  const st = await c.post('/levels/L01/retry', { confirm: true, style: 'closed-notes' });
  check('the retry starts and says progress is kept', st.status === 200 && st.json.progressKept === true && st.json.progress.retry.active === true, JSON.stringify(st.json));
  const d = (await c.get('/levels/L01')).json;
  check('in a retry the study aids and earlier hints are hidden, whatever the mode', d.presentation.retrying === true && d.concepts === null && d.hints.length === 0);
  check('in a retry the debrief and the card are closed', (await c.get('/levels/L01/debrief')).status === 403 && (await c.get('/levels/L01/card')).status === 403);
  check('the first solve and the level stay marked as completed during the retry', d.progress.completed === true && (await c.get('/state')).json.levels.find((l) => l.id === 'L01').completed === true);
  check('the next level stays unlocked during a retry', (await c.get('/levels/L02')).status === 200);

  const t = await term(c, 1);
  const r = await t.sh(SOLUTION[1]);
  const code = codeIn(r.out);
  check('the level was recreated and the real mechanic works again (same credential)', code === flagOf(1));
  const wrong = await c.post('/levels/L01/submit', { flag: 'Q'.repeat(32) });
  check('a wrong code during a retry changes nothing', wrong.json.correct === false && (await c.get('/levels/L01')).json.presentation.retrying === true);
  const fin = await c.post('/levels/L01/submit', { flag: code });
  check('the right code finishes the retry and is recorded as a retry, not as a new first solve', fin.json.correct === true && fin.json.retryCompleted === true && fin.json.newlyCompleted === false, JSON.stringify(fin.json));
  await t.close();
  const after = (await c.get('/levels/L01')).json;
  check('afterwards the explanations are back', after.presentation.retrying === false && (await c.get('/levels/L01/debrief')).status === 200 && (await c.get('/levels/L01/card')).status === 200);
  check('the retry counts as done with no in-app help and no outside help', after.progress.retries.count === 1 && after.progress.retries.withoutHelp === 1);
  check('the earlier hint count and completion time were not touched', after.progress.hintsUsed === before.hintsUsed && after.progress.completedAt === before.completedAt);
  const rows = wdb.prepare('SELECT kind, hints_used, solution_revealed, outside_help, style, instance FROM completions WHERE level_id=? ORDER BY id').all('L01');
  check('the history keeps both records: the first solve (1 hint) and the retry (no hints, closed-notes)',
    rows.length === 2 && rows[0].kind === 'first' && rows[0].hints_used === 1 && rows[1].kind === 'retry' && rows[1].hints_used === 0 && rows[1].style === 'closed-notes', JSON.stringify(rows));
  check('the instance (the credentials) did not change through the retry', wdb.prepare('SELECT instance FROM progress WHERE level_id=?').get('L01').instance === instBefore && rows.every((x) => x.instance === instBefore));

  // second retry: uses a hint and a solution reveal; third: self-reported outside help
  await c.post('/levels/L01/retry', { confirm: true, style: 'open-notes' });
  const h = await c.post('/levels/L01/hint');
  check('in a retry hints start again from the first one', h.json.index === 1);
  const sol = await c.post('/levels/L01/solution', { confirm: true });
  check('the solution can be revealed during a retry', sol.status === 200);
  check('a retry does not mark the original run as "solution revealed"', (await c.get('/levels/L01')).json.progress.solutionRevealed === before.solutionRevealed);
  const fin2 = await c.post('/levels/L01/submit', { flag: flagOf(1) });
  check('retry 2 is recorded as having used help', fin2.json.retryCompleted === true);
  const p2 = (await c.get('/levels/L01')).json.progress;
  check('retries: 2 in total, 1 of them without any help', p2.retries.count === 2 && p2.retries.withoutHelp === 1, JSON.stringify(p2.retries));
  const bad = await c.post('/levels/L01/outside-help', { value: 'yes' });
  check('the outside-help flag only takes true or false', bad.status === 400);
  await c.post('/levels/L01/retry', { confirm: true, style: 'open-notes' });
  const flag = await c.post('/levels/L01/outside-help', { value: true });
  check('outside help is set only when the learner says so', flag.json.progress.outsideHelp === true);
  await c.post('/levels/L01/submit', { flag: flagOf(1) });
  const p3 = (await c.get('/levels/L01')).json.progress;
  const rows3 = wdb.prepare("SELECT outside_help, hints_used, solution_revealed FROM completions WHERE level_id='L01' AND kind='retry' ORDER BY id").all();
  check('retry 3 is recorded with the self-reported outside help, and does not count as "no help"', rows3[2].outside_help === 1 && p3.retries.count === 3 && p3.retries.withoutHelp === 1, JSON.stringify(rows3));
  check('retry 2 recorded its hint and its solution reveal', rows3[1].hints_used === 1 && rows3[1].solution_revealed === 1);
  const cancel = await c.post('/levels/L01/retry', { confirm: true });
  const canc = await c.post('/levels/L01/retry', { cancel: true });
  check('a retry can be cancelled and nothing is recorded for it', cancel.status === 200 && canc.status === 200 && canc.json.progress.retry.active === false
    && wdb.prepare("SELECT COUNT(*) n FROM completions WHERE level_id='L01'").get().n === 4);
  const rec = (await c.get('/record')).json;
  const l1 = rec.levels.find((x) => x.id === 'L01');
  check('the record lists what happened and says it does not measure understanding', /does not measure/.test(rec.note) && l1.retries.count === 3);
  check('the record never uses the word mastery', !/master/i.test(JSON.stringify(rec)));
}

console.log('\n== review suggestions (pure schedule)');
{
  const now = 1_000_000_000;
  const firsts = [{ level_id: 'L01', ts: now - 2 * DAY }, { level_id: 'L02', ts: now - 9 * DAY }, { level_id: 'L03', ts: now - 100 }];
  const v = computeReview({ firsts, done: [], days: [1, 3, 7], now });
  check('after 2 days only the 1-day step is due; after 9 days only the latest step (7 days)', v.due.find((x) => x.id === 'L01')?.step === 0 && v.due.find((x) => x.id === 'L02')?.step === 2 && v.due.length === 2, JSON.stringify(v.due));
  check('a level solved moments ago is only upcoming, in the right order', v.upcoming[0].id === 'L03' && !v.due.some((x) => x.id === 'L03'));
  const exact = computeReview({ firsts: [{ level_id: 'L05', ts: now - DAY }], done: [], days: [1, 3, 7], now });
  check('exactly one day later counts as due', exact.due.length === 1 && exact.due[0].step === 0);
  const doneV = computeReview({ firsts, done: [{ level_id: 'L01', step: 0 }, { level_id: 'L02', step: 2 }, { level_id: 'L02', step: 1 }, { level_id: 'L02', step: 0 }], days: [1, 3, 7], now });
  check('steps that were done are not offered again', doneV.due.length === 0);
  check('review can be switched off', computeReview({ firsts, done: [], days: [1, 3, 7], now, enabled: false }).due.length === 0);
}

console.log('\n== review suggestions through the app');
{
  const bads = [[1, 3], [3, 1, 7], [-1, 3, 7], [1, 3, 400], [1.5, 3, 7], 'x', [1, 3, '7']];
  for (const b of bads) check(`review days ${JSON.stringify(b)} are refused`, (await put('/settings', { reviewDays: b })).status === 400);
  check('reviewEnabled must be true or false', (await put('/settings', { reviewEnabled: 'yes' })).status === 400);
  check('the defaults survive the refused changes', (await c.get('/settings')).json.reviewDays.join() === '1,3,7');
  const now0 = (await c.get('/review')).json;
  check('right after solving, nothing is due and the next dates are listed', now0.enabled === true && now0.due.length === 0 && now0.upcoming.length > 0);
  // make the first solves look older, through the database the app itself uses
  const age = (id, days) => wdb.prepare("UPDATE completions SET ts = ts - ? WHERE level_id=? AND kind='first'").run(days * DAY, id);
  age('L00', 2); age('L01', 4);
  const r1 = (await c.get('/review')).json;
  check('a level solved 2 days ago is due at its 1-day step; one solved 4 days ago at its 3-day step',
    r1.due.find((x) => x.id === 'L00')?.step === 0 && r1.due.find((x) => x.id === 'L01')?.step === 1, JSON.stringify(r1.due));
  check('each suggestion names the level and says how many days it is', r1.due.every((x) => x.title && x.number !== null && x.afterDays >= 1));
  const done = await c.post('/review/L00/done', { style: 'open-notes' });
  check('marking one as looked at again removes it, not the other', !done.json.due.some((x) => x.id === 'L00') && done.json.due.some((x) => x.id === 'L01'));
  const dbrow = wdb.prepare("SELECT style, step FROM reviews WHERE level_id='L00'").all();
  check('the style (open notes) is recorded with the review', dbrow.length === 1 && dbrow[0].style === 'open-notes');
  check('an unknown level cannot be marked', (await c.post('/review/L99/done', {})).status === 404);
  // finishing a retry counts as a review
  const stR = await c.post('/levels/L01/retry', { confirm: true, style: 'closed-notes' });
  await c.post('/levels/L01/submit', { flag: flagOf(1) });
  check('finishing a retry marks that review as done', stR.status === 200 && !(await c.get('/review')).json.due.some((x) => x.id === 'L01'));
  // settings are adjustable and can switch it off
  const s2 = await put('/settings', { reviewDays: [0, 0, 0] });
  check('the days are adjustable', s2.json.reviewDays.join() === '0,0,0');
  const r0 = (await c.get('/review')).json;
  check('with 0 days every solved level is due at once (only the first of each level shown)', r0.due.length >= 1 && new Set(r0.due.map((x) => x.id)).size === r0.due.length, JSON.stringify(r0.due));
  await put('/settings', { reviewEnabled: false });
  check('switched off, nothing is suggested', (await c.get('/review')).json.due.length === 0 && (await c.get('/review')).json.enabled === false);
  await put('/settings', { reviewEnabled: true, reviewDays: [1, 3, 7] });
  const sources = ['/app/src/server.js', '/app/src/game.js', '/app/src/learn.js'].map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  check('the app has no notification, e-mail or outbound request code for reviews', !/nodemailer|sendMail|fetch\(|https?\.request|webhook|node-cron/i.test(sources));
}

console.log('\n== a full reset keeps the history in the archive and the preferences');
{
  await put('/settings', { mode: 'challenge' });
  const r = await c.post('/reset-all', { confirm: 'RESET ALL PROGRESS' });
  check('reset-all (confirmed) succeeds', r.status === 200 && /^ladder-pre-reset-all-/.test(r.json.backup));
  const arch = wdb.prepare("SELECT data FROM archive WHERE reason='reset-all' ORDER BY id DESC LIMIT 1").get();
  const data = JSON.parse(arch.data);
  check('the archive holds the completion history and the review records', data.completions.length >= 5 && data.completions.some((x) => x.kind === 'retry') && data.reviews.length >= 2, `${data.completions.length} completions, ${data.reviews.length} reviews`);
  check('the live tables start empty again', wdb.prepare('SELECT COUNT(*) n FROM completions').get().n === 0 && wdb.prepare('SELECT COUNT(*) n FROM reviews').get().n === 0);
  check('the display preferences are not progress and stay as they were', (await c.get('/settings')).json.mode === 'challenge');
  await put('/settings', { mode: 'guided' });
}

finish('t15_learning');
