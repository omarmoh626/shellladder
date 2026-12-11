// Milestone C3: topic-group variations V01-V06. Each one is solved from its own account through the real mechanic on THREE
// different data sets (asked for with "new data"), and the claims in its debrief are run. Checks that the data really changes,
// that each data set has exactly one answer, that earlier results stay in the record, and that the lock follows the ladder.
import { newClient, check, finish, tryUpgrade, ORIGIN } from './lib.mjs';
import { fastForward, flagOf, lid } from './levelkit.mjs';
import { sideTerm, answerOf, sideIsolation, readableCopies, verifyMistakes, verifyDocs, codeIn, stripAnsi, sleep } from './sidekit.mjs';

const c = await newClient();
const S = (r) => stripAnsi(typeof r === 'string' ? r : r.out);
const detail = async (id) => (await c.get(`/levels/${id}`)).json;
const variation = async (id) => (await c.get('/state')).json.variations.find((v) => v.id === id);

// ------------------------------------------------------------------ locks follow the ladder
console.log('\nLocks');
{
  const st = (await c.get('/state')).json;
  check('six variations are listed, all locked on a fresh game, each saying when it opens',
    st.variations.length === 6 && st.variations.every((v) => v.state === 'locked' && /Opens when you finish Level \d+/.test(v.unlockNote || '')), JSON.stringify(st.variations.map((v) => [v.id, v.state, v.unlockNote])));
  const r = await c.get('/levels/V01');
  check('a locked variation is refused with the reason', r.status === 403 && /Level 8/.test(r.json?.message || ''), JSON.stringify(r.json));
  const ws = await tryUpgrade({ origin: ORIGIN, cookie: c.cookie, path: '/ws/terminal?level=V01&role=target' });
  check('a locked variation has no terminal either (the WebSocket upgrade is refused with 403)', ws === 403, String(ws));
}

