// Real-browser test of the practical missions (E01, E02, E04, E06). Dev-only, like browser_variations.
// Run it right after t21_extra_batch1 without a reset: it expects the four missions to be open (and solved once).
// It resets E06 through the page, repairs the script by typing in the page's own terminal, runs mission-check there,
// pastes the printed code into the code box and submits it.
// Env: LADDER_PORT (default 8470), SHOTS (screenshot folder).
const { chromium } = require('playwright');
const fs = require('node:fs');
const PORT = process.env.LADDER_PORT || '8470';
const URL = `http://localhost:${PORT}/`;
const OUT = process.env.SHOTS || 'test-results';
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const check = (n, c, d = '') => { c ? (pass++, console.log('  PASS  ' + n)) : (fail++, console.log('  FAIL  ' + n + (d ? '  -> ' + d : ''))); };

const GOOD = [
  '#!/bin/bash',
  '[ $# -eq 2 ] || { echo "usage: backup-notes.sh SRC DEST" >&2; exit 2; }',
  'src=$1; dest=$2',
  '[ -d "$src" ] || { echo "backup-notes.sh: $src is not a directory" >&2; exit 1; }',
  'mkdir -p -- "$dest" || exit 1',
  'shopt -s nullglob dotglob',
  'ok=0; bad=0; : > "$dest/summary.txt"',
  'for f in "$src"/*; do',
  '  [ -f "$f" ] || continue',
  '  n=${f##*/}',
  '  if cp -- "$f" "$dest/$n.bak" 2>/dev/null; then ok=$((ok+1)); echo "copied: $n" >> "$dest/summary.txt"',
  '  else bad=$((bad+1)); echo "failed: $n" >> "$dest/summary.txt"; fi',
  'done',
  'echo "done: $ok copied, $bad failed" >> "$dest/summary.txt"',
  '[ "$bad" -eq 0 ]', ''].join('\n');

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  const problems = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  const rows = async () => (await page.locator('#terminal-host .xterm-rows').innerText());
  const waitRows = (re, ms = 30000) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('.xterm-rows').innerText), re.source, { timeout: ms })
    .catch(async (e) => {
      const st = await page.evaluate(() => document.getElementById('term-status')?.textContent).catch(() => '?');
      console.log(`  (waiting for ${re} failed; terminal status "${st}"; screen:\n${(await page.locator('#terminal-host .xterm-rows').innerText().catch(() => '?')).slice(-600)}\n  )`);
      throw e;
    });
  const connected = () => page.waitForFunction(() => document.getElementById('term-status').textContent === 'Connected', null, { timeout: 30000 });
  const open = async (label) => {
    if (!(await page.evaluate(() => document.getElementById('nav-extra').open))) await page.click('#nav-extra summary');
    await page.click(`#nav-extra button.lvl:has-text("${label}")`);
    await page.waitForFunction((l) => document.getElementById('mission-title')?.textContent.includes(l), label, { timeout: 15000 });
  };

  await page.goto(URL); await connected();
  console.log('\n== navigation');
  await page.click('#nav-extra summary');
  const nav = await page.locator('#nav-extra').innerText();
  const BUILT = ['E01', 'E02', 'E03', 'E04', 'E05', 'E06', 'E07', 'E08', 'E09', 'E10', 'E11', 'E12'];   // batches 2, 3a and 3b are open but not solved at this point
  check('the section "Practical missions (optional)" lists the twelve built missions E01 to E12',
    /practical missions \(optional\)/i.test(nav) && (await page.locator('#nav-extra button.lvl').count()) === 12 && BUILT.every((x) => nav.includes(`Mission ${x}`)), nav);
  check('the section says they are original, optional and use a checker you run yourself', /Original missions, not part of the official levels/.test(nav) && /mission-check/.test(nav), nav);
  check('all twelve are open; the first four show as done after the API test, the other eight are not solved yet', (await page.locator('#nav-extra button.lvl:not([disabled])').count()) === 12 && (nav.match(/done/g) || []).length === 4, nav);

  console.log('\n== E04 in the page');
  await open('Mission E04'); await connected();
  const head = await page.locator('#objective').innerText();
  check('the page labels it an original practical mission, not an official level', /Original practical mission/i.test(await page.locator('#mission-title').innerText()) && !/Recreates official/.test(head), await page.locator('#mission-title').innerText());
  check('the objective names the three people and the checker', /ph_amira/.test(head) && /mission-check/.test(head), head.slice(0, 200));
  await page.click('#terminal-host'); await page.keyboard.type('whoami; sudo -n -u ph_amira id -un; mission-check | head -3\n');
  await waitRows(/ShellLadder checker: E04/);
  const r1 = await rows();
  check('the terminal is the ex04 login, acts as ph_amira through sudo, and mission-check runs', /ex04/.test(r1) && /ph_amira/.test(r1), r1.slice(-300));
  await page.screenshot({ path: `${OUT}/extra-1-e04.png`, fullPage: true });

  console.log('\n== E06 in the page: reset, repair by typing, check, submit');
  await open('Mission E06'); await connected();
  if (!(await page.evaluate(() => document.getElementById('tools').open))) await page.click('#tools summary');
  const resetBtn = page.locator('#reset-level, button:has-text("Reset this level")').first();
  await resetBtn.click();
  await page.waitForSelector('dialog[open]');
  check('"Reset this level" says what will be recreated, including the script', /backup-notes\.sh/.test(await page.locator('#dlg-body').innerText()), await page.locator('#dlg-body').innerText());
  await page.click('#dlg-actions button:has-text("Reset")');
  await page.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 30000 });
  await connected();
  await waitRows(/A new shell was started/);      // the reset ends the old shell; type only into the new one
  await page.click('#terminal-host');
  await page.keyboard.type('clear; mission-check | head -4\n');
  await waitRows(/NOT YET/);
  check('after the reset the faulty script is back and the checker says NOT YET', /NOT YET/.test(await rows()), (await rows()).slice(-300));
  const b64 = Buffer.from(GOOD).toString('base64');
  await page.keyboard.type(`clear; printf %s '${b64}' | base64 -d > ~/bin/backup-notes.sh; mission-check | tail -3\n`, { delay: 0 });
  await waitRows(/confirmation code: [A-Za-z0-9]{32}/, 60000);
  const code = ((await rows()).match(/confirmation code: ([A-Za-z0-9]{32})/) || [])[1];
  check('the checker, run in the page\'s terminal, prints a code once the script is right', !!code, (await rows()).slice(-300));
  await page.fill('#flag-input', 'y'.repeat(32)); await page.click('text=Check code');
  await page.waitForFunction(() => /not the code/.test(document.getElementById('submit-result').innerText));
  check('a wrong code is refused kindly', /Nothing is lost/.test(await page.locator('#submit-result').innerText()));
  await page.fill('#flag-input', code); await page.click('text=Check code');
  await page.waitForFunction(() => /Mission E06 is complete/.test(document.getElementById('submit-result').innerText), null, { timeout: 20000 });
  check('the right code completes it under its own label (not "Level 306")', !/Level 306/.test(await page.locator('#submit-result').innerText()));
  await page.screenshot({ path: `${OUT}/extra-2-e06-done.png`, fullPage: true });

  console.log('\n== E03 and E05 in the page: two terminals, the second opens only after the investigation phase');
  for (const [id, adm, nn] of [['E03', 'ex03adm', '03'], ['E05', 'ex05adm', '05']]) {
    await open(`Mission ${id}`); await connected();
    await page.waitForFunction(() => /Not open yet/.test(document.getElementById('term-status-2')?.textContent || ''), null, { timeout: 30000 });
    const bar = await page.locator('.extra-term .term-bar').innerText();
    const ban = await page.locator('#term-banner-2').innerText();
    check(`${id}: the page shows two terminals; the second (${adm}) says "Not open yet" with a friendly banner and a Try again button`,
      /Second terminal/.test(bar) && new RegExp(adm).test(bar) && /Not open yet/.test(await page.locator('#term-status-2').innerText()) && /earlier phase/.test(ban) && /Try again/.test(ban), `${bar} | ${ban}`);
    await page.click('#terminal-host'); await page.keyboard.type('id -un; mission-check investigate | head -3\n');
    await waitRows(/ShellLadder checker: E0[35]/);
    check(`${id}: the first terminal is ex${nn} and its investigate check runs there (and says NOT YET before anything is written)`, new RegExp(`ex${nn}`).test(await rows()) && /NOT YET/.test(await rows()), (await rows()).slice(-300));
    check(`${id}: pressing Try again while the phase has not passed leaves the second terminal closed`, await (async () => {
      await page.click('#term-banner-2 button:has-text("Try again")');
      await page.waitForTimeout(1500);
      return /Not open yet/.test(await page.locator('#term-status-2').innerText());
    })());
    await page.screenshot({ path: `${OUT}/extra-3-${id.toLowerCase()}-two-terminals.png`, fullPage: true });
  }

  console.log('\n== record');
  if (!(await page.evaluate(() => document.getElementById('tools').open))) await page.click('#tools summary');
  await page.click('#record-refresh');
  await page.waitForFunction(() => /Mission E06/.test(document.getElementById('record-table').innerText));
  check('"Your record" lists the mission under its label', /Mission E0[1246]/.test(await page.locator('#record-table').innerText()), await page.locator('#record-table').innerText());

  check('no console errors or warnings on the way', problems.length === 0, problems.slice(0, 3).join(' | '));
  await browser.close();
  console.log(`\nbrowser_extra: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  FAIL  crashed: ' + (e.stack || e)); console.log('\nbrowser_extra: ' + pass + ' passed, ' + (fail + 1) + ' failed'); process.exit(1); });
