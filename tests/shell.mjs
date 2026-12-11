// Prints pid/created/mark of the learner shell. "start" sets a marker variable; "check" reads it back.
import { newClient, openTerm, stripAnsi } from './lib.mjs';
const mode = process.argv[2];
const c = await newClient();
const t = await openTerm(c);
if (mode === 'start') await t.run('export RUNMARK=still-here');
const r = await t.run('echo "pid=$$ mark=${RUNMARK:-none}"');
const m = stripAnsi(r.out).match(/pid=(\d+) mark=(\S+)/);
console.log(JSON.stringify({ created: t.session.created, pid: m[1], mark: m[2] }));
await t.close();
process.exit(0);
