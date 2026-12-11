// Milestone D, batch 2: the original practical missions E07 (authentication-log investigation), E08 (process and socket troubleshooting),
// E11 (access review in Python) and E12 (file integrity). Each one is solved from its own account (ex07..) with real commands in the
// real terminal. The completion code is printed only by the root-owned checker `mission-check` (through a narrow sudo rule), so these
// tests also check what must NOT work: the code is in no readable file, near-miss solutions are refused, the checker prints no code
// until every item passes, and the checker does not hand out the answers.
import { newClient, check, finish, tryUpgrade, ORIGIN } from './lib.mjs';
import { fastForward } from './levelkit.mjs';
import { sideTerm, answerOf, sideIsolation, readableCopies, verifyMistakes, verifyDocs, stripAnsi, sleep } from './sidekit.mjs';

const c = await newClient();
const S = (r) => stripAnsi(typeof r === 'string' ? r : r.out);
const detail = async (id) => (await c.get(`/levels/${id}`)).json;
const extra = async (id) => (await c.get('/state')).json.extra.find((v) => v.id === id);
const CODE32 = /\b[A-Za-z0-9]{32}\b/;
const MINE = ['E07', 'E08', 'E11', 'E12'];

/** Write a file from the terminal, byte for byte, without a heredoc (base64 pieces of 1200 chars stay under the tty line limit). */
async function put(t, path, text) {
  const b64 = Buffer.from(text).toString('base64');
  const r0 = await t.sh(`: > ${path}`);
  if (r0.status !== 0) throw new Error(`cannot write ${path}: ${r0.out}`);
  for (let i = 0; i < b64.length; i += 1200) await t.sh(`printf %s '${b64.slice(i, i + 1200)}' | base64 -d >> ${path}`);
}
const mc = async (t) => { const r = await t.sh('mission-check', 90000); return { ...r, text: S(r), code: S(r).match(/confirmation code: ([A-Za-z0-9]{32})/)?.[1] ?? null }; };
const notYet = (r, re) => r.status !== 0 && r.code === null && !CODE32.test(r.text) && (!re || re.test(r.text));

// ------------------------------------------------------------------ locks follow the ladder
console.log('\nLocks');
{
  const st = (await c.get('/state')).json;
  const mine = (st.extra || []).filter((v) => MINE.includes(v.id));
  const want = { E07: 8, E08: 16, E11: 23, E12: 17 };
  check('the four missions are listed, all locked on a fresh game, each saying when it opens',
    mine.length === 4 && mine.every((v) => v.state === 'locked' && new RegExp(`Opens when you finish Level ${want[v.id]}\\b`).test(v.unlockNote || '')), JSON.stringify(mine));
  const r = await c.get('/levels/E12');
  check('a locked mission is refused with the reason', r.status === 403 && /Level 17/.test(r.json?.message || ''), JSON.stringify(r.json));
  const ws = await tryUpgrade({ origin: ORIGIN, cookie: c.cookie, path: '/ws/terminal?level=E08&role=target' });
  check('a locked mission has no terminal (the WebSocket upgrade is refused with 403)', ws === 403, String(ws));
  const un = await c.get('/levels/E03');
  check('a mission that is not built yet is reported honestly', [404, 409].includes(un.status) && !/ex03/.test(JSON.stringify(un.json)), `${un.status} ${JSON.stringify(un.json)}`);
}

/** Facts true of every practical mission's terminal. */
async function commonFacts(t, id, n2) {
  const me = `ex${n2}`;
  await sideIsolation(t, id);
  const d = await detail(id);
  check(`${id}: detail says it is an original practical mission with a label, a retry and no new-data button`,
    d.label === `Mission ${id}` && /Original practical mission/.test(d.badge) && d.hasRetry === true && d.hasNewSeed === false && d.hasSubmit === true, `${d.label} / ${d.badge}`);
  const lib = await t.sh('ls /var/lib/ladder /var/lib/ladder/e 2>&1; cat /var/lib/ladder/e/*.json 2>&1');
  check(`${id}: ${me} cannot list or read the checker's private data`, /Permission denied/.test(S(lib)) && !CODE32.test(S(lib)), S(lib));
  const pw = await t.sh('cat /etc/ladder_pass/rung05 2>&1; cat /etc/ladder_pass/rung34 2>&1');
  check(`${id}: ${me} cannot read ladder passwords`, !CODE32.test(S(pw)), S(pw));
  const sudoAll = await t.sh('sudo -n /bin/cat /etc/shadow 2>&1 | head -2; sudo -n /bin/bash -c id 2>&1 | head -2');
  check(`${id}: sudo does not give ${me} root (no command outside the checker is allowed)`, !/root|uid=0|:\$/.test(S(sudoAll).replace(/not allowed|password is required/g, '')) && /password is required|not allowed/.test(S(sudoAll)), S(sudoAll));
  const other = await t.sh('sudo -n -u rung01 id 2>&1 | head -2; sudo -n -u ph_amira id 2>&1 | head -2');
  check(`${id}: ${me} cannot act as a ladder user or as the fictional staff`, !/uid=11001|uid=116/.test(S(other)) && /password is required|not allowed/.test(S(other)), S(other));
  const mine = await t.sh('ls -l /usr/local/bin/mission-check; ls /opt/ladder 2>&1 | head -1; sudo -n -l 2>&1 | grep -c "verify_run.py"');
  check(`${id}: the checker program is root-owned and not writable by ${me}; the folder with the checking code cannot be entered`,
    /^-rwxr-xr-x \d+ root root /.test(S(mine).split('\n')[0]) && /Permission denied/.test(S(mine)), S(mine));
  const hits = await readableCopies(t, answerOf(id));
  check(`${id}: the mission's confirmation code is in no file ${me} can read (${hits.join(', ') || 'none'})`, hits.length === 0, JSON.stringify(hits));
  const first = await mc(t);
  check(`${id}: mission-check before any work: refuses, shows NOT YET items, prints no code`, notYet(first, /NOT YET/), first.text.slice(0, 400));
}

