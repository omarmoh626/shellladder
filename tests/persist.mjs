// Prints a JSON snapshot of what must survive restarts: progress and the code seen in the real readme.
import { newClient, openTerm, stripAnsi } from './lib.mjs';
const c = await newClient();
const t = await openTerm(c);
const code = stripAnsi((await t.run('cat readme')).out).match(/^([A-Za-z0-9]{32})$/m)?.[1];
const st = (await c.get('/state')).json;
await t.close();
console.log(JSON.stringify({ code, levels: st.levels }));
process.exit(0);
