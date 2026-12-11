// Batch 1: levels 1-8, each solved through the real mechanic from its own user's terminal (real PTY over WebSocket).
import { newClient, check, finish, stripAnsi, sleep } from './lib.mjs';
import { fastForward, term, finishLevel, verifyMistakes, readableCopies, isolation, codeIn, flagOf, passwordOf, lid, PROMPT } from './levelkit.mjs';
import { SOLUTION } from './solutions.mjs';

const c = await newClient();
await fastForward(c, 1);

async function level(n, body) {
  console.log(`\nLevel ${n}`);
  const t = await term(c, n);
  try {
    const nav = (await c.get(`/levels/${lid(n)}`)).json;
    check(`L${n}: detail names the level, its official step and the terminal`, nav.number === n && /→/.test(nav.official) && nav.terminals[0].role === 'target');
    await isolation(t, n);
    const found = await body(t);
    const copies = await readableCopies(t, flagOf(n));
    check(`L${n}: the next code is only in files the level hands out (${copies.join(', ') || 'none'})`, copies.length >= 1 && copies.length <= 1, JSON.stringify(copies));
    await verifyMistakes(t, n);
    await finishLevel(c, n, found);
  } finally { await t.close(); }
}

await level(1, async (t) => {
  const ls = await t.sh('ls -1');
  check('L1: the only visible file is named - (a single dash)', stripAnsi(ls.out).trim() === '-', JSON.stringify(ls.out));
  const bad = await t.sh('cat - < /dev/null');
  check('L1: cat - reads standard input (end of input, no output, no error)', bad.status === 0 && stripAnsi(bad.out).trim() === '');
  const dd = await t.sh('cat -- - < /dev/null');
  check('L1: even after -- a lone dash is still standard input', dd.status === 0 && stripAnsi(dd.out).trim() === '');
  const r = await t.sh(SOLUTION[1]);
  const code = codeIn(r.out);
  for (const alt of ['cat < ./-', 'cat /home/rung01/-', 'head -n 1 ./-', 'cat ~/-']) {
    const a = await t.sh(alt);
    check(`L1: alternative "${alt}" prints the same code`, codeIn(a.out) === code);
  }
  return code;
});

await level(2, async (t) => {
  const ls = await t.sh('ls -A');
  check('L2: the file name has spaces and starts with two dashes', stripAnsi(ls.out).includes('--spaces in this filename--'));
  const r = await t.sh(SOLUTION[2]);
  const code = codeIn(r.out);
  for (const alt of ["cat './--spaces in this filename--'", 'cat ./*filename--', "cat < '--spaces in this filename--'", 'cat -- *filename--']) {
    const a = await t.sh(alt);
    check(`L2: alternative \`${alt}\` prints the same code`, codeIn(a.out) === code, stripAnsi(a.out).slice(0, 80));
  }
  const tab = await (async () => { t.buf = ''; t.send("cat ./--sp\t"); await sleep(500); const shown = stripAnsi(t.buf); t.send('\x03'); await sleep(200); return shown; })();
  check('L2: Tab completion writes the escaped name (backslashes before the spaces)', /--spaces\\ in\\ this\\ filename--/.test(tab), JSON.stringify(tab));
  return code;
});

await level(3, async (t) => {
  const plain = await t.sh('ls inhere');
  check('L3: plain ls shows nothing in inhere', plain.status === 0 && stripAnsi(plain.out).trim() === '');
  const all = await t.sh('ls -la inhere');
  check('L3: ls -la shows the dot file', /\.unlisted/.test(all.out));
  const mode = await t.sh('stat -c "%a %U %G" inhere/.unlisted');
  check('L3: hidden is not protected: it is a normal 640 file readable through the group', /^640 rung04 rung03$/m.test(stripAnsi(mode.out)), stripAnsi(mode.out));
  const code = codeIn((await t.sh(SOLUTION[3])).out);
  for (const alt of ['cat inhere/.*', 'cd inhere && cat .unlisted; cd ..', 'find inhere -type f -exec cat {} +', 'cat "$(ls -A -d inhere/* inhere/.[!.]*  2>/dev/null | head -n 1)"']) {
    const a = await t.sh(alt);
    check(`L3: alternative \`${alt}\` also reaches the code`, codeIn(a.out) === code, stripAnsi(a.out).slice(0, 100));
  }
  return code;
});