/** After the solve: submit, record, retry offered. */
async function finishMission(t, id, r) {
  check(`${id}: mission-check passes and prints "confirmation code: ..."`, r.status === 0 && !!r.code, r.text.slice(-300));
  check(`${id}: the printed code is this mission's code`, r.code === answerOf(id), `${r.code}`);
  const wrong = await c.post(`/levels/${id}/submit`, { flag: 'Q'.repeat(32) });
  check(`${id}: a wrong code is refused kindly`, wrong.json?.correct === false);
  const ok = await c.post(`/levels/${id}/submit`, { flag: r.code });
  check(`${id}: the printed code is accepted`, ok.json?.correct === true && ok.json?.newlyCompleted === true, JSON.stringify(ok.json));
  const v = await extra(id);
  check(`${id}: the page shows it done`, v?.completed === true && v?.state === 'completed', JSON.stringify(v));
}

// ------------------------------------------------------------------ the solutions, as a learner would write them
const E07_SH = String.raw`cd "$HOME/logs" || exit 1
first=$(grep -h Accepted *-auth.log | grep -v ' from 10\.20\.' | sort | head -1)
acct=$(echo "$first" | awk '{print $9}')
ip=$(echo "$first" | awk '{print $11}')
host=$(echo "$first" | awk '{print $4}')
when=$(echo "$first" | awk '{print $3}')
later=$(grep -h "Accepted password for $acct from $ip" *-auth.log | awk '{print $4}' | grep -vx "$host" | head -1)
fails=$(grep -h "Failed password for $acct from $ip" *-auth.log | wc -l)
{
echo "account: $acct"
echo "source_ip: $ip"
echo "first_host: $host"
echo "success_time: $when"
echo "failures_before_success: $fails"
echo "later_host: $later"
echo "conclusion: B"
echo "evidence: $first"
grep -h "Failed password for $acct from $ip" *-auth.log | sort | head -3 | sed 's/^/evidence: /'
grep -h "sudo:.*$acct" *-auth.log | sed 's/^/evidence: /'
echo "observation: $host accepted a password for $acct from $ip at $when after $fails failed passwords from that address"
echo "observation: $later accepted the same account from the same address later, and then sudo ran 2 commands as root"
echo "inference: the owner probably did not type these logins, because the address is outside 10.20 and never appeared for this account before; the logs cannot tell who typed the password"
} > "$HOME/findings.txt"
`;

const E12_SH = String.raw`#!/bin/bash
cd "$HOME/site" || exit 1
rec() { awk -F'|' -v a="$1" -v p="$2" '!/^#/ && $3==a && $4==p {f=1} END{exit !f}' "$HOME/changes.txt" && echo authorized || echo needs-review; }
{
  sha256sum -c ../baseline.sha256 2>/dev/null | sed -n 's/: FAILED$//p' | while IFS= read -r p; do echo "changed $(rec modify "$p") $p"; done
  sed 's/^[0-9a-f]*  //' ../baseline.sha256 | sort > /tmp/e12.then
  find . -type f | sed 's|^\./||' | sort > /tmp/e12.now
  comm -13 /tmp/e12.then /tmp/e12.now | while IFS= read -r p; do echo "added $(rec add "$p") $p"; done
  comm -23 /tmp/e12.then /tmp/e12.now | while IFS= read -r p; do echo "removed $(rec remove "$p") $p"; done
  echo "caveat: a hash difference shows that a file differs, not who changed it or why; a change record is a claim, not proof"
} > "$HOME/report.txt"
rm -f /tmp/e12.then /tmp/e12.now
`;

const E11_PY = String.raw`#!/usr/bin/env python3
import csv
import sys
from datetime import date


def load_csv(path):
    with open(path, newline="") as f:
        return list(csv.DictReader(f))


def load_settings(path):
    out = {}
    with open(path) as f:
        for line in f:
            if ":" in line:
                key, value = line.split(":", 1)
                out[key.strip()] = value.strip()
    return out


def report(users, memberships, policy, as_of, inactive_days):
    findings = []
    by_user = {u["user"]: u for u in users}
    groups_of = {}
    for m in memberships:
        groups_of.setdefault(m["user"], set()).add(m["group"])
    for name, have in groups_of.items():
        if name not in by_user:
            findings += [f"UNKNOWN {name} {g}" for g in have]
    for u in users:
        name = u["user"]
        have = groups_of.get(name, set())
        if u["status"] == "disabled":
            findings += [f"EXTRA {name} {g}" for g in have]
            continue
        rows = [p for p in policy if p["department"] in ("*", u["department"])]
        required = {p["group"] for p in rows if p["rule"] == "required"}
        listed = {p["group"] for p in rows}
        findings += [f"MISSING {name} {g}" for g in required - have]
        findings += [f"EXTRA {name} {g}" for g in have - listed]
        if not u["last_login"] or (as_of - date.fromisoformat(u["last_login"])).days > inactive_days:
            findings.append(f"INACTIVE {name}")
    return findings


def main():
    folder = sys.argv[1]
    users = load_csv(f"{folder}/users.csv")
    memberships = load_csv(f"{folder}/memberships.csv")
    policy = load_csv(f"{folder}/policy.csv")
    settings = load_settings(f"{folder}/policy.txt")
    as_of = date.fromisoformat(settings["as_of"])
    for line in sorted(set(report(users, memberships, policy, as_of, int(settings["inactive_days"])))):
        print(line)


if __name__ == "__main__":
    main()
`;
const swap = (text, a, b) => { if (!text.includes(a)) throw new Error(`test bug: ${a} not in the program`); return text.replace(a, b); };