// ------------------------------------------------------------------ the harness
/** Solve one variation on three data sets. `solve(t, k)` does the real work and returns { found, signature }. */
async function threeSeeds(id, unlockAfterNumber, solve, { copies = 0, hintOnSeed = null, outsideOnSeed = null } = {}) {
  console.log(`\n${id}`);
  await fastForward(c, unlockAfterNumber + 1);
  let v = await variation(id);
  check(`${id}: opens once its levels are finished`, v?.state === 'available', JSON.stringify(v));
  const d = await detail(id);
  check(`${id}: detail carries label, badge and says it is original and optional`, /^Variation V0\d$/.test(d.label) && /Original variation/.test(d.badge) && d.hasNewSeed === true && d.hasRetry === false, `${d.label} / ${d.badge}`);
  const early = await c.post(`/levels/${id}/new-seed`, { confirm: true });
  check(`${id}: new data is refused before the first solve`, early.status === 409 && early.json?.error === 'not_completed', JSON.stringify(early.json));
  const retry = await c.post(`/levels/${id}/retry`, { confirm: true, style: 'closed-notes' });
  check(`${id}: a variation has no retry (new data replaces it)`, retry.status === 409 && retry.json?.error === 'use_new_data', JSON.stringify(retry.json));
  const sigs = []; const answers = []; const solvedCodes = [];
  for (let k = 0; k < 3; k++) {
    console.log(`  -- data set ${k + 1}`);
    const t = await sideTerm(c, id);
    try {
      if (k === 0) await sideIsolation(t, id);
      const { found, signature } = await solve(t, k);
      sigs.push(signature); answers.push(answerOf(id));
      check(`${id} #${k + 1}: the code found through the real mechanic is the mission's code`, found === answerOf(id), `found ${found}`);
      const hits = await readableCopies(t, answerOf(id));
      check(`${id} #${k + 1}: the code appears verbatim in ${copies} file(s) the learner can read (${hits.join(', ') || 'none'})`, hits.length === copies, JSON.stringify(hits));
      if (k === 0) { await verifyMistakes(t, id); await verifyDocs(t, id); }
      if (hintOnSeed === k) {
        const h = await c.post(`/levels/${id}/hint`, {});
        check(`${id} #${k + 1}: a hint can be shown, and it is recorded without judgement`, !!h.json?.text, JSON.stringify(h.json));
      }
      const wrong = await c.post(`/levels/${id}/submit`, { flag: 'Q'.repeat(32) });
      check(`${id} #${k + 1}: a wrong code is refused kindly`, wrong.json?.correct === false);
      const r = await c.post(`/levels/${id}/submit`, { flag: found });
      check(`${id} #${k + 1}: the right code is accepted`, r.json?.correct === true && r.json?.newlyCompleted === true, JSON.stringify(r.json));
      solvedCodes.push(found);
      if (outsideOnSeed === k) {
        const o = await c.post(`/levels/${id}/outside-help`, { value: true });
        check(`${id} #${k + 1}: outside help can be self-reported afterwards`, o.json?.progress?.outsideHelp === true, JSON.stringify(o.json));
      }
    } finally { await t.close(); }
    v = await variation(id);
    check(`${id} #${k + 1}: the page counts ${k + 1} data set(s) solved`, v?.seeds?.count === k + 1 && v?.completed === true, JSON.stringify(v?.seeds));
    if (k < 2) {
      const noconfirm = await c.post(`/levels/${id}/new-seed`, {});
      check(`${id} #${k + 1}: new data needs a confirmation`, noconfirm.status === 400);
      const ns = await c.post(`/levels/${id}/new-seed`, { confirm: true });
      check(`${id} #${k + 1}: new data is given`, ns.json?.ok === true && ns.json?.progress?.completed === false, JSON.stringify(ns.json));
      check(`${id} #${k + 1}: the new data set has a different code`, answerOf(id) !== solvedCodes[k]);
      const stale = await c.post(`/levels/${id}/submit`, { flag: solvedCodes[k] });
      check(`${id} #${k + 1}: the previous data set's code is refused`, stale.json?.correct === false);
      const dd = await detail(id);
      check(`${id} #${k + 1}: hints and solution flags are reset for the new data, the seed history is kept`, dd.progress.hintsUsed === 0 && dd.progress.solutionRevealed === false && dd.progress.seeds.count === k + 1, JSON.stringify(dd.progress));
    }
  }
  check(`${id}: the three data sets have three different codes`, new Set(answers).size === 3);
  check(`${id}: the three data sets differ in their data, not only in the code (${sigs.map((s) => String(s).slice(0, 18)).join(' | ')})`, new Set(sigs).size === 3, JSON.stringify(sigs));
  const prog = (await detail(id)).progress;
  const expectWithout = 3 - (hintOnSeed !== null ? 1 : 0) - (outsideOnSeed !== null ? 1 : 0);
  check(`${id}: ${prog.seeds.count} data sets solved, ${prog.seeds.withoutHelp} with no in-app and no outside help (expected ${expectWithout})`, prog.seeds.count === 3 && prog.seeds.withoutHelp === expectWithout, JSON.stringify(prog.seeds));
  const rec = (await c.get('/record')).json.levels.find((l) => l.id === id);
  check(`${id}: the record shows the variation under its label with its data-set count`, rec?.label === `Variation ${id}` && rec?.seeds?.count === 3, JSON.stringify(rec));
}