await level(4, async (t) => {
  const typed = stripAnsi((await t.sh('cd inhere && file ./*; cd ..')).out);
  const textLines = typed.split('\n').filter((l) => /ASCII text/.test(l));
  check('L4: exactly one of the ten files is reported as text', textLines.length === 1, JSON.stringify(textLines));
  const esc = await t.sh("grep -lP '\\x1b\\(0' inhere/-file* | wc -l");
  check('L4: several of the other files contain a terminal control sequence (ESC ( 0, a character-set switch)', Number(stripAnsi(esc.out).trim()) >= 2, stripAnsi(esc.out));
  const r = await t.sh(SOLUTION[4]);
  const code = codeIn(r.out);
  const rs = await t.sh('reset; echo reset-done');
  check('L4: reset runs and the terminal keeps working afterwards', /reset-done/.test(rs.out) && rs.status === 0);
  for (const alt of ['file inhere/./-file* | grep text', 'grep -I -h . inhere/-file*', 'find inhere -type f -exec file {} + | grep -c text']) {
    const a = await t.sh(alt);
    check(`L4: alternative \`${alt}\` works`, /\b1\b|[A-Za-z0-9]{32}|ASCII text/.test(stripAnsi(a.out)), stripAnsi(a.out).slice(0, 100));
  }
  return code;
});

await level(5, async (t) => {
  const n = (cmd) => t.sh(cmd).then((r) => Number(stripAnsi(r.out).trim().split('\n').pop()));
  check('L5: there are 100 files under inhere in 20 directories', (await n('find inhere -type f | wc -l')) === 100 && (await n('find inhere -mindepth 1 -type d | wc -l')) === 20);
  const sizeMatches = await n('find inhere -type f -size 1033c | wc -l');
  const execs = await n('find inhere -type f -size 1033c -executable | wc -l');
  const cand = await n('find inhere -type f -size 1033c ! -executable | wc -l');
  check('L5: size alone leaves several files; permissions remove some; type must still be checked', sizeMatches === 10 && execs === 6 && cand === 4, `${sizeMatches}/${execs}/${cand}`);
  const blocks = await t.sh('find inhere -type f -size 1033 | wc -l');
  check('L5: without the c suffix the size is counted in 512-byte blocks and nothing matches', stripAnsi(blocks.out).trim() === '0');
  const text = await n('find inhere -type f -size 1033c ! -executable -exec grep -Il . {} + | wc -l');
  check('L5: exactly one of the remaining candidates is human-readable', text === 1);
  const r = await t.sh(SOLUTION[5]);
  const code = codeIn(r.out);
  const path = stripAnsi((await t.sh('find inhere -type f -size 1033c ! -executable -exec grep -Il . {} +')).out).trim();
  const bytes = await t.sh(`du -b "${path}"; du -k "${path}"`);
  check('L5: du -b reports 1033 bytes, plain du reports disk blocks (rounded up) instead', /^1033\t/m.test(stripAnsi(bytes.out)) && /^4\t/m.test(stripAnsi(bytes.out)), stripAnsi(bytes.out));
  const names = await t.sh('find inhere -type f \\( -name "-*" -o -name "* *" -o -name ".*" \\) | wc -l');
  check('L5: every file name has a dash, a space or a leading dot (quoting matters)', Number(stripAnsi(names.out).trim()) === 100, stripAnsi(names.out));
  return code;
});

