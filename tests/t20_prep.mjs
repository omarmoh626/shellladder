// Prepares learner state for the backup/restore test: some solved levels, a file in /work, a hint. Prints one JSON line.
import { newClient, stripAnsi } from './lib.mjs';
import { fastForward, flagOf, term, PROMPT } from './levelkit.mjs';
const c = await newClient();
await fastForward(c, 4);                                   // levels 0-3 solved
const hint = await c.post('/levels/L04/hint', {});
const t = await term(c, 0);
await t.waitFor(PROMPT, 15000);
await t.sh('printf "keep this note\\n" > /work/rung00/keepme.txt');
const check = stripAnsi((await t.sh('cat /work/rung00/keepme.txt')).out).trim();
t.close();
const st = (await c.get('/state')).json;
const rec = (await c.get('/record')).json;
console.log(JSON.stringify({
  completed: st.levels.filter((l) => l.completed).map((l) => l.id), hintsUsed: rec.levels.find((l) => l.id === 'L04')?.hintsUsed ?? null, flag4: flagOf(4),
  records: rec.levels.length, note: check,
}));