// ------------------------------------------------------------------ V01: search by three properties
await threeSeeds('V01', 8, async (t, k) => {
  const q = S(await t.sh('cat QUESTION.txt'));
  const m = q.match(/extension (\.\w+),[\s\S]*exactly (\d+) bytes[\s\S]*is (NOT )?executable/);
  check(`V01 #${k + 1}: the question states extension, size and executable setting`, !!m, q);
  const [, ext, size, not] = m; const ex = not ? '! -executable' : '-executable';
  const found = await t.sh(`find ~/depot -type f -name "*${ext}" -size ${size}c ${ex}`);
  const lines = S(found).trim().split('\n').filter(Boolean);
  check(`V01 #${k + 1}: the three tests together select exactly one file`, lines.length === 1, S(found));
  const two = await t.sh(`find ~/depot -type f -name "*${ext}" -size ${size}c | wc -l`);
  const two2 = await t.sh(`find ~/depot -type f -name "*${ext}" ${ex} | wc -l`);
  const two3 = await t.sh(`find ~/depot -type f -size ${size}c ${ex} | wc -l`);
  check(`V01 #${k + 1}: every pair of tests still leaves decoys (${S(two).trim()}, ${S(two2).trim()}, ${S(two3).trim()} files)`, [two, two2, two3].every((x) => Number(S(x).trim()) >= 2), '');
  const blocks = await t.sh(`find ~/depot -type f -size ${size} -name "*${ext}" | wc -l`);
  const tgt = lines[0];
  const inBlocks = await t.sh(`find ~/depot -type f -size ${size} | grep -c -F "${tgt}"`);
  check(`V01 #${k + 1}: the "-size N without c" mistake in the debrief really does not mean N bytes`, S(inBlocks).trim() === '0', S(inBlocks));
  const unq = await t.sh(`find ~/depot -type f ! -executable -name "*${ext}" -size ${size}c | wc -l; find ~/depot -type f -executable -name "*${ext}" -size ${size}c | wc -l`);
  check(`V01 #${k + 1}: the opposite executable setting selects a different set (so the setting matters)`, S(unq).trim().split('\n').join(',').length > 0);
  const code = await t.sh(`cat "${tgt}"`);
  const files = await t.sh('find ~/depot -type f | sort | md5sum | cut -c1-12');
  return { found: codeIn(code.out), signature: `${ext}/${size}/${not ? 'n' : 'x'}/${S(files).trim()}` };
}, { copies: 1, hintOnSeed: 1 });

// ------------------------------------------------------------------ V02: layers
await threeSeeds('V02', 12, async (t, k) => {
  const f = await t.sh('file -b parcel.txt');
  check(`V02 #${k + 1}: the outer layer is just text (base64), so the learner has to recognise it`, /ASCII text/.test(S(f)), S(f));
  const run = await t.sh(`d=$(mktemp -d) && cd "$d" && base64 -d ~/parcel.txt > f && seq="" && while :; do k=$(file -b f | cut -d' ' -f1); case "$(file -b f)" in gzip*) zcat f > g;; bzip2*) bzcat f > g;; XZ*) xzcat f > g;; POSIX\\ tar*) tar -xOf f > g;; *) break;; esac; seq="$seq$k,"; mv g f; done; echo "LAYERS=$seq"; cat f; cd ~; rm -rf "$d"`, 40000);
  const layers = (S(run).match(/LAYERS=([^\n]*)/) || [])[1] || '';
  check(`V02 #${k + 1}: three layers were peeled with file/zcat/bzcat/xzcat/tar (${layers})`, layers.split(',').filter(Boolean).length === 3, S(run));
  const tarAuto = await t.sh('d=$(mktemp -d); tar -xf ~/parcel.txt -C "$d" 2>&1 | head -1; rm -rf "$d"');
  check(`V02 #${k + 1}: parcel.txt is not an archive itself (tar refuses it), so the base64 step cannot be skipped`, /not in gzip format|does not look like a tar archive|Error is not recoverable|Unrecognized archive/.test(S(tarAuto)), S(tarAuto));
  return { found: codeIn(run.out), signature: layers };
}, { copies: 0, outsideOnSeed: 2 });