// ================================================================== E07 log investigation
await fastForward(c, 9);
{
  console.log('\nE07 authentication-log investigation');
  const v = await extra('E07');
  check('E07 opens after Level 8; E08 (16), E12 (17) and E11 (23) are still locked',
    v?.state === 'available' && (await extra('E08')).state === 'locked' && (await extra('E12')).state === 'locked' && (await extra('E11')).state === 'locked');
  const t = await sideTerm(c, 'E07');
  try {
    await commonFacts(t, 'E07', '07');
    const q = S(await t.sh('cat QUESTION.txt'));
    check('E07: the question names the logs, the keys and the checker', /findings\.txt/.test(q) && /mission-check/.test(q) && /failures_before_success/.test(q) && /observation/.test(q), q.slice(0, 200));
    const files = await t.sh('ls logs; wc -l logs/*-auth.log | tail -n 1; stat -c "%U %a" logs/web01-auth.log');
    check('E07: three auth logs (web01, db01, vpn01), owned by the learner, with a few hundred lines in all', /db01-auth\.log/.test(S(files)) && /vpn01-auth\.log/.test(S(files)) && /web01-auth\.log/.test(S(files)) && /\b(\d{3}) total/.test(S(files)) && /ex07 640/.test(S(files)), S(files));
    // the noise is real: the busiest address is the scanner, which never got in
    const busiest = S(await t.sh("grep -ho 'from [0-9.]*' logs/*-auth.log | sort | uniq -c | sort -rn | head -n 1"));
    const scanner = busiest.match(/from (198\.51\.100\.\d+)/)?.[1];
    check('E07: the address with the most log lines is a scanner in 198.51.100.x', !!scanner, busiest);
    const scanOk = S(await t.sh(`grep -h Accepted logs/*-auth.log | grep -c ${scanner}; true`));
    check('E07: the scanner never has an accepted login', scanOk.trim().split('\n')[0].trim() === '0', scanOk);
    const outside = S(await t.sh("grep -h Accepted logs/*-auth.log | grep -vc ' from 10\\.20\\.'; true"));
    check('E07: exactly two logins from outside the clinic range are accepted (the first host, then the second)', outside.trim().split('\n')[0].trim() === '2', outside);

    // nothing written yet: refused
    let r = await mc(t);
    check('E07: no findings file yet: refused and the output says to write it', notYet(r, /NOT YET\s+~\/findings\.txt exists/), r.text.slice(0, 300));
    // the careless answer: count addresses
    await put(t, '~/findings.txt', `account: admin\nsource_ip: ${scanner}\nfirst_host: web01\nsuccess_time: 00:00:01\nfailures_before_success: 100\nlater_host: db01\nconclusion: A\nevidence: not a log line\n`);
    r = await mc(t);
    check('E07 near miss: the answer a plain count gives (the scanner) is refused', notYet(r, /NOT YET\s+account/) && /NOT YET\s+source_ip/.test(r.text) && /NOT YET\s+conclusion/.test(r.text), r.text.slice(0, 600));
    // build the real answer with real commands, then make careful mistakes on copies of it
    await put(t, '~/solve07.sh', E07_SH);
    await t.sh('bash ~/solve07.sh; cp ~/findings.txt /tmp/e07.good');
    const f = S(await t.sh('cat ~/findings.txt'));
    const acct = f.match(/^account: (\S+)/m)?.[1], ip = f.match(/^source_ip: (\S+)/m)?.[1];
    check('E07: the investigation produced the outside address and a staff account (not the scanner)', !!acct && /^203\.0\.113\.\d+$/.test(ip) && ip !== scanner, f.slice(0, 300));
    const variant = async (what, edit, re, extraRe) => {
      await t.sh(`cp /tmp/e07.good ~/findings.txt; ${edit}`);
      const x = await mc(t);
      check(`E07 near miss: ${what}`, notYet(x, re) && (!extraRe || extraRe.test(x.text)), x.text.slice(0, 700));
      return x;
    };
    await variant('a wrong failure count (one too many) is refused', 'n=$(grep ^failures_before_success ~/findings.txt | cut -d" " -f2); sed -i "s/^failures_before_success: .*/failures_before_success: $((n+1))/" ~/findings.txt', /NOT YET\s+failures_before_success/);
    await variant('conclusion A (proof of theft) claims more than the logs show', 'sed -i "s/^conclusion: B/conclusion: A/" ~/findings.txt', /NOT YET\s+conclusion/);
    await variant('conclusion C (nothing suspicious) claims less than the logs show', 'sed -i "s/^conclusion: B/conclusion: C/" ~/findings.txt', /NOT YET\s+conclusion/);
    await variant('a retyped evidence line (one extra space) is not the log line', 'sed -i "0,/^evidence: /s/sshd/sshd /" ~/findings.txt', /NOT YET\s+evidence: at least 4 lines, each a real log line copied exactly/);
    await variant('evidence from the scanner is a real line but not about that account, so it is refused', `grep -h "Invalid user" ~/logs/*-auth.log | head -n 1 | sed 's/^/evidence: /' >> ~/findings.txt`, /NOT YET\s+evidence: only lines about that account/);
    await variant('only two evidence lines is not enough', 'grep -v "^evidence: " /tmp/e07.good > /tmp/e07.t; grep "^evidence: " /tmp/e07.good | head -n 2 >> /tmp/e07.t; cat /tmp/e07.t > ~/findings.txt', /NOT YET\s+evidence: at least 4 lines/);
    await variant('evidence without the first successful login is refused', 'grep -v "Accepted password" ~/findings.txt > /tmp/e07.t; cat /tmp/e07.t > ~/findings.txt', /NOT YET\s+evidence includes that first successful login/);
    await variant('observations that hedge ("probably ...") are not observations', 'sed -i "s/^observation: /observation: it probably means /" ~/findings.txt', /NOT YET\s+observation/);
    await variant('an inference that claims proof is refused', 'sed -i "s/^inference: .*/inference: this proves the password was stolen/" ~/findings.txt', /NOT YET\s+inference/);
    await variant('no inference line at all is refused', 'grep -v "^inference:" /tmp/e07.good > ~/findings.txt', /NOT YET\s+inference/);
    const leak = await variant('the checker does not give the answers away in its refusal (account, address, time stay out of its output)', 'sed -i "s/^account: .*/account: nobody/; s/^source_ip: .*/source_ip: 192.0.2.1/; s/^success_time: .*/success_time: 00:00:00/" ~/findings.txt', /NOT YET\s+account/);
    const when = f.match(/^success_time: (\S+)/m)?.[1];
    check('E07: the refusal names none of the true account, address or time', !leak.text.includes(ip) && !leak.text.includes(acct) && !leak.text.includes(when), leak.text.slice(0, 500));
    // damage the evidence: the checker notices
    await t.sh('cp ~/logs/db01-auth.log /tmp/db01.keep; : > ~/logs/db01-auth.log; cp /tmp/e07.good ~/findings.txt');
    r = await mc(t);
    check('E07: emptying a log file is noticed ("the three log files are all still there")', notYet(r, /NOT YET\s+the three log files are all still there/), r.text.slice(0, 400));
    await t.sh('cat /tmp/db01.keep > ~/logs/db01-auth.log; rm -f /tmp/db01.keep /tmp/e07.t; cp /tmp/e07.good ~/findings.txt');
    r = await mc(t);
    await finishMission(t, 'E07', r);
    check('E07: the checker changed none of the learner\'s files (findings are as written)', S(await t.sh('cmp /tmp/e07.good ~/findings.txt && echo same')).trim().endsWith('same'));
    await verifyMistakes(t, 'E07'); await verifyDocs(t, 'E07');
    const again = await t.sh('mission-check >/dev/null 2>&1; echo $?');
    check('E07: running mission-check again after completion still works and still passes', S(again).trim() === '0');
    await t.sh('rm -f /tmp/e07.good');
  } finally { await t.close(); }
}

