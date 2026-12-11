// Compares the live game with the JSON line printed by t20_prep.mjs (argv[2]) and, with argv[3] = "empty", checks a fresh game instead.
import { newClient, stripAnsi } from './lib.mjs';
import { flagOf, term, PROMPT } from './levelkit.mjs';
const want = JSON.parse(process.argv[2]);
const c = await newClient();
const st = (await c.get('/state')).json;
const completed = st.levels.filter((l) => l.completed).map((l) => l.id);
const rec = (await c.get('/record')).json;
const t = await term(c, 0);
await t.waitFor(PROMPT, 20000);
const note = stripAnsi((await t.sh('cat /work/rung00/keepme.txt 2>&1')).out).trim();
const who = stripAnsi((await t.sh('id -un')).out).trim();
t.close();
const got = { completed, hintsUsed: rec.levels.find((l) => l.id === 'L04')?.hintsUsed ?? null, flag4: flagOf(4), records: rec.levels.length, note, who };
const same = JSON.stringify(got.completed) === JSON.stringify(want.completed) && got.hintsUsed === want.hintsUsed && got.flag4 === want.flag4 && got.records === want.records && got.note === want.note && who === 'rung00';
console.log(JSON.stringify(got));
process.exit(same ? 0 : 3);