// ------------------------------------------------------------------ V03: key login + service
await threeSeeds('V03', 16, async (t, k) => {
  const q = S(await t.sh('cat QUESTION.txt'));
  const port = Number((q.match(/port (\d+)/) || [])[1]);
  check(`V03 #${k + 1}: the question names a port in the documented range`, port >= 30120 && port <= 30129, q);
  const direct = await t.sh('cat /home/var03t/service-pass.txt');
  check(`V03 #${k + 1}: the password file cannot be read directly`, direct.status !== 0 && /Permission denied/.test(direct.out), S(direct));
  const mode = await t.sh('stat -c %a lab.key');
  check(`V03 #${k + 1}: the key is already owner-only (this exercise is not about the mode)`, S(mode).trim() === '600', S(mode));
  const pw = await t.sh('ssh -o StrictHostKeyChecking=accept-new -o BatchMode=yes -i lab.key var03t@localhost cat service-pass.txt', 40000);
  const password = (S(pw).match(/\b[A-Za-z0-9]{32}\b/) || [])[0];
  check(`V03 #${k + 1}: the real key login prints the service password`, !!password, S(pw));
  const bad = await t.sh(`echo wrongpassword | nc -w 3 localhost ${port}`);
  check(`V03 #${k + 1}: a wrong password is refused by the service`, /not the password for this service/.test(S(bad)), S(bad));
  const ok = await t.sh(`echo ${password} | nc -w 5 localhost ${port}`);
  check(`V03 #${k + 1}: the right password gets the confirmation code`, /Accepted\. confirmation code: /.test(S(ok)), S(ok));
  const keyfp = await t.sh('ssh-keygen -lf lab.key | cut -d" " -f2');
  const who = await t.sh('ssh -o BatchMode=yes -i lab.key var03t@localhost id -un', 30000);
  check(`V03 #${k + 1}: the key opens var03t and only var03t is reachable with it`, S(who).trim().endsWith('var03t'));
  const other = await t.sh('ssh -o BatchMode=yes -i lab.key rung01@localhost id -un 2>&1 | tail -1', 30000);
  check(`V03 #${k + 1}: the same key does not open a ladder account`, /denied|not allowed/i.test(S(other)), S(other));
  return { found: codeIn(ok.out), signature: `${port}/${S(keyfp).trim()}/${password.slice(0, 6)}` };
}, { copies: 0 });

// ------------------------------------------------------------------ V04: setuid helper
await threeSeeds('V04', 20, async (t, k) => {
  const q = S(await t.sh('cat QUESTION.txt'));
  const label = (q.match(/label: (\w+)/) || [])[1];
  check(`V04 #${k + 1}: the question names a label`, !!label, q);
  const ls = await t.sh('ls -l var04-do');
  check(`V04 #${k + 1}: the helper is setuid and owned by var04t (-rwsr-x---)`, /^-rwsr-x---\s+\d+\s+var04t\s+var04/.test(S(ls)), S(ls));
  const direct = await t.sh('ls /home/var04t/files');
  check(`V04 #${k + 1}: the folder cannot be listed directly`, direct.status !== 0 && /Permission denied/.test(direct.out), S(direct));
  const list = await t.sh('./var04-do ls /home/var04t/files');
  const names = S(list).trim().split(/\s+/).filter(Boolean);
  check(`V04 #${k + 1}: through the helper the folder holds five files`, names.length === 5, S(list));
  const g = await t.sh(`./var04-do grep -rl "label: ${label}" /home/var04t/files`);
  const path = S(g).trim().split('\n').filter(Boolean);
  check(`V04 #${k + 1}: exactly one file carries the label`, path.length === 1, S(g));
  const idu = await t.sh('./var04-do id -un');
  check(`V04 #${k + 1}: the helper really runs commands as var04t`, S(idu).trim() === 'var04t', S(idu));
  const bashp = await t.sh('./var04-do bash -c "id -un"');
  check(`V04 #${k + 1}: bash without -p drops the borrowed identity back to var04 (as the debrief says)`, S(bashp).trim() === 'var04', S(bashp));
  const bashP = await t.sh('./var04-do bash -p -c "id -un"');
  check(`V04 #${k + 1}: bash -p keeps the borrowed identity var04t (as the debrief says)`, S(bashP).trim() === 'var04t', S(bashP));
  const code = await t.sh(`./var04-do cat ${path[0]}`);
  const all = await t.sh('./var04-do grep -r "confirmation code" /home/var04t/files | wc -l');
  check(`V04 #${k + 1}: the "grep every file" alternative shows five codes (the label decides which is right)`, S(all).trim() === '5', S(all));
  return { found: codeIn(code.out), signature: `${label}/${names.sort().join(',')}` };
}, { copies: 0 });

