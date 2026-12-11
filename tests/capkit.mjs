// Helpers for the capstone (C34) tests. The "solver" works like a learner: it finds every fact with real commands in the real terminal
// (people.csv, getent, ls, cat /etc/cron.d, git log, curl, sha256sum, grep on the logs), writes ~/incident.txt, runs mission-check
// investigate, then uses the real administrator terminal and the real `ladm`. Nothing is read from the checker's private data.
import { check } from './lib.mjs';
import { sideTerm, sleep } from './sidekit.mjs';
import { S, put, mc } from './extrakit.mjs';

export const FOLDERS = ['referrals', 'results', 'billing'];
export const PEOPLE = ['cap_amira', 'cap_boris', 'cap_dalia', 'cap_hana', 'cap_vera', 'cap_wim', 'cap_yara'];
export const EXPORT_LINE = '30 2 * * * svc_docexport /usr/local/clinic/cap/export-docs.sh';
export const sh = async (t, cmd, ms = 15000) => S(await t.sh(cmd, ms)).trim();

/** Find every fact the investigation phase asks for, the way a learner would. */
export async function discover(t) {
  const f = {};
  const csv = await sh(t, 'cat ~/people.csv');
  f.csv = csv;
  f.stale = csv.split('\n').map((l) => l.split(',')).find((r) => /contract ended/.test(r[3] || ''))?.[0];
  f.current = csv.split('\n').map((l) => l.split(',')).find((r) => /contract active/.test(r[3] || ''))?.[0];
  const gr = await sh(t, 'getent group cap-referrals cap-results cap-billing');
  f.groupsOfStale = gr.split('\n').filter((l) => (l.split(':')[3] || '').split(',').includes(f.stale)).map((l) => l.split(':')[0]);
  const modes = await sh(t, "ls -ld /srv/clinic/cap/docs/* | awk '{print $1, $NF}'");
  f.modes = modes;
  f.cannotSave = modes.split('\n').map((l) => l.split(' ')).find(([m]) => m[5] !== 'w')?.[1]?.split('/').pop();
  f.unintended = (await sh(t, 'grep -l sync-referrals /etc/cron.d/* | head -1')).split('/').pop();
  f.broken = (await sh(t, 'grep -l export-docs /etc/cron.d/* | head -1')).split('/').pop();
  const hashes = (await sh(t, 'cd ~/clinic-docs && git log --format=%H -- config/dev.env')).split('\n').filter(Boolean);
  f.tokens = [];
  for (const h of hashes) {
    const tok = (await sh(t, `cd ~/clinic-docs && git show ${h}:config/dev.env 2>/dev/null | sed -n 's/^DOCSVC_TOKEN=//p'`)).trim();
    if (tok && !f.tokens.some((x) => x.token === tok)) f.tokens.push({ token: tok });
  }
  for (const k of f.tokens) {
    k.status = Number(await sh(t, `curl -s -o /dev/null -w %{http_code} -H "Authorization: Bearer ${k.token}" "http://127.0.0.1:8134/letters?folder=referrals"`));
    k.hash8 = (await sh(t, `printf %s ${k.token} | sha256sum | cut -c1-8`));
    k.commit = (await sh(t, `cd ~/clinic-docs && git log --reverse --format=%H -S${k.token} | head -1`));
  }
  const live = f.tokens.find((k) => k.status === 200);
  f.live = live;
  f.leakedKey = live ? `tst-${live.hash8}` : null;
  f.commit = live?.commit;
  f.ext = live ? await sh(t, `grep "key=tst-${live.hash8}" /var/log/clinic-docs/docsvc.log | grep ' 200$' | head -1 | sed 's/.*src=\\([^ ]*\\) .*/\\1/'`) : null;
  return f;
}

export const incidentText = (f, over = {}) => {
  const v = { contractor: f.stale, 'cannot-save': f.cannotSave, 'unintended-job': f.unintended, 'broken-job': f.broken, commit: (f.commit || '').slice(0, 10),
    'leaked-key': f.leakedKey, 'source-address': f.ext, ...over };
  return Object.entries(v).filter(([, x]) => x !== null).map(([k, x]) => `${k}: ${x}`).join('\n') + '\n';
};

/** Phase 1: write incident.txt and run the investigate check. Returns the mission-check result. */
export async function investigate(t, f, over = {}) {
  await put(t, '$HOME/incident.txt', incidentText(f, over));
  return mc(t, 'investigate');
}

/** The correct remediation, as a list of ladm requests (strings run in the administrator terminal). */
export function plan(f, { schedule = '30 2 * * *' } = {}) {
  const steps = [];
  for (const g of f.groupsOfStale) steps.push(`ladm gpasswd -d ${f.stale} ${g}`);
  steps.push(`ladm usermod -L ${f.stale}`, `ladm chage -E 0 ${f.stale}`);
  steps.push(`ladm docs-mode ${f.cannotSave} 2770`);
  steps.push(`ladm cron-remove ${f.unintended}`, 'ladm purge-outbox');
  steps.push(`echo '${schedule} svc_docexport /usr/local/clinic/cap/export-docs.sh' | ladm cron-install`);
  steps.push(`ladm token-revoke ${f.leakedKey}`);
  return steps;
}

export async function remediate(a, f, opts) {
  const out = [];
  for (const cmd of plan(f, opts)) { const r = await a.sh(cmd, 20000); out.push({ cmd, status: r.status, text: S(r) }); }
  return out;
}

/** Whole solve: investigate in terminal A, remediate in terminal B, check in terminal A. Returns { facts, inv, final }. */
export async function solve(c, id = 'C34', opts = {}) {
  const t = await sideTerm(c, id);
  let a = null;
  try {
    const f = await discover(t);
    const inv = await investigate(t, f);
    if (opts.afterInvestigate) await opts.afterInvestigate({ t, f, inv });
    a = await sideTerm(c, id, 'admin');
    const done = await remediate(a, f, opts);
    if (opts.beforeFinal) await opts.beforeFinal({ t, a, f });
    const final = await mc(t);
    return { f, inv, done, final };
  } finally { if (a) await a.close(); await t.close(); }
}

export { check, sleep };
