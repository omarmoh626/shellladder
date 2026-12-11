// Milestone D, batch 3a: the original practical missions E09 (DNS, HTTP and TLS) and E10 (authentication versus authorization).
// Real services in the lab (a DNS server, three HTTPS sites with their own certificates, a token API) are examined and repaired from the
// mission accounts ex09 and ex10 with real dig, curl, nc and openssl. The code is printed only by the root-owned checker.
import { newClient, check, finish, tryUpgrade, ORIGIN } from './lib.mjs';
import { fastForward } from './levelkit.mjs';
import { sideTerm, answerOf, verifyMistakes, verifyDocs, sleep } from './sidekit.mjs';
import { kit, S, CODE32, put, mc, notYet } from './extrakit.mjs';

const c = await newClient();
const { extra, commonFacts, finishMission } = kit(c);

// ------------------------------------------------------------------ locks
console.log('\nLocks');
{
  const st = (await c.get('/state')).json;
  const mine = (st.extra || []).filter((v) => ['E09', 'E10'].includes(v.id));
  check('E09 and E10 are listed, locked on a fresh game, each saying when it opens', mine.length === 2 && mine.every((v) => v.state === 'locked' && /Opens when you finish Level 16\b/.test(v.unlockNote || '')), JSON.stringify(mine));
  const ws = await tryUpgrade({ origin: ORIGIN, cookie: c.cookie, path: '/ws/terminal?level=E09&role=target' });
  check('a locked mission has no terminal (403)', ws === 403, String(ws));
  await fastForward(c, 17);
  check('both open after Level 16', (await extra('E09'))?.state === 'available' && (await extra('E10'))?.state === 'available');
}

// ================================================================== E09
/** What a learner does: read the tickets, ask the name server, try the connection, try the handshake. Returns one record per ticket. */
async function analyse(t) {
  const q = S(await t.sh('cat QUESTION.txt'));
  const typed = [...q.matchAll(/^\s+\d\. https:\/\/([^/\s]+)\/health/gm)].map((m) => m[1]);
  const inv = S(await t.sh('cat inventory.txt'));
  const rows = [...inv.matchAll(/^(\S+)\s+(\S+\.clinic\.test)\s+port (\d+)/gm)].map((m) => ({ base: m[1], real: m[2], port: m[3] }));
  const out = [];
  for (const ep of typed) {
    const [host, port] = ep.split(':');
    const row = rows.find((r) => r.base === host.replace(/\d*\.clinic\.test$/, ''));
    const correct = `${row.real}:${row.port}`;
    const dig = S(await t.sh(`dig @127.0.0.1 -p 5353 ${host}`));
    if (/status: NXDOMAIN/.test(dig)) { out.push({ ep, layer: 'dns', evidence: dig.split('\n').find((l) => /status: NXDOMAIN/.test(l)).trim(), correct, host, port }); continue; }
    const nc = S(await t.sh(`nc -vz 127.0.0.1 ${port} 2>&1`));
    if (/refused/i.test(nc)) { out.push({ ep, layer: 'reachability', evidence: nc.split('\n').find((l) => /refused/i.test(l)).trim(), correct, host, port }); continue; }
    const cu = S(await t.sh(`curl -sS --cacert ~/ca/clinic-ca.pem --resolve ${host}:${port}:127.0.0.1 https://${host}:${port}/health 2>&1`));
    out.push({ ep, layer: 'tls', evidence: cu.split('\n').find((l) => /certificate subject name/.test(l))?.trim() ?? cu.trim().split('\n')[0], correct, host, port, curl: cu });
  }
  return { typed, rows, out, q };
}
const diagnosis = (out, tweak = (x) => x) => out.map((o) => {
  const x = tweak({ ...o });
  return `site: ${x.ep}\nlayer: ${x.layer}\ncause: ${x.cause ?? 'the ' + x.layer + ' step fails first for this endpoint'}\nevidence: ${x.evidence}\ncorrect: ${x.correct}\n`;
}).join('\n');
const VERIFIED = (out) => `#!/bin/bash\n${out.map((o) => `curl -sS --cacert "$HOME/ca/clinic-ca.pem" --resolve "${o.correct.split(':')[0]}:${o.correct.split(':')[1]}:127.0.0.1" "https://${o.correct}/health" || exit 1`).join('\n')}\n`;

