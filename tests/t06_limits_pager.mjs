// Milestone A leftovers: settings persistence and validation, submission rate limit (per level, recovers),
// pager behaviour at small and large terminal sizes through the real PTY.
import { newClient, openTerm, check, finish, stripAnsi, sleep } from './lib.mjs';
const c = await newClient();

console.log('Settings');
const s0 = (await c.get('/settings')).json;
check('defaults are sane', s0.fontSize === 15 && ['tiny', 'compact', 'normal', 'tall'].includes(s0.termHeight));
const put = await c.api('PUT', '/settings', { fontSize: 19, termHeight: 'tiny' });
check('settings can be changed', put.status === 200 && put.json.fontSize === 19 && put.json.termHeight === 'tiny');
const c2 = await newClient();   // a different browser session sees the same stored settings
check('settings are stored on the server, not in one tab', (await c2.get('/settings')).json.fontSize === 19);
check('font size outside 10..28 is refused', (await c.api('PUT', '/settings', { fontSize: 5 })).status === 400 && (await c.api('PUT', '/settings', { fontSize: 99 })).status === 400);
check('unknown height is refused', (await c.api('PUT', '/settings', { termHeight: 'enormous' })).status === 400);
check('refused values changed nothing', (await c.get('/settings')).json.fontSize === 19);
await c.api('PUT', '/settings', { fontSize: 15, termHeight: 'normal' });

console.log('Pager at different terminal sizes (real PTY, real util-linux more and less)');
const t = await openTerm(c, { cols: 80, rows: 24 });
await t.run('true');
t.buf = ''; t.send('seq 1 60 | more\n');
await t.waitFor(/--More--/);
let screen = stripAnsi(t.buf);
check('at 24 rows, more shows 23 lines, then stops at a --More-- prompt', /\n23\n--More--/.test(screen) && !/\n24\n/.test(screen), JSON.stringify(screen.slice(-60)));
t.send('q'); await sleep(300);
t.buf = ''; t.send('seq 1 20 | more; echo done-small-input\n');
await t.waitFor(/done-small-input\r?\n/);
check('when output fits, more prints everything and exits by itself', !/--More--/.test(t.buf) && /\n20\r?\n/.test(t.buf));
t.resize(80, 6); await sleep(300);
const sz = await t.run('stty size');
check('terminal resize reaches the shell (6 rows)', /^6 80$/m.test(stripAnsi(sz.out)), stripAnsi(sz.out));
t.buf = ''; t.send('seq 1 20 | more\n');
await t.waitFor(/--More--/);
check('the same 20 lines now need paging: only 5 lines fit at 6 rows', /\r\n5\r\n\x1b\[7m--More--/.test(t.buf) && !/\r\n6\r\n/.test(t.buf), JSON.stringify(t.buf.slice(-60)));
t.send('q'); await sleep(300);
t.resize(120, 50); await sleep(300);
t.buf = ''; t.send('seq 1 40 | more; echo done-big\n');
await t.waitFor(/done-big\r?\n/);
check('at 50 rows 40 lines fit and more exits', !/--More--/.test(t.buf));
t.resize(80, 10); await sleep(300);
t.buf = ''; t.send('seq 1 200 | less\n');
await sleep(800);
check('less fills the screen and waits for a key (small)', /\n[0-9]+\r?\n/.test(t.buf) && !/\n200\r?\n/.test(t.buf));
t.send('q'); await sleep(300);
t.send('echo less-closed\n'); await t.waitFor(/less-closed\r?\n/);
check('q leaves the pager and returns to the prompt', true);
t.send('seq 1 40 > ~/pager.tmp; more ~/pager.tmp\n'); await t.waitFor(/--More--\(\d+%\)/);
check('on a real file more shows a percentage', true);
t.buf = ''; t.send('v');
await sleep(1500);
check('pressing v inside more starts the real editor (vi paints ~ filler lines)', /~/.test(stripAnsi(t.buf)) && !/\x07/.test(t.buf), JSON.stringify(t.buf.slice(-160)));
t.send('\x1b:q!\n'); await sleep(600); t.send('q'); await sleep(300);
t.send('rm -f ~/pager.tmp; echo cleaned\n'); await t.waitFor(/cleaned\r?\n/);
await t.close();

console.log('Submission rate limit (per level, then recovers)');
const codes = []; let first429 = -1;
for (let i = 0; i < 26; i++) {
  const r = await c.post('/levels/L00/submit', { flag: 'z'.repeat(32) });
  codes.push(r.status);
  if (r.status === 429 && first429 < 0) first429 = i;
}
check('requests are answered normally at first', codes[0] === 200);
check('a burst beyond 20 per minute is refused with 429 (first at request ' + (first429 + 1) + ')', first429 > 0 && first429 <= 20, JSON.stringify(codes));
const blocked = await c.post('/levels/L00/submit', { flag: 'z'.repeat(32) });
check('the refusal message is polite and says to wait', blocked.status === 429 && /wait/i.test(blocked.json?.message || ''));
check('hints and other levels/endpoints are not blocked by the submit limit', (await c.get('/state')).status === 200 && (await c.get('/levels/L00')).status === 200);
console.log('  (waiting 62 s for the window to pass)');
await sleep(62000);
check('submissions are accepted again after the window', (await c.post('/levels/L00/submit', { flag: 'z'.repeat(32) })).status === 200);
finish('t06_limits_pager');
