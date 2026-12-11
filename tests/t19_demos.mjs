// Milestone C4: "pipelines, stage by stage" in the practice area. The output shown by the page must be what the real tools print
// on the sample files, nothing a learner types may be run by the app, and the existing lab operations are the only way in.
import { newClient, check, finish } from './lib.mjs';
import { sideTerm, stripAnsi } from './sidekit.mjs';

const c = await newClient();
const S = (r) => stripAnsi(typeof r === 'string' ? r : r.out);

console.log('\nThe list');
const r = await c.get('/demos');
const demos = r.json?.demos || [];
check('GET /demos answers 200 with six pipelines', r.status === 200 && demos.length === 6, JSON.stringify(r.json).slice(0, 200));
check('the ids are the known ones', demos.map((d) => d.id).join() === 'top-clients,status-counts,people-per-department,repeated-lines,largest-numbers,archive-peek', demos.map((d) => d.id).join());
for (const d of demos) {
  const ok = d.stages.length >= 2 && d.stages.every((s, i) => s.explain?.length > 20 && s.added && s.command === d.stages.slice(0, i + 1).map((x) => x.added).join(' | ') && Array.isArray(s.lines) && Number.isInteger(s.total) && s.total >= s.lines.length);
  check(`${d.id}: ${d.stages.length} stages, each with an explanation, the pipeline so far and real output`, ok, JSON.stringify(d.stages[0]));
}
const detail = (await c.get('/levels/P00')).json;
check('the practice area page says it has pipelines; no other mission does', detail.hasDemos === true && (await c.get('/levels/P03')).json.hasDemos === false);

console.log('\nWhat the learner would see by typing the same stages');
await c.post('/levels/P00/reset', { confirm: true });      // start from the files as they were set up, whatever earlier tests did
const demos0 = (await c.get('/demos')).json.demos;
check('after a reset the recorded run is the same as before it (same data)', JSON.stringify(demos0) === JSON.stringify(demos));
let t = await sideTerm(c, 'P00');
try {
  for (const d of demos) {
    for (let i = 0; i < d.stages.length; i++) {
      const s = d.stages[i];
      const typed = await t.sh(`(cd ~/sample && ${s.command})`);
      const got = S(typed).split('\n').map((x) => x.replace(/\s+$/, ''));
      while (got.length && got[got.length - 1] === '') got.pop();
      const total = got.length;
      const want = s.lines.map((x) => x.replace(/\s+$/, ''));
      check(`${d.id} stage ${i + 1}: the stored output is exactly what the same command prints in the learner's shell (${total} lines)`,
        total === s.total && JSON.stringify(got.slice(0, want.length)) === JSON.stringify(want), `typed ${JSON.stringify(got.slice(0, 4))} vs stored ${JSON.stringify(want.slice(0, 4))} (${total}/${s.total})`);
    }
  }

  console.log('\nAn independent check of the last stage of each pipeline (computed in JavaScript from the files)');
  const file = async (n) => S(await t.sh(`cat ~/sample/${n}`)).split('\n').filter((x) => x.length);
  const last = (id) => demos.find((d) => d.id === id).stages.at(-1);
  const tally = (xs) => xs.reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map());
  const parse = (lines) => lines.map((l) => { const m = l.trim().match(/^(\d+) (.*)$/); return m ? [Number(m[1]), m[2]] : null; });

  const log = await file('access.log');
  const byIp = tally(log.map((l) => l.split(' ')[0]));
  const top = parse(last('top-clients').lines);
  const sortedCounts = [...byIp.values()].sort((a, b) => b - a).slice(0, 3);
  check('top-clients: the three counts are the three largest per-address counts, each address count is right', top.every((x) => x && byIp.get(x[1]) === x[0]) && top.map((x) => x[0]).join() === sortedCounts.join(), JSON.stringify(top));
  const byStatus = tally(log.map((l) => l.split('"')[2].trim().split(' ')[0]));
  const st = parse(last('status-counts').lines);
  check('status-counts: every status code in the log appears once with the right count', st.length === byStatus.size && st.every((x) => x && byStatus.get(x[1]) === x[0]), JSON.stringify(st));

  const people = (await file('people.csv')).slice(1);
  const byDept = tally(people.map((l) => l.split(',')[1]));
  const pd = parse(last('people-per-department').lines);
  check('people-per-department: every department with the right head count, largest first', pd.length === byDept.size && pd.every((x) => x && byDept.get(x[1]) === x[0]) && pd.every((x, i) => i === 0 || pd[i - 1][0] >= x[0]), JSON.stringify(pd));

  const notes = await file('notes.txt');
  const dup = [...tally(notes)].filter(([, n]) => n > 1).map(([l]) => l).sort();
  check('repeated-lines: exactly the lines that occur more than once', JSON.stringify(last('repeated-lines').lines) === JSON.stringify(dup), JSON.stringify(last('repeated-lines').lines));

  const nums = (await file('numbers.txt')).map(Number).sort((a, b) => a - b);
  check('largest-numbers: the three largest values in ascending order', JSON.stringify(last('largest-numbers').lines.map(Number)) === JSON.stringify(nums.slice(-3)), JSON.stringify(last('largest-numbers').lines));

  const names = S(await t.sh('tar -tzf ~/sample/bundle.tar.gz')).split('\n').filter((x) => x.trim());
  check('archive-peek: the count equals the number of names tar lists', last('archive-peek').lines.length === 1 && Number(last('archive-peek').lines[0].trim()) === names.length, JSON.stringify(last('archive-peek').lines));

  console.log('\nThe output is a record of how the area was set up; nothing a learner types is run');
  await t.sh('(cd ~/sample && printf "changed\\n" > access.log && rm -f notes.txt)');
  const after = (await c.get('/demos')).json.demos;
  check('damaging the sample files does not change what /demos shows (it is the recorded run, not a live one)', JSON.stringify(after) === JSON.stringify(demos));
  const rs = await c.post('/levels/P00/reset', { confirm: true });
  check('"Reset this level" works', rs.status === 200, JSON.stringify(rs.json));
  const afterReset = (await c.get('/demos')).json.demos;
  check('after the reset the recorded run is the same (same data again)', JSON.stringify(afterReset) === JSON.stringify(demos));

  console.log('\nNo way to make the app run something');
  for (const [m, p, b] of [['POST', '/demos', { id: 'top-clients', command: 'id' }], ['POST', '/demos/top-clients', { command: 'id' }], ['POST', '/demos/run', { cmd: 'id; touch /tmp/x' }]]) {
    const x = await c.post(p, b);
    check(`${m} ${p} is not an endpoint`, x.status === 404 || x.status === 405, `${x.status} ${JSON.stringify(x.json)}`);
  }
  const q = await c.get('/demos?command=touch%20/tmp/x&id=nope');
  check('query parameters are ignored: the answer is the same fixed list', q.status === 200 && q.json.demos.length === 6);

  console.log('\nThe recorded output is not a file the learner can read');
  t.close();
  t = await sideTerm(c, 'P00');            // the reset above ended the old shell
  const raw = await t.sh('cat /var/lib/ladder-practice/p00-demos.json 2>&1 | head -2');
  check('the file the lab keeps it in is closed to the practice account (root only)', /Permission denied/.test(S(raw)), S(raw));
  const who = await t.sh('id -un');
  check('the terminal is the practice account', S(who).trim() === 'prac00', S(who));
} finally { t.close(); }

finish('t19_demos');
