// The lab keeps at most 12 shells. Shells nobody is attached to are let go oldest-first when room is needed; a shell somebody
// is looking at is never taken away; and a reset of all progress ends the old shells instead of leaving them behind.
import { newClient, check, finish, sleep } from './lib.mjs';
import { fastForward, term } from './levelkit.mjs';

const c = await newClient();
await fastForward(c, 14);

const open = [];
for (let n = 0; n < 12; n++) open.push(await term(c, n));
check('twelve shells (levels 0-11) can be open at once', open.length === 12 && open.every((t) => t.session?.created === true));

let err = null;
try { await term(c, 12); } catch (e) { err = e; }
check('with all twelve attached, a thirteenth is refused with an honest reason (nothing is taken away)', err?.wsError?.error === 'too_many_sessions', err?.message);

await open[3].close(); await sleep(1300);
await open[0].close(); await sleep(1300);
const t12 = await term(c, 12);
check('with room needed, the shell that has been detached longest (level 3) is let go and level 12 opens', t12.session?.created === true);
const back0 = await term(c, 0);
check('the shell detached later (level 0) is still there: reattaching replays it', back0.session?.created === false);
await open[5].close(); await sleep(500);
const again3 = await term(c, 3);
check('level 3\'s old shell really ended: a new one is started', again3.session?.created === true);

for (const t of [...open.filter((_, i) => ![0, 3, 5].includes(i)), t12, back0, again3]) await t.close();

// reset-all must end the old shells
const r = await c.post('/reset-all', { confirm: 'RESET ALL PROGRESS' });
check('reset-all accepted', r.status === 200);
await fastForward(c, 14);
const t3 = await term(c, 3);
check('after reset-all a shell for an old level is a new one, not the old shell reattached', t3.session?.created === true);
const t0 = await term(c, 0);
check('and level 0 too', t0.session?.created === true);
await t3.close(); await t0.close();
finish('t14_sessions');
