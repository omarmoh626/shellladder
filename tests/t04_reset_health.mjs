// Reset scope and the health check, using the real lab.
import { newClient, openTerm, check, finish, stripAnsi, sleep } from './lib.mjs';
const c = await newClient();
let t = await openTerm(c);
const cat = await t.run('cat readme');
const code = stripAnsi(cat.out).match(/^([A-Za-z0-9]{32})$/m)[1];
const own = stripAnsi((await t.run('cat /etc/ladder_pass/rung00')).out).match(/^([A-Za-z0-9]{32})$/m)[1];
const before = (await c.get('/state')).json.levels[0];

console.log('Health on an untouched level');
let h = (await c.get('/levels/L00/health')).json;
check('verdict is healthy', h.verdict === 'healthy', h.verdict + ' ' + JSON.stringify(h.checks.filter((x) => x.status !== 'ok')));
const cats = new Set(h.checks.map((x) => x.category));
check('checks are labelled infrastructure and expected-restriction separately', cats.has('infrastructure') && cats.has('restriction'));
check('expected denials are reported as expected, not as errors', h.checks.filter((x) => x.category === 'restriction').every((x) => x.status === 'ok' && /Expected denial/.test(x.label)));
check('setuid runtime check is present and passing', h.checks.some((x) => x.id === 'setuid' && x.status === 'ok'));
check('no_new_privs is off', h.checks.some((x) => x.id === 'nnp' && x.status === 'ok'));
const hs = JSON.stringify(h);
check('health output reveals no credential', !hs.includes(code) && !hs.includes(own));
check('health output reveals no file paths of secrets', !/ladder_pass\/rung01.*[A-Za-z0-9]{32}/.test(hs));

console.log('Learner edits, then health');
await t.run('echo scratch > ~/scratch.txt; mkdir -p ~/d1/d2; echo keep > /work/rung00/keep.txt; (sleep 600 &) ; true');
await t.run('rm -f ~/readme');
h = (await c.get('/levels/L00/health')).json;
check('missing readme is reported as a change by the learner, not as a broken lab', h.verdict === 'learner_modified' && h.checks.some((x) => x.category === 'learner' && x.status === 'changed' && /readme/.test(x.label)), h.verdict);
check('infrastructure checks stay OK while only learner state changed', h.checks.filter((x) => x.category === 'infrastructure' && x.id !== 'readme_readable').every((x) => x.status === 'ok'));
check('health did not repair anything silently', (await t.run('test ! -e ~/readme && echo gone')).out.includes('gone'));
check('health did not reveal the code', !JSON.stringify(h).includes(code));

console.log('Reset');
const sc = (await c.get('/levels/L00/reset-scope')).json.scope;
check('scope names what is recreated, ended and kept', sc.recreated.length && sc.ended.length && sc.kept.some((k) => /\/work\/rung00/.test(k)) && sc.kept.some((k) => /progress/.test(k)));
check('reset without confirmation is refused', (await c.post('/levels/L00/reset', {})).status === 400);
check('a locked level cannot be reset', (await c.post('/levels/L05/reset', { confirm: true })).status === 403);
const rs = await c.post('/levels/L00/reset', { confirm: true });
check('reset succeeds', rs.status === 200 && rs.json.progressKept === true);
await sleep(600);
check('the open terminal is told the shell ended because of the reset', t.exit && t.exit.reason === 'reset', JSON.stringify(t.exit));
t = await openTerm(c);
check('a fresh shell starts after reset', t.session.created === true);
const lsr = await t.run('stat -c "%U:%G %a" ~/readme; ls -A ~ | tr "\\n" " "');
check('readme is back with the intended owner, group and mode', /rung01:rung00 640/.test(stripAnsi(lsr.out)));
check('files the learner created in the home are gone', !/scratch|d1/.test(stripAnsi(lsr.out).split('\n').slice(-3).join(' ')));
const back = stripAnsi((await t.run('cat readme')).out).match(/^([A-Za-z0-9]{32})$/m)?.[1];
check('the credential is unchanged by a level reset', back === code);
check('/work files survive a level reset', (await t.run('cat /work/rung00/keep.txt')).out.includes('keep'));
const procs = await t.run('ps -u rung00 -o comm= | sort | uniq -c');
check('learner background processes were ended', !/sleep/.test(stripAnsi(procs.out)));
const after = (await c.get('/state')).json.levels[0];
check('progress, hints and completion survive the reset', after.completed === before.completed && after.hintsUsed === before.hintsUsed && after.solutionRevealed === before.solutionRevealed && after.attempts === before.attempts);
h = (await c.get('/levels/L00/health')).json;
check('health is healthy again', h.verdict === 'healthy', h.verdict);

console.log('Reset-all needs confirmation');
check('reset-all without the typed phrase is refused', (await c.post('/reset-all', { confirm: 'yes' })).status === 400);
check('progress untouched after a refused reset-all', (await c.get('/state')).json.levels[0].completed === true);
await t.close();
finish('t04_reset_health');