// ================================================================== E12 file integrity
await fastForward(c, 17);
{
  console.log('\nE08 and E12 open at Levels 16 and 17');
  const a = await extra('E08'), b = await extra('E12');
  check('E08 is open after Level 16; E12 (Level 17) is still locked until Level 17 is done', a?.state === 'available' && b?.state === 'locked', JSON.stringify([a?.state, b?.state]));
}
await fastForward(c, 18);
{
  console.log('\nE12 file integrity');
  check('E12 opens after Level 17', (await extra('E12'))?.state === 'available');
  const t = await sideTerm(c, 'E12');
  try {
    await commonFacts(t, 'E12', '12');
    const q = S(await t.sh('cat QUESTION.txt'));
    check('E12: the question names the baseline, the records, the report format and the checker', /baseline\.sha256/.test(q) && /changes\.txt/.test(q) && /CATEGORY STATUS PATH/.test(q) && /mission-check/.test(q) && /caveat:/.test(q), q.slice(0, 200));
    const shape = await t.sh('find site -type f | wc -l; wc -l < baseline.sha256');
    check('E12: 12 files in the folder now and 12 lines in the baseline', S(shape).trim().split('\n').map((x) => x.trim()).join() === '12,12', S(shape));
    const hashes = await t.sh('cd ~/site && sha256sum -c ../baseline.sha256 2>/dev/null | grep -c FAILED; true');
    check('E12: sha256sum -c finds failures (changed and removed files show up in it)', Number(S(hashes).trim().split('\n')[0]) >= 5, S(hashes));
    // the touched file has the old content but a new modification time
    const touched = S(await t.sh("find ~/site -type f ! -newermt 2024-01-01 -printf '%P\\n'")).trim();
    check('E12: exactly one file has an old modification time (touched, content unchanged)', touched.length > 0 && !touched.includes('\n'), touched);
    const same = await t.sh(`cd ~/site && sha256sum -c ../baseline.sha256 2>/dev/null | grep -F -- "${touched}:"`);
    check('E12: that touched file passes the hash check, so it is not a change', new RegExp(`${touched.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}: OK`).test(S(same)), S(same));
    let r = await mc(t);
    check('E12: no report yet: refused, tells the learner to write it', notYet(r, /NOT YET\s+~\/report\.txt exists/), r.text.slice(0, 300));

    await put(t, '~/report.sh', E12_SH);
    await t.sh('bash ~/report.sh; cp ~/report.txt /tmp/e12.good');
    const rep = S(await t.sh('cat ~/report.txt'));
    check('E12: the report has ten findings and a caveat, with statuses from the change records',
      rep.split('\n').filter((l) => /^(changed|added|removed) (authorized|needs-review) /.test(l)).length === 10 && /^caveat:/m.test(rep) && /authorized/.test(rep) && /needs-review/.test(rep), rep);
    const variant = async (what, edit, re, extraRe) => {
      await t.sh(`cp /tmp/e12.good ~/report.txt; ${edit}`);
      const x = await mc(t);
      check(`E12 near miss: ${what}`, notYet(x, re) && (!extraRe || extraRe.test(x.text)), x.text.slice(0, 700));
    };
    await variant('listing the touched file as changed (judging by modification time) is refused', `printf '%s\\n' "changed needs-review ${touched}" >> ~/report.txt`, /NOT YET\s+the 'changed' lines name exactly/);
    await variant('dropping the removed files is refused', 'grep -v "^removed" /tmp/e12.good > ~/report.txt', /NOT YET\s+the 'removed' lines name exactly/);
    await variant('forgetting the added files is refused (sha256sum -c never mentions them)', 'grep -v "^added" /tmp/e12.good > ~/report.txt', /NOT YET\s+the 'added' lines name exactly/);
    await variant('marking everything needs-review is refused (authorized ones exist)', 'sed -i "s/ authorized / needs-review /" ~/report.txt', /NOT YET\s+every STATUS is right/);
    await variant('marking everything authorized is refused', 'sed -i "s/ needs-review / authorized /" ~/report.txt', /NOT YET\s+every STATUS is right/);
    await variant('a line in the wrong shape is refused', 'echo "somebody edited the config, I think" >> ~/report.txt', /NOT YET\s+every line of the report is CATEGORY STATUS PATH or a caveat/);
    await variant('no caveat is refused (it is only counted, and the output says so)', 'grep -v "^caveat:" /tmp/e12.good > ~/report.txt', /NOT YET\s+the report has a caveat line/, /only counts characters/);
    await variant('a one-word caveat is refused', 'sed -i "s/^caveat:.*/caveat: unsure/" ~/report.txt', /NOT YET\s+the report has a caveat line/);
    // a change record is a claim about an action: any record for the same path is NOT enough
    const alt = S(await t.sh("sed 's/[$]3==a && [$]4==p/$4==p/' ~/report.sh > ~/report2.sh; grep -c '[$]4==p' ~/report2.sh; grep -c '[$]3==a' ~/report2.sh; true"));
    check('E12: the path-only variant of the learner script was really made', alt.trim().split('\n').map((x) => x.trim()).join() === '1,0', alt);
    await t.sh('bash ~/report2.sh');
    r = await mc(t);
    check('E12 near miss: matching a change record by path only (ignoring the action) authorizes a removal that the record calls a modification, so it is refused', notYet(r, /NOT YET\s+every STATUS is right/), r.text.slice(0, 500));
    // repairing is not allowed: the evidence must stay as it was found
    await t.sh('cp /tmp/e12.good ~/report.txt; f=$(find ~/site -type f | sort | head -n 1); cp "$f" /tmp/e12.keep; echo "# repaired" >> "$f"');
    r = await mc(t);
    check('E12 near miss: touching a file in ~/site (a "repair") is caught even though the report is right', notYet(r, /NOT YET\s+~\/site is exactly as it was found/), r.text.slice(0, 400));
    await t.sh('f=$(find ~/site -type f | sort | head -n 1); cat /tmp/e12.keep > "$f"; rm -f /tmp/e12.keep');
    await t.sh('echo "x" >> ~/changes.txt');
    r = await mc(t);
    check('E12 near miss: editing the change records is caught', notYet(r, /NOT YET\s+baseline\.sha256 and changes\.txt are untouched/), r.text.slice(0, 400));
    await t.sh('sed -i "\\$d" ~/changes.txt; cp /tmp/e12.good ~/report.txt');
    r = await mc(t);
    await finishMission(t, 'E12', r);
    await verifyMistakes(t, 'E12'); await verifyDocs(t, 'E12');
    const left = await t.sh('ls /tmp | grep -c "^e12\\.\\(then\\|now\\)"; true');
    check('E12: the learner\'s own scratch files were removed by the learner\'s script (nothing of the checker is left in /tmp)', S(left).trim().split('\n')[0].trim() === '0', S(left));
    await t.sh('rm -f /tmp/e12.good');
  } finally { await t.close(); }
}

