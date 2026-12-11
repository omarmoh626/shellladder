// Infrastructure failure vs expected challenge restriction. Driven by run.sh: "down" while lab is stopped, "up" after it returns.
import { newClient, openTerm, check, finish, sleep } from './lib.mjs';
const mode = process.argv[2];
const c = await newClient();
if (mode === 'down') {
  const h = (await c.get('/levels/L00/health')).json;
  check('health says infrastructure problem, not a puzzle problem', h.verdict === 'infrastructure_problem', h.verdict);
  const lab = h.checks.find((x) => x.id === 'lab_socket');
  check('the failing check is the lab control socket, with a hint what to run', lab?.status === 'fail' && /docker compose ps/.test(lab.detail));
  check('expected-restriction checks are not reported when the lab is down', !h.checks.some((x) => x.category === 'restriction'));
  check('app itself still reports OK', h.checks.find((x) => x.id === 'app')?.status === 'ok');
  const r = await c.post('/levels/L00/reset', { confirm: true });
  check('reset reports lab_unavailable (503), not success', r.status === 503 && r.json.error === 'lab_unavailable' && r.json.category === 'infrastructure');
  let state = (await c.get('/state')).json;
  for (let i = 0; i < 12 && state.lab.reachable; i++) { await sleep(1000); state = (await c.get('/state')).json; }
  check('state endpoint still works and says the lab is not reachable (within a few seconds)', state.lab.reachable === false);
  let err = null; try { await openTerm(c); } catch (e) { err = e; }
  check('terminal open fails cleanly while lab is down', err !== null);
  check('progress is still readable while the lab is down', state.levels[0].completed === true);
} else {
  let h; const end = Date.now() + 40000;
  while (Date.now() < end) { h = (await c.get('/levels/L00/health')).json; if (h.verdict === 'healthy') break; await sleep(1000); }
  check('after the lab returns, health becomes healthy by itself', h.verdict === 'healthy', h.verdict);
  const t = await openTerm(c);
  check('terminal works again', (await t.run('id -un')).out.includes('rung00'));
  check('a restart means a new shell, and the page is told so (created=true)', t.session.created === true);
  await t.close();
}
finish('t05_infra_' + mode);