{
  console.log('\nE09 DNS, HTTP and TLS');
  const t = await sideTerm(c, 'E09');
  try {
    await commonFacts(t, 'E09', '09');
    const { typed, rows, out, q } = await analyse(t);
    check('E09: the question names the name server port, the CA, the files to write and the checker', /5353/.test(q) && /clinic-ca\.pem/.test(q) && /diagnosis\.txt/.test(q) && /verified\.sh/.test(q) && /mission-check/.test(q), q.slice(0, 200));
    check('E09: three tickets and an inventory of three sites', typed.length === 3 && rows.length === 3, JSON.stringify([typed, rows]));
    check('E09: the three tickets fail at three different layers (dns, reachability, tls)', [...out.map((o) => o.layer)].sort().join() === 'dns,reachability,tls', JSON.stringify(out.map((o) => [o.ep, o.layer])));
    const tlsRec = out.find((o) => o.layer === 'tls');
    check('E09: the TLS ticket really fails on the name (curl exit 60, "no alternative certificate subject name")', /\(60\)/.test(tlsRec.curl) && /no alternative certificate subject name/.test(tlsRec.curl), tlsRec.curl);
    const dnsRec = out.find((o) => o.layer === 'dns');
    const al = S(await t.sh(`dig @127.0.0.1 -p 5353 +short ${tlsRec.host}`));
    check('E09: the TLS ticket\'s name is an alias (a CNAME to the real host), so it resolves', /\.clinic\.test\.\s*\n127\.0\.0\.1/.test(al), al);
    const real = S(await t.sh(`curl -sS --cacert ~/ca/clinic-ca.pem --resolve ${tlsRec.correct.split(':')[0]}:${tlsRec.port}:127.0.0.1 https://${tlsRec.correct}/health`));
    check('E09: the same site answers when asked by the name on its certificate', /ok token=[A-Za-z0-9_-]{8,}/.test(real), real);
    const unsafe = S(await t.sh(`curl -sSk --resolve ${tlsRec.host}:${tlsRec.port}:127.0.0.1 https://${tlsRec.host}:${tlsRec.port}/health`));
    check('E09: with -k the broken name "works" (which is exactly why -k hides the problem)', /ok token=/.test(unsafe), unsafe);
    const dnsPlain = S(await t.sh(`dig +time=1 +tries=1 ${dnsRec.host.replace(/\d*\.clinic\.test$/, '')}.clinic.test | grep -c "status: NOERROR"; true`));
    check('E09: the system resolver does not answer for the clinic zone (the lab name server has to be asked)', dnsPlain.trim().split('\n')[0].trim() === '0', dnsPlain);
    const q9 = S(await t.sh('ss -ltnp | grep -c ":5353\\|:84"; true'));
    check('E09: the sites are not the learner\'s own processes (ss shows no process for them)', !/users:/.test(S(await t.sh('ss -ltnp | grep ":84"; true'))), q9);

    // refused until the files exist
    let r = await mc(t);
    check('E09: nothing written yet: refused, no code', notYet(r, /NOT YET\s+~\/diagnosis\.txt exists/) && /NOT YET\s+~\/verified\.sh exists/.test(r.text), r.text.slice(0, 400));
    // near misses on the diagnosis
    await put(t, '~/verified.sh', VERIFIED(out));
    const variants = [
      ['two tickets with their layers swapped (dns and tls)', diagnosis(out, (x) => { if (x.layer === 'dns') x.layer = 'tls'; else if (x.layer === 'tls') x.layer = 'dns'; return x; }), /NOT YET\s+ticket \d \(.*\): layer/],
      ['evidence from the wrong failure (the tls ticket cites the DNS status)', diagnosis(out, (x) => { if (x.layer === 'tls') x.evidence = 'status: NOERROR, id: 1234'; return x; }), /NOT YET\s+ticket \d \(.*\): the evidence line shows that failure/],
      ['"correct" is the name people typed (the problem itself)', diagnosis(out, (x) => { x.correct = x.ep; return x; }), /NOT YET\s+ticket \d \(.*\): the endpoint that works and verifies/],
      ['a block for a ticket missing', diagnosis(out.slice(0, 2)), /NOT YET\s+ticket 3 \(.*\): there is a block that starts with/],
      ['a cause that is only one word', diagnosis(out, (x) => { x.cause = 'bad'; return x; }), /NOT YET\s+ticket \d \(.*\): a cause in your own words/],
    ];
    for (const [what, text, re] of variants) {
      await put(t, '~/diagnosis.txt', text);
      r = await mc(t);
      check(`E09 near miss: ${what}: refused, no code`, notYet(r, re), r.text.slice(0, 600));
    }
    // near misses on the script
    await put(t, '~/diagnosis.txt', diagnosis(out));
    await put(t, '~/verified.sh', VERIFIED(out).replace(/--cacert "\$HOME\/ca\/clinic-ca\.pem"/g, '-k'));
    r = await mc(t);
    check('E09 near miss: a script that skips verification (-k) is refused, even though it prints every site\'s answer', notYet(r, /NOT YET\s+it does not switch verification off/), r.text.slice(0, 600));
    await put(t, '~/verified.sh', VERIFIED(out).replace(/--cacert "\$HOME\/ca\/clinic-ca\.pem"/g, '--insecure'));
    r = await mc(t);
    check('E09 near miss: --insecure is refused too', notYet(r, /NOT YET\s+it does not switch verification off/), r.text.slice(0, 400));
    await put(t, '~/verified.sh', VERIFIED(out).replace(/--cacert "\$HOME\/ca\/clinic-ca\.pem" /g, ''));
    r = await mc(t);
    check('E09 near miss: a script that forgets the clinic CA fails the handshake and is refused', notYet(r, /NOT YET\s+it runs without an error/), r.text.slice(0, 500));
    await t.sh('bash ~/verified.sh > /tmp/old-answers.txt 2>&1; bash ~/verified.sh >/dev/null 2>&1; true');
    await put(t, '~/verified.sh', VERIFIED(out));
    await t.sh('bash ~/verified.sh > /tmp/e09.old; true');
    const stale = S(await t.sh('cat /tmp/e09.old'));
    await put(t, '~/verified.sh', `#!/bin/bash\ncat <<'EOF'\n${stale}EOF\n`);
    r = await mc(t);
    check('E09 near miss: a script that only prints an answer it saw before is refused (the token changes every time the checker looks)', notYet(r, /NOT YET\s+it prints the live answer of all three sites \(0 of 3/), r.text.slice(0, 600));
    const wrongName = out.map((o) => ({ ...o, correct: o.ep }));
    await put(t, '~/verified.sh', VERIFIED(wrongName));
    r = await mc(t);
    check('E09 near miss: a script that keeps using the typed names fails (one of them does not resolve, one refuses, one fails verification)', notYet(r, /NOT YET\s+it (runs without an error|prints the live answer)/), r.text.slice(0, 500));
    // the real thing
    await put(t, '~/verified.sh', VERIFIED(out));
    r = await mc(t);
    await finishMission(t, 'E09', r);
    const again = S(await t.sh('bash ~/verified.sh'));
    check('E09: the script prints a token for each of the three sites when the learner runs it by hand', (again.match(/ok token=[A-Za-z0-9_-]{8,}/g) || []).length === 3, again);
    await verifyMistakes(t, 'E09'); await verifyDocs(t, 'E09');
    await t.sh('rm -f /tmp/e09.old /tmp/old-answers.txt');
  } finally { await t.close(); }
}

// ================================================================== E10
const PROBE_RE = /^\s+\d+\.\s+(\S+)\s+(GET|POST)\s+(\S+)\s*$/gm;
const curlStatus = (file, method, path) => `curl -s -o /dev/null -w '%{http_code}' -X ${method} ${file === 'none' ? '' : `-H "Authorization: Bearer $(cat ~/tokens/${file}.tok)"`} http://127.0.0.1:8100${path}`;
const GOOD_DOC = 'In this API the server keeps a table of tokens and checks that table on every request, so a revoked token is refused on the very next request and the effect is immediate. A self-contained signed token such as a JWT is not looked up on the server and stays valid until it expires unless the server also keeps a denylist, so it would not behave the same way.';
const auth = (file) => `-H "Authorization: Bearer $(cat ~/tokens/${file}.tok)"`;

async function e10Matrix(t) {
  const q = S(await t.sh('cat QUESTION.txt'));
  const probes = [...q.matchAll(PROBE_RE)].map((m) => ({ file: m[1], method: m[2], path: m[3] }));
  const lines = [];
  for (const p of probes) {
    const st = S(await t.sh(curlStatus(p.file, p.method, p.path))).trim();
    lines.push(`${p.file} ${p.method} ${p.path} ${st}`);
  }
  return { probes, lines };
}
async function e10Revoke(t, who) {
  const w = S(await t.sh(`curl -s ${auth(who)} http://127.0.0.1:8100/whoami`));
  const tid = w.match(/"token_id": "(t-[0-9a-f]+)"/)?.[1];
  const r = S(await t.sh(`curl -s -X POST ${auth('admin_farah')} "http://127.0.0.1:8100/admin/revoke?id=${tid}"`));
  return { tid, reply: r };
}
async function e10Fresh() {
  const rs = await c.post('/levels/E10/reset', { confirm: true });
  check('E10: "Reset this level" accepted', rs.json?.ok === true, JSON.stringify(rs.json));
  return sideTerm(c, 'E10');
}

{
  console.log('\nE10 authentication versus authorization');
  let t = await sideTerm(c, 'E10');
  try {
    await commonFacts(t, 'E10', '10');
    const q = S(await t.sh('cat QUESTION.txt'));
    check('E10: the question lists nine requests, the endpoints, the leaked token and the checker', (q.match(PROBE_RE) || []).length === 9 && /contractor_lee/.test(q) && /admin\/revoke/.test(q) && /mission-check/.test(q), q.slice(0, 200));
    const files = S(await t.sh('ls ~/tokens; stat -c "%a" ~/tokens/admin_farah.tok'));
    check('E10: six token files (one of them is not a real token), readable only by the learner', /garbage\.tok/.test(files) && /admin_farah\.tok/.test(files) && /contractor_lee\.tok/.test(files) && /old_scanner\.tok/.test(files) && /640/.test(files), files);
    const inside = S(await t.sh('ls /var/lib/clinic-svc/e10 2>&1 | head -2; cat /var/lib/clinic-svc/e10/revoked.json 2>&1 | head -2'));
    check('E10: the API\'s own data (the table of tokens, the revoked list) cannot be read or edited by the learner', /Permission denied/.test(S(inside)) && !/\[\]/.test(S(inside)), S(inside));
    const m = await e10Matrix(t);
    const sts = m.lines.map((l) => l.split(' ')[3]).join();
    check('E10: the nine probes give 200, 403, 200, 200, 403, 401, 401, 200, 401 (401 and 403 are different answers)', sts === '200,403,200,200,403,401,401,200,401', sts + ' ' + m.lines.join(' | '));
    const hdr = S(await t.sh(`curl -si http://127.0.0.1:8100/records | head -n 1; curl -si ${auth('nurse_dalia')} -X POST http://127.0.0.1:8100/dispense | head -n 1`));
    check('E10: the status lines say 401 and 403 with their reason phrases', /401 Unauthorized/.test(hdr) && /403 Forbidden/.test(hdr), hdr);
    const body = S(await t.sh(`curl -s ${auth('nurse_dalia')} -X POST http://127.0.0.1:8100/dispense; curl -s ${auth('old_scanner')} http://127.0.0.1:8100/records`));
    check('E10: the 403 body names the missing scope; the expired token says "expired"', /insufficient scope/.test(body) && /dispense:write/.test(body) && /credential expired/.test(body), body);
    const nonadmin = S(await t.sh(`curl -s -o /dev/null -w '%{http_code}' -X POST ${auth('pharm_boris')} "http://127.0.0.1:8100/admin/revoke?id=t-0000"`));
    check('E10: a non-admin cannot revoke (403)', nonadmin.trim() === '403', nonadmin);

    // nothing yet
    let r = await mc(t);
    check('E10: nothing written yet: refused, no code', notYet(r, /NOT YET\s+~\/matrix\.txt exists/) && /NOT YET\s+the leaked credential is refused now/.test(r.text), r.text.slice(0, 500));
    // a wrong matrix: 401 and 403 mixed up
    await put(t, '~/matrix.txt', m.lines.map((l) => l.replace(/ 403$/, ' 40X').replace(/ 401$/, ' 403').replace(/ 40X$/, ' 401')).join('\n') + '\n');
    r = await mc(t);
    check('E10 near miss: 401 and 403 mixed up is refused and the output says which is which', notYet(r, /NOT YET\s+the matrix has the right status/) && /401 means the credential was not accepted/.test(r.text), r.text.slice(0, 600));
    // matrix right, revoked the wrong one
    await put(t, '~/matrix.txt', m.lines.join('\n') + '\n');
    await put(t, '~/revocation.txt', GOOD_DOC + '\n');
    const wrongOne = await e10Revoke(t, 'nurse_dalia');
    check('E10: the admin endpoint answers "revoked" for the id it was given', /"revoked": "t-[0-9a-f]+"/.test(wrongOne.reply), wrongOne.reply);
    r = await mc(t);
    check('E10 near miss: revoking the wrong person (the nurse) leaves the leak open and breaks someone innocent',
      notYet(r, /NOT YET\s+the leaked credential is refused now/) && /NOT YET\s+the other people's credentials still work/.test(r.text) && /NOT YET\s+exactly one credential is revoked/.test(r.text), r.text.slice(0, 700));
    const nurseNow = S(await t.sh(curlStatus('nurse_dalia', 'GET', '/records')));
    check('E10: a revoked token is refused on the very next request (401, not 403)', nurseNow.trim() === '401', nurseNow);
  } finally { await t.close(); }

  // reset: new tokens, nothing revoked
  t = await e10Fresh();
  try {
    const m = await e10Matrix(t);
    const fresh = S(await t.sh(curlStatus('nurse_dalia', 'GET', '/records')));
    check('E10: after "Reset this level" the nurse works again (the revoked list is empty)', fresh.trim() === '200', fresh);
    await put(t, '~/matrix.txt', m.lines.join('\n') + '\n');
    await put(t, '~/revocation.txt', GOOD_DOC + '\n');
    // over-revocation: the leaked one AND an innocent one
    await e10Revoke(t, 'contractor_lee');
    await e10Revoke(t, 'pharm_boris');
    let r = await mc(t);
    check('E10 near miss: revoking the leaked credential and also the pharmacist is refused (someone who did nothing wrong is locked out)',
      notYet(r, /NOT YET\s+the other people's credentials still work/) && /NOT YET\s+exactly one credential is revoked/.test(r.text) && /ok\s+the leaked credential is refused now/.test(r.text), r.text.slice(0, 700));
  } finally { await t.close(); }

  t = await e10Fresh();
  try {
    const m = await e10Matrix(t);
    await put(t, '~/matrix.txt', m.lines.join('\n') + '\n');
    await e10Revoke(t, 'contractor_lee');
    const shortDocs = [
      ['a one-line note', 'It works now.\n'],
      ['a note that claims every token type behaves the same', 'Revoking a token makes it stop working. ' + 'All tokens of every kind are revoked in exactly the same way, always. '.repeat(3) + '\n'],
    ];
    for (const [what, doc] of shortDocs) {
      await put(t, '~/revocation.txt', doc);
      const r = await mc(t);
      check(`E10 near miss: ${what} in revocation.txt is refused (everything else passes)`, notYet(r, /NOT YET\s+~\/revocation\.txt says where the decision is made/) && /ok\s+the leaked credential is refused now/.test(r.text), r.text.slice(0, 600));
    }
    // matrix recorded after the revocation: the contractor row may say 401, others must still be the starting situation
    const after = await e10Matrix(t);
    check('E10: after the revocation the contractor\'s probe reads 401 and the others are unchanged', after.lines.find((l) => l.startsWith('contractor_lee')).endsWith(' 401') && after.lines.filter((l) => !l.startsWith('contractor_lee')).join() === m.lines.filter((l) => !l.startsWith('contractor_lee')).join());
    await put(t, '~/matrix.txt', after.lines.join('\n') + '\n');
    await put(t, '~/revocation.txt', GOOD_DOC + '\n');
    const r = await mc(t);
    await finishMission(t, 'E10', r);
    const list = S(await t.sh(`curl -s ${auth('admin_farah')} http://127.0.0.1:8100/admin/tokens`));
    check('E10: the admin list shows exactly one revoked token and one expired', (list.match(/"state": "revoked"/g) || []).length === 1 && (list.match(/"state": "expired"/g) || []).length === 1 && !/clk_/.test(list), list);
    await verifyMistakes(t, 'E10'); await verifyDocs(t, 'E10');
  } finally { await t.close(); }
}

// ================================================================== fresh instances: both missions again, with new data and new codes
{
  console.log('\nFresh instances (reset-all, then both missions again)');
  const prev = { E09: answerOf('E09'), E10: answerOf('E10') };
  const sigs = { E09: new Set(), E10: new Set() };
  const layerOrders = new Set();
  for (let rep = 1; rep <= 3; rep++) {
    const rs = await c.post('/reset-all', { confirm: 'RESET ALL PROGRESS' });
    check(`replay ${rep}: reset-all accepted`, rs.json?.ok === true, JSON.stringify(rs.json));
    await sleep(6000);
    await fastForward(c, 17);
    {
      const t = await sideTerm(c, 'E09');
      try {
        check(`replay ${rep}: E09 has a new code on the new instance`, answerOf('E09') !== prev.E09);
        const { out } = await analyse(t);
        await put(t, '~/diagnosis.txt', diagnosis(out));
        await put(t, '~/verified.sh', VERIFIED(out));
        const r = await mc(t);
        check(`replay ${rep}: E09 is solvable on the fresh instance and the checker prints its code`, r.status === 0 && r.code === answerOf('E09'), r.text.slice(-300));
        const old = await c.post('/levels/E09/submit', { flag: prev.E09 });
        const now = await c.post('/levels/E09/submit', { flag: r.code });
        check(`replay ${rep}: E09: the previous instance's code is refused, the new one accepted`, old.json?.correct === false && now.json?.correct === true);
        prev.E09 = answerOf('E09');
        sigs.E09.add(out.map((o) => o.ep).join(','));
        layerOrders.add(out.map((o) => o.layer).join('>'));
      } finally { await t.close(); }
    }
    {
      const t = await sideTerm(c, 'E10');
      try {
        check(`replay ${rep}: E10 has a new code on the new instance`, answerOf('E10') !== prev.E10);
        const m = await e10Matrix(t);
        await put(t, '~/matrix.txt', m.lines.join('\n') + '\n');
        await e10Revoke(t, 'contractor_lee');
        await put(t, '~/revocation.txt', GOOD_DOC + '\n');
        const r = await mc(t);
        check(`replay ${rep}: E10 is solvable on the fresh instance and the checker prints its code`, r.status === 0 && r.code === answerOf('E10'), r.text.slice(-300));
        const old = await c.post('/levels/E10/submit', { flag: prev.E10 });
        const now = await c.post('/levels/E10/submit', { flag: r.code });
        check(`replay ${rep}: E10: the previous instance's code is refused, the new one accepted`, old.json?.correct === false && now.json?.correct === true);
        prev.E10 = answerOf('E10');
        sigs.E10.add(S(await t.sh('cat ~/tokens/contractor_lee.tok')).trim());
      } finally { await t.close(); }
    }
  }
  check(`the data really changes between instances (E09 tickets: ${sigs.E09.size} different, E10 tokens: ${sigs.E10.size} different in 3 runs)`, sigs.E09.size === 3 && sigs.E10.size === 3, JSON.stringify([...sigs.E09]));
  console.log(`  (E09 layer orders seen: ${[...layerOrders].join('  ')})`);
}

// ================================================================== across missions
{
  console.log('\nAcross the two missions');
  const st = (await c.get('/state')).json;
  check('both missions show completed in the overview and in the record', ['E09', 'E10'].every((id) => st.extra.find((v) => v.id === id)?.completed === true), JSON.stringify(st.extra.map((v) => [v.id, v.state])));
  for (const id of ['E09', 'E10']) {
    const h = await c.get(`/levels/${id}/health`);
    const hs = JSON.stringify(h.json);
    check(`${id} health check: reports a verdict (${h.json?.verdict}), names its service and reveals no code`, !!h.json?.verdict && /E09|E10|clinic/i.test(hs) && !hs.includes(answerOf(id)), hs.slice(0, 300));
  }
}

finish('t23_extra_batch3a');