// ================================================================== E08 processes and sockets
const NC = (port) => `nc -vw 2 127.0.0.1 ${port} 2>&1 | head -n 3; true`;
const pidOn = (port) => `ss -ltnp | awk '$4 ~ /:${port}$/' | grep -o 'pid=[0-9]*' | head -n 1 | cut -d= -f2`;
/** What a learner reads first: the setting, the log, who answers on 7101. */
async function e08Variant(t) {
  const conf = S(await t.sh('grep "^port" ~/svc/queue.conf'));
  const log = S(await t.sh('tail -n 1 ~/svc/queue.log 2>&1'));
  const wrong = /port\s*=\s*7111/.test(conf), badPath = /cannot read the data file/.test(log), squat = /cannot listen/.test(log);
  return wrong ? 'wrong-port' : badPath ? 'bad-path' : squat ? 'squatter' : 'unknown';
}
const killOn = (port) => `p=$(${pidOn(port)}); [ -n "$p" ] && kill $p; sleep 1`;
async function e08Fix(t, variant) {
  if (variant === 'wrong-port') {
    await t.sh(`${killOn(7111)}; sed -i 's/^port = .*/port = 7101/' ~/svc/queue.conf; ~/svc/start.sh queue; sleep 1`);
  } else if (variant === 'bad-path') {
    await t.sh('sed -i "s|^data = .*|data = $HOME/svc/queue.dat|" ~/svc/queue.conf; ~/svc/start.sh queue; sleep 1');
  } else if (variant === 'squatter') {
    await t.sh(`${killOn(7101)}; ~/svc/start.sh queue; sleep 1`);
  }
}
/** The near miss that belongs to a fault, then the real repair; returns the checker's answer. */
async function e08Cycle(t, variant, label) {
  let r, fixed = false;
  if (variant === 'wrong-port') {
    await t.sh("sed -i 's/^port = .*/port = 7101/' ~/svc/queue.conf; ~/svc/start.sh queue; sleep 1");
    r = await mc(t);
    check(`${label} near miss (wrong-port): port 7101 answers after the setting is fixed, but the old queue is still running on 7111, so two queues is refused`, notYet(r, /NOT YET\s+exactly one clinic-queue process is running/) && /ok\s+port 7101 answers/.test(r.text), r.text.slice(0, 600));
    await t.sh(`${killOn(7111)}`);
    fixed = true;
  } else if (variant === 'bad-path') {
    await put(t, '/tmp/fake.py', 'import socket\ns = socket.socket()\ns.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)\ns.bind(("127.0.0.1", 7101))\ns.listen(5)\nwhile True:\n    c, _ = s.accept()\n    c.sendall(b"CLINIC-QUEUE ready ticket=1\\n")\n    c.close()\n');
    await t.sh('( setsid python3 /tmp/fake.py > /dev/null 2>&1 < /dev/null & ); sleep 1');
    r = await mc(t);
    check(`${label} near miss (bad-path): a stand-in that prints the right banner on 7101 is refused (it is not the real queue.py), and the settings are still wrong`, notYet(r, /NOT YET\s+what listens on 7101 is the real clinic-queue/) && /ok\s+port 7101 answers/.test(r.text) && /NOT YET\s+queue\.conf says port 7101/.test(r.text), r.text.slice(0, 700));
    await t.sh(`${killOn(7101)}; rm -f /tmp/fake.py`);
  } else if (variant === 'squatter') {
    await t.sh(`${killOn(7101)}`);
    r = await mc(t);
    check(`${label} near miss (squatter): removing the old program and stopping there leaves nothing on 7101, so it is refused`, notYet(r, /NOT YET\s+port 7101 answers/) && /ok\s+the retired old-queue program is not running/.test(r.text), r.text.slice(0, 600));
  }
  if (!fixed) await e08Fix(t, variant);
  const b = S(await t.sh(NC(7101)));
  check(`${label}: after the repair nc to 7101 prints the real queue banner`, /CLINIC-QUEUE ready ticket=\d+/.test(b), b);
  return mc(t);
}
/** Build one of the three faults by hand from a repaired state (the services are the learner's own processes, so a test can do what a learner could). */
async function e08Make(t, variant) {
  await t.sh(`${killOn(7101)}; ${killOn(7111)}`);
  const conf = (port, data) => `printf '# clinic-queue settings\\nport = ${port}\\ndata = %s/svc/${data}\\n' "$HOME" > ~/svc/queue.conf`;
  if (variant === 'wrong-port') await t.sh(`${conf(7111, 'queue.dat')}; ~/svc/start.sh queue; sleep 1`);
  else if (variant === 'bad-path') await t.sh(`${conf(7101, 'queue.dta')}; ~/svc/start.sh queue; sleep 1`);
  else await t.sh(`${conf(7101, 'queue.dat')}; ~/svc/start.sh old-queue; sleep 1; ~/svc/start.sh queue; sleep 1`);
}
{
  console.log('\nE08 processes and sockets');
  const t = await sideTerm(c, 'E08');
  try {
    await commonFacts(t, 'E08', '08');
    const q = S(await t.sh('cat QUESTION.txt'));
    check('E08: the question names both services, the ports, the rules and the checker', /7101/.test(q) && /7102/.test(q) && /clinic-lookup/.test(q) && /start\.sh/.test(q) && /mission-check/.test(q), q.slice(0, 200));
    const procs = S(await t.sh('ps -u $USER -o pid,args | grep -E "lookup|queue" | grep -v grep'));
    check('E08: clinic-lookup is a real running process of the learner (python3 lookup.py)', /python3 lookup\.py/.test(procs), procs);
    const ss = S(await t.sh('ss -ltnp'));
    check('E08: ss -ltnp shows 7102 held by a python3 process with a PID (the learner can see their own processes)', /:7102\b.*users:\(\("python3",pid=\d+/.test(ss), ss);
    const l1 = S(await t.sh(NC(7102)));
    check('E08: nc to 7102 prints the lookup banner', /CLINIC-LOOKUP ready/.test(l1), l1);
    const variant = await e08Variant(t);
    check(`E08: the facts the learner can read identify one of the three planned faults (${variant})`, ['wrong-port', 'bad-path', 'squatter'].includes(variant), variant);
    const q1 = S(await t.sh(NC(7101))), q2 = S(await t.sh(NC(7111)));
    if (variant === 'wrong-port') check('E08 (wrong-port): 7101 refuses the connection and the queue answers on 7111', /refused/i.test(q1) && /CLINIC-QUEUE ready/.test(q2), q1 + q2);
    if (variant === 'bad-path') check('E08 (bad-path): nothing listens on 7101 or 7111, and the log says which file it could not read', /refused/i.test(q1) && /refused/i.test(q2) && /queue\.dta/.test(S(await t.sh('tail -n 1 ~/svc/queue.log'))), q1 + q2);
    if (variant === 'squatter') check('E08 (squatter): 7101 answers, but with the retired service\'s banner; the log says the port is taken', /OLD-QUEUE retired/.test(q1) && /cannot listen/.test(S(await t.sh('tail -n 1 ~/svc/queue.log'))), q1);
    const lp = S(await t.sh('pgrep -f "python3 lookup.py" | head -n 1')).trim();
    check('E08: pgrep finds the lookup service by name', /^\d+$/.test(lp), lp);

    // near misses, different for each fault, then the real repair
    let r = await e08Cycle(t, variant, 'E08');
    await finishMission(t, 'E08', r);
    const lp2 = S(await t.sh('pgrep -f "python3 lookup.py" | head -n 1')).trim();
    check('E08: clinic-lookup is the same process (same PID) as at the start', lp2 === lp, `${lp} -> ${lp2}`);
    check('E08: the repair left the settings in a state where a restart gives the same result: stop the queue, start it again, it answers on 7101',
      /CLINIC-QUEUE ready/.test(S(await t.sh(`${killOn(7101)}; ~/svc/start.sh queue; sleep 1; ${NC(7101)}`))));
    r = await mc(t);
    check('E08: mission-check still passes after that restart', r.status === 0 && r.code === answerOf('E08'), r.text.slice(-200));
    // the same mission, each fault built by hand: its near miss, its repair, and the checker agrees
    for (const v of ['wrong-port', 'bad-path', 'squatter']) {
      await e08Make(t, v);
      const seen = await e08Variant(t);
      check(`E08 (${v} rebuilt by hand): the facts a learner reads identify it`, seen === v, seen);
      const rr = await e08Cycle(t, v, `E08 (${v} by hand)`);
      check(`E08 (${v} by hand): after its repair mission-check passes and prints this mission's code`, rr.status === 0 && rr.code === answerOf('E08'), rr.text.slice(-300));
    }
    // changing the code is refused
    await t.sh('cp ~/svc/queue.py /tmp/queue.keep; echo "# edited" >> ~/svc/queue.py');
    r = await mc(t);
    check('E08 near miss: editing queue.py is refused ("the code is unchanged")', notYet(r, /NOT YET\s+queue\.py, lookup\.py, old-queue\.py and start\.sh are unchanged/), r.text.slice(0, 400));
    await t.sh('cat /tmp/queue.keep > ~/svc/queue.py; rm -f /tmp/queue.keep');
    // an editor that has queue.py open is not a second queue (only python processes count)
    await t.sh('( setsid sleep 60 < /dev/null > /dev/null 2>&1 & echo $! > /tmp/e08.sleeper )');
    r = await mc(t);
    check('E08: an unrelated process (sleep) does not count as a second queue', r.status === 0 && !!r.code, r.text.slice(-200));
    // restarting the healthy lookup is a change nobody asked for
    await t.sh('kill $(pgrep -f "python3 lookup.py"); sleep 1; ~/svc/start.sh lookup; sleep 1');
    r = await mc(t);
    check('E08 near miss: restarting clinic-lookup is refused ("it is the same process"), although lookup still answers', notYet(r, /NOT YET\s+and it is the same process/) && /ok\s+clinic-lookup still answers/.test(r.text), r.text.slice(0, 600));
    await t.sh('kill $(cat /tmp/e08.sleeper); rm -f /tmp/e08.sleeper; true');
    await verifyMistakes(t, 'E08'); await verifyDocs(t, 'E08');
    await t.close();
    const rs = await c.post('/levels/E08/reset', { confirm: true });
    check('E08: "Reset this level" accepted', rs.json?.ok === true, JSON.stringify(rs.json));
  } finally { await t.close().catch(() => {}); }
  const t2 = await sideTerm(c, 'E08');
  try {
    const a = S(await t2.sh(NC(7102)));
    check('E08: after "Reset this level" the lookup service is running again (the starting situation is rebuilt with real processes)', /CLINIC-LOOKUP ready/.test(a), a);
    const again = await e08Variant(t2);
    check(`E08: and the queue is in a faulty state again (${again})`, ['wrong-port', 'bad-path', 'squatter'].includes(again), again);
    const r = await mc(t2);
    check('E08: mission-check refuses again on the reset situation', notYet(r, /NOT YET/), r.text.slice(0, 300));
  } finally { await t2.close(); }
}

// ================================================================== E11 access review in Python
await fastForward(c, 24);
{
  console.log('\nE11 access review in Python');
  check('E11 opens after Level 23', (await extra('E11'))?.state === 'available');
  const t = await sideTerm(c, 'E11');
  try {
    await commonFacts(t, 'E11', '11');
    const q = S(await t.sh('cat QUESTION.txt'));
    check('E11: the question names the data files, the four finding kinds and the checker', /MISSING/.test(q) && /EXTRA/.test(q) && /INACTIVE/.test(q) && /UNKNOWN/.test(q) && /policy\.txt/.test(q) && /mission-check/.test(q), q.slice(0, 200));
    const files = S(await t.sh('ls review; wc -l < review/users.csv; head -n 2 review/users.csv; python3 --version'));
    check('E11: the review folder has the data, a starter and a warm-up; Python 3 is installed', /review\.py/.test(files) && /warmup\.py/.test(files) && /memberships\.csv/.test(files) && /user,department,status,last_login/.test(files) && /Python 3\./.test(files), files);
    const warm = S(await t.sh('cd ~/review && python3 warmup.py'));
    check('E11: the warm-up runs and prints set differences and a number of days', /rows: 24/.test(warm) && /in wanted but not in have/.test(warm) && /days between: 62/.test(warm), warm.slice(0, 400));
    const idx = S(await t.sh('python3 ~/review/review.py ~/review; echo "rc=$?"'));
    check('E11: the starter runs and finds nothing yet (report() is empty)', /rc=0/.test(idx) && idx.trim() === 'rc=0', idx);
    await verifyMistakes(t, 'E11'); await verifyDocs(t, 'E11');
    let r = await mc(t);
    check('E11: the starter is refused: the output is not the expected lines on the real data', notYet(r, /NOT YET\s+on the real data the output is exactly the expected lines/), r.text.slice(0, 500));
    // near misses: each is a typical slip in the logic of the review
    const nearMisses = [
      ['an off-by-one on the inactivity limit (>= instead of >) reports a user who is exactly at the limit', swap(E11_PY, '.days > inactive_days', '.days >= inactive_days'), /NOT YET\s+on the real data/],
      ['forgetting that a disabled user has no required groups and only extra ones (it reports them like active users)', swap(E11_PY, '        if u["status"] == "disabled":\n            findings += [f"EXTRA {name} {g}" for g in have]\n            continue\n', ''), /NOT YET\s+on (the real data|data it has never seen)/],
      ['looking at the user\'s own department only, forgetting the * rows', swap(E11_PY, 'p["department"] in ("*", u["department"])', 'p["department"] == u["department"]'), /NOT YET\s+on (the real data|data it has never seen)/],
      ['not removing repeated lines when a membership row repeats (UNKNOWN printed once per row)', swap(swap(E11_PY, 'sorted(set(report(', 'sorted((report('), '    for name, have in groups_of.items():\n        if name not in by_user:\n            findings += [f"UNKNOWN {name} {g}" for g in have]\n', '    for m in memberships:\n        if m["user"] not in by_user:\n            findings.append(f"UNKNOWN {m[\'user\']} {m[\'group\']}")\n'), /NOT YET\s+on (the real data|data it has never seen)/],
      ['leaving out the UNKNOWN people (a membership of someone who is not in users.csv)', swap(E11_PY, '            findings += [f"UNKNOWN {name} {g}" for g in have]', '            pass'), /NOT YET\s+on (the real data|data it has never seen)/],
      ['forgetting people who never logged in (empty last_login) or crashing on them', swap(E11_PY, 'if not u["last_login"] or (as_of', 'if (as_of'), /NOT YET\s+(it runs on ~\/review|on (the real data|data it has never seen))/],
    ];
    for (const [what, prog, re] of nearMisses) {
      check(`E11 near miss prepared (${what.slice(0, 40)}...) differs from the good program`, prog !== E11_PY);
      await put(t, '~/review/review.py', prog);
      r = await mc(t);
      check(`E11 near miss: ${what}: refused, no code`, notYet(r, re), r.text.slice(0, 600));
    }
    // correct on the sample, wrong everywhere else: the answer is stored, not computed
    await put(t, '~/review/review.py', E11_PY);
    await t.sh('python3 ~/review/review.py ~/review > ~/review.saved; wc -l < ~/review.saved');
    await put(t, '~/review/review.py', 'import sys\nprint(open("/home/ex11/review.saved").read(), end="")\n');
    r = await mc(t);
    check('E11 near miss: a program that prints this data\'s saved answer passes on the real data and fails on the unseen data',
      notYet(r, /NOT YET\s+on data it has never seen/) && /ok\s+on the real data/.test(r.text), r.text.slice(0, 600));
    // editing the input to make the program pass
    await put(t, '~/review/review.py', E11_PY);
    await t.sh('cp ~/review/users.csv /tmp/e11.users; printf "\\n" >> ~/review/users.csv');
    r = await mc(t);
    check('E11 near miss: editing the input data is caught', notYet(r, /NOT YET\s+the input users\.csv is untouched/), r.text.slice(0, 400));
    await t.sh('cat /tmp/e11.users > ~/review/users.csv; rm -f /tmp/e11.users ~/review.saved');
    const out = S(await t.sh('python3 ~/review/review.py ~/review | cut -d" " -f1 | sort | uniq -c'));
    check('E11: the good program on the real data prints all four kinds of finding', ['MISSING', 'EXTRA', 'INACTIVE', 'UNKNOWN'].every((k) => new RegExp(`\\d+ ${k}\\b`).test(out)), out);
    const sorted = S(await t.sh('python3 ~/review/review.py ~/review > /tmp/e11.o; LC_ALL=C sort -u /tmp/e11.o | cmp - /tmp/e11.o && echo sorted-unique; rm -f /tmp/e11.o'));
    check('E11: the output is sorted with no repeats', /sorted-unique/.test(S(sorted)), sorted);
    r = await mc(t);
    await finishMission(t, 'E11', r);
    check('E11: the checker changed none of the learner\'s files (the program is still what was written)', S(await t.sh('grep -c "inactive_days" ~/review/review.py')).trim() !== '0');
    const noArg = S(await t.sh('python3 ~/review/review.py 2>&1 | tail -n 1'));
    check('E11: running the program with no folder fails with a Python error (as the debrief says)', /IndexError/.test(noArg), noArg);
  } finally { await t.close(); }
}

// ================================================================== fresh instances: every mission is solvable again, with new data and a new code
const SOLVERS = {
  E07: async (t) => {
    await put(t, '~/solve07.sh', E07_SH);
    await t.sh('bash ~/solve07.sh');
    return { r: await mc(t), sig: S(await t.sh('cat ~/logs/*-auth.log | md5sum')).trim() };
  },
  E08: async (t) => {
    const variant = await e08Variant(t);
    await e08Fix(t, variant);
    return { r: await mc(t), sig: variant };
  },
  E11: async (t) => {
    await put(t, '~/review/review.py', E11_PY);
    return { r: await mc(t), sig: S(await t.sh('md5sum < ~/review/memberships.csv')).trim() };
  },
  E12: async (t) => {
    await put(t, '~/report.sh', E12_SH);
    await t.sh('bash ~/report.sh');
    return { r: await mc(t), sig: S(await t.sh('md5sum < ~/changes.txt')).trim() };
  },
};
{
  console.log('\nFresh instances (reset-all, then each mission again)');
  const seen = { E07: new Set(), E11: new Set(), E12: new Set() };
  const prev = Object.fromEntries(MINE.map((id) => [id, answerOf(id)]));
  const variants = [];
  for (let rep = 1; rep <= 4; rep++) {
    const rs = await c.post('/reset-all', { confirm: 'RESET ALL PROGRESS' });
    check(`replay ${rep}: reset-all accepted`, rs.json?.ok === true, JSON.stringify(rs.json));
    await sleep(6000);
    await fastForward(c, 24);
    for (const id of MINE) {
      const t = await sideTerm(c, id);
      try {
        const nowAnswer = answerOf(id);
        check(`replay ${rep}: ${id} has a new code on the new instance`, nowAnswer !== prev[id]);
        const { r, sig } = await SOLVERS[id](t);
        check(`replay ${rep}: ${id} is solvable on the fresh instance and the checker prints its code`, r.status === 0 && r.code === nowAnswer, r.text.slice(-300));
        const old = await c.post(`/levels/${id}/submit`, { flag: prev[id] });
        const now = await c.post(`/levels/${id}/submit`, { flag: r.code });
        check(`replay ${rep}: ${id}: the previous instance's code is refused, the new one accepted`, old.json?.correct === false && now.json?.correct === true, JSON.stringify([old.json?.correct, now.json?.correct]));
        if (seen[id]) seen[id].add(sig);
        if (id === 'E08') variants.push(sig);
        prev[id] = nowAnswer;
      } finally { await t.close(); }
    }
  }
  check(`the data really changes between instances (E07 logs: ${seen.E07.size}, E11 memberships: ${seen.E11.size}, E12 records: ${seen.E12.size} different in 4 runs)`,
    seen.E07.size === 4 && seen.E11.size === 4 && seen.E12.size === 4, JSON.stringify([seen.E07.size, seen.E11.size, seen.E12.size]));
  check(`every provisioned E08 fault was one of the three planned ones (${variants.join(', ')})`, variants.every((v) => ['wrong-port', 'bad-path', 'squatter'].includes(v)), variants.join());
  console.log(`  (E08 variants seen across 4 fresh instances: ${variants.join(', ')})`);
}

// ================================================================== across missions
{
  console.log('\nAcross the four missions');
  const st = (await c.get('/state')).json;
  check('all four missions show completed in the overview', MINE.every((id) => st.extra.find((v) => v.id === id)?.completed === true), JSON.stringify(st.extra.map((v) => [v.id, v.state])));
  const rec = (await c.get('/record')).json.levels.map((l) => l.id);
  check('the record lists them under their own ids', MINE.every((id) => rec.includes(id)), rec.join());
  const hint = await c.post('/levels/E08/hint', {});
  check('E08: a hint can be shown after completion, with the hint count recorded', !!hint.json?.text, JSON.stringify(hint.json));
  const stray = await c.post('/levels/E11/new-seed', { confirm: true });
  check('a practical mission has no "new data" (it is not a variation)', stray.status === 409, JSON.stringify(stray.json));
  for (const id of MINE) {
    const h = await c.get(`/levels/${id}/health`);
    const hs = JSON.stringify(h.json);
    check(`${id} health check: reports a verdict (${h.json?.verdict}) and reveals no code`, !!h.json?.verdict && !hs.includes(answerOf(id)), hs.slice(0, 300));
  }
  const nums = (await c.get('/state')).json;
  check('the roadmap note does not claim these missions are still planned', !/E07|E08|E11|E12/.test(nums.roadmap || ''), nums.roadmap || '(no note)');
}

finish('t22_extra_batch2');