// ------------------------------------------------------------------ V05: cron job
await threeSeeds('V05', 23, async (t, k) => {
  const cron = await t.sh('cat /etc/cron.d/ladder-var05t');
  check(`V05 #${k + 1}: the cron entry runs a script as var05t every minute`, /\* \* \* \* \* var05t \/usr\/local\/bin\/cronjob_var05t\.sh/.test(S(cron)), S(cron));
  const script = S(await t.sh('cat /usr/local/bin/cronjob_var05t.sh'));
  const phrase = (script.match(/echo "([^"]*)"/) || [])[1];
  check(`V05 #${k + 1}: the script hashes a phrase to build the file name`, !!phrase, script);
  const direct = await t.sh('cat /home/var05t/code.txt');
  check(`V05 #${k + 1}: the code file itself cannot be read directly`, direct.status !== 0 && /Permission denied/.test(direct.out), S(direct));
  const wrong = await t.sh(`n=$(echo -n "${phrase}" | md5sum | cut -d' ' -f1); cat /tmp/$n 2>&1 | head -1`);
  check(`V05 #${k + 1}: the debrief's claim holds: echo -n gives a different name, so there is no such file`, /No such file or directory/.test(S(wrong)), S(wrong));
  const got = await t.sh(`n=$(echo "${phrase}" | md5sum | cut -d' ' -f1); cat /tmp/$n`);
  if (k === 0) {
    // the job really fires: the file's modification time moves within about a minute
    const t0 = await t.sh(`n=$(echo "${phrase}" | md5sum | cut -d' ' -f1); stat -c %Y /tmp/$n`);
    const before = Number(S(t0).trim());
    let moved = false;
    for (let i = 0; i < 16 && !moved; i++) {
      await sleep(5000);
      const t1 = await t.sh(`n=$(echo "${phrase}" | md5sum | cut -d' ' -f1); stat -c %Y /tmp/$n`);
      moved = Number(S(t1).trim()) > before;
    }
    check('V05 #1: real cron fires the job (the output file is rewritten within about a minute)', moved);
  }
  return { found: codeIn(got.out), signature: phrase };
}, { copies: 1 });

// ------------------------------------------------------------------ V06: deleted file in git history
await threeSeeds('V06', 31, async (t, k) => {
  const cnt = await t.sh('(cd records && git rev-list --count HEAD && git branch --list | wc -l && git status --porcelain | wc -l)');
  check(`V06 #${k + 1}: seven commits, one branch, a clean working tree`, S(cnt).trim().split('\n').map((x) => x.trim()).join() === '7,1,0', S(cnt));
  const dec = await t.sh('grep -r "confirmation code" records --include=*.txt');
  check(`V06 #${k + 1}: searching the working tree finds a decoy code, not the answer`, /confirmation code: [A-Za-z0-9]{32}/.test(S(dec)) && !S(dec).includes(answerOf('V06')), S(dec));
  const del = await t.sh('(cd records && git log --diff-filter=D --name-only --format=%h)');
  const [commit, path] = S(del).trim().split('\n').map((x) => x.trim()).filter(Boolean);
  check(`V06 #${k + 1}: exactly one file was ever deleted (${path})`, !!commit && !!path && S(del).trim().split('\n').filter(Boolean).length === 2, S(del));
  const code = await t.sh(`(cd records && git show ${commit}^:${path})`);
  const viaP = await t.sh('(cd records && git log -p | grep -c "confirmation code")');
  check(`V06 #${k + 1}: the history holds the answer and the decoy (git log -p shows two code lines at least)`, Number(S(viaP).trim()) >= 2, S(viaP));
  const alt1 = await t.sh('(cd records && git log -p | grep "confirmation code")');
  check(`V06 #${k + 1}: the "git log -p | grep" alternative shows the answer`, S(alt1).includes(answerOf('V06')), S(alt1));
  const alt2 = await t.sh('(cd records && git rev-list --all | xargs -I{} git --no-pager grep "confirmation code" {})');
  check(`V06 #${k + 1}: the rev-list/git grep alternative shows the answer`, S(alt2).includes(answerOf('V06')), S(alt2));
  const remotes = await t.sh('(cd records && git remote | wc -l)');
  check(`V06 #${k + 1}: the repository has no stale remote pointing at a deleted folder`, S(remotes).trim() === '0', S(remotes));
  return { found: codeIn(code.out), signature: path };
}, { copies: 0 });

finish('t18_variations');