await level(6, async (t) => {
  const noisy = await t.sh('find / -user rung07 -group rung06 -size 33c 2>&1 >/dev/null | head -n 3', 90000);
  check('L6: the search prints permission errors on stderr', /Permission denied/.test(stripAnsi(noisy.out)));
  const hits = await t.sh('find / -user rung07 -group rung06 -size 33c 2>/dev/null', 90000);
  const lines = stripAnsi(hits.out).split('\n').map((x) => x.trim()).filter(Boolean);
  check('L6: with stderr hidden exactly one file matches all three properties', lines.length === 1 && /^\//.test(lines[0]), JSON.stringify(lines));
  const part = await t.sh('find / -user rung07 -size 33c 2>/dev/null | wc -l; find / -group rung06 -size 33c 2>/dev/null | wc -l; find / -user rung07 -group rung06 2>/dev/null | wc -l', 90000);
  const nums = stripAnsi(part.out).trim().split('\n').map(Number);
  check('L6: any two of the three properties leave several decoys', nums.every((x) => x >= 2), JSON.stringify(nums));
  const pass7 = await t.sh('find /etc/ladder_pass -user rung07 -group rung06 2>/dev/null | wc -l');
  check("L6: rung07's own password file is NOT a match (its group is rung07)", stripAnsi(pass7.out).trim() === '0');
  const ls = await t.sh(`ls -l ${lines[0]}`);
  check('L6: ls -l shows owner rung07, group rung06, 33 bytes', /rung07 rung06\s+33 /.test(stripAnsi(ls.out)), stripAnsi(ls.out));
  return codeIn((await t.sh(SOLUTION[6])).out);
});

await level(7, async (t) => {
  const wc = await t.sh('wc -l < data.txt');
  check('L7: data.txt has 6000 lines', stripAnsi(wc.out).trim() === '6000');
  const line = await t.sh('grep millionth data.txt');
  check('L7: the matching line is "millionth", a tab, then the code', /^millionth\t[A-Za-z0-9]{32}$/m.test(stripAnsi(line.out)), JSON.stringify(stripAnsi(line.out)));
  const m = await t.sh('grep million data.txt | wc -l');
  check('L7: a shorter pattern matches decoys too (million, millions, millionth)', stripAnsi(m.out).trim() === '3');
  const none = await t.sh('grep Millionth data.txt; echo status=$?');
  check('L7: a wrong-case pattern finds nothing and grep exits with status 1', /status=1/.test(none.out));
  const code = codeIn((await t.sh(SOLUTION[7])).out);
  for (const alt of ['grep -w millionth data.txt | cut -f2', "awk '$1==\"millionth\" {print $2}' data.txt", "sed -n '/millionth/p' data.txt | cut -f 2"]) {
    check(`L7: alternative \`${alt}\` gives the same code`, codeIn((await t.sh(alt)).out) === code);
  }
  return code;
});

await level(8, async (t) => {
  const wc = await t.sh('wc -l < data.txt');
  check('L8: data.txt has 10001 lines', stripAnsi(wc.out).trim() === '10001');
  const naive = await t.sh('uniq -u data.txt | wc -l');
  check('L8: uniq alone on the unsorted file is useless (almost every line survives)', Number(stripAnsi(naive.out).trim()) > 9000, stripAnsi(naive.out));
  const code = codeIn((await t.sh(SOLUTION[8])).out);
  const cnt = await t.sh('sort data.txt | uniq -u | wc -l');
  check('L8: sort then uniq -u leaves exactly one line', stripAnsi(cnt.out).trim() === '1');
  const c1 = await t.sh('sort data.txt | uniq -c | sort -n | head -n 1');
  check('L8: counting shows that line with a count of 1', new RegExp(`^\\s*1 ${code}$`, 'm').test(stripAnsi(c1.out)), stripAnsi(c1.out));
  const awk = await t.sh("awk '{c[$0]++} END {for (l in c) if (c[l]==1) print l}' data.txt");
  check('L8: the awk counter finds the same line without sorting', codeIn(awk.out) === code);
  return code;
});

console.log('\nLevel 9 is not built yet');
const st = (await c.get('/state')).json;
check('after level 8 the next level is unlocked but honestly "not built"', st.pendingNext?.id === 'L09' && st.pendingNext.state === 'not-built');
check('opening it says not built (409), not a fake shell', (await c.get('/levels/L09')).status === 409);

console.log('\nFresh instances: reset everything twice and solve levels 1-8 again with the same one-line solutions');
for (let round = 1; round <= 2; round++) {
  const before = flagOf(1);
  const r = await c.post('/reset-all', { confirm: 'RESET ALL PROGRESS' });
  check(`replay ${round}: reset-all accepted`, r.status === 200);
  await fastForward(c, 1);
  check(`replay ${round}: new instance gives a new code for level 1`, flagOf(1) !== before);
  for (let n = 1; n <= 8; n++) {
    const t = await term(c, n);
    try {
      const out = await t.sh(SOLUTION[n], 90000);
      const found = codeIn(out.out);
      check(`replay ${round}: level ${n} is solvable on the fresh instance and yields the expected code`, found === flagOf(n), `got ${found}`);
      const r2 = await c.post(`/levels/${lid(n)}/submit`, { flag: found });
      check(`replay ${round}: level ${n} accepted`, r2.json?.correct === true);
    } finally { await t.close(); }
  }
}
finish('t10_batch1');
