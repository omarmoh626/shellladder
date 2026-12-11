// Real-browser test of the "same skill, new data" flow (variations V01-V06). Dev-only, like browser_smoke.
// Run it right after t18_variations without a reset: it expects every variation to be unlocked and solved once or more.
// Env: LADDER_PORT (default 8470), SHOTS (screenshot folder).
const { chromium } = require('playwright');
const fs = require('node:fs');
const PORT = process.env.LADDER_PORT || '8470';
const URL = `http://localhost:${PORT}/`;
const OUT = process.env.SHOTS || 'test-results';
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const check = (n, c, d = '') => { c ? (pass++, console.log('  PASS  ' + n)) : (fail++, console.log('  FAIL  ' + n + (d ? '  -> ' + d : ''))); };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  const problems = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  const rows = async () => (await page.locator('.xterm-rows').innerText());
  const waitRows = (re, ms = 20000) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('.xterm-rows').innerText), re.source, { timeout: ms })
    .catch(async (e) => {   // say what the terminal showed, so a timeout can be told apart from a wrong screen
      const st = await page.evaluate(() => document.getElementById('term-status')?.textContent).catch(() => '?');
      console.log(`  (waiting for ${re} failed; terminal status "${st}"; screen:\n${(await page.locator('.xterm-rows').innerText().catch(() => '?')).slice(-600)}\n  )`);
      throw e;
    });
  const connected = () => page.waitForFunction(() => document.getElementById('term-status').textContent === 'Connected', null, { timeout: 30000 });
  const open = async (label) => {
    if (!(await page.evaluate(() => document.getElementById('nav-variations').open))) await page.click('#nav-variations summary');
    await page.click(`#nav-variations button.lvl:has-text("${label}")`);
    await page.waitForFunction((l) => document.getElementById('mission-title')?.textContent.includes(l), label, { timeout: 15000 });
  };

  await page.goto(URL); await connected();
  console.log('\n== navigation');
  await page.click('#nav-variations summary');
  const nav = await page.locator('#nav-variations').innerText();
  check('the section "Variations (optional)" lists six variations V01 to V06', (await page.locator('#nav-variations button.lvl').count()) === 6 && /Variation V01/.test(nav) && /Variation V06/.test(nav), nav);
  check('every variation is open (the ladder has been finished far enough) and shows how many data sets are solved', (await page.locator('#nav-variations button.lvl:not([disabled])').count()) === 6 && /3 data sets solved/.test(nav), nav);

  console.log('\n== V01 in the page: new data, a real solve');
  await open('Variation V01'); await connected();
  const head = await page.locator('#objective').innerText();
  check('the page labels it an original variation, not an official level', /Original variation/i.test(await page.locator('#mission-title').innerText()) && !/Recreates official/.test(head));
  check('it is solved, so the "Same skill, new data" block is shown with the data-set count', /Same skill, new data/.test(await page.locator('#after').innerText()) && /Data sets solved so far: 3/.test(await page.locator('#seed-line').innerText()), await page.locator('#seed-line').innerText().catch(() => 'no seed-line'));
  check('a variation has no retry button (new data replaces it)', (await page.locator('#retry-closed').count()) === 0);
  await page.click('#new-seed');
  await page.waitForSelector('dialog[open]');
  check('the button asks first and says the result stays in the record', /Start again with new data/.test(await page.locator('#dlg-title').innerText()) && /stays in your record/.test(await page.locator('#dlg-body').innerText()));
  await page.click('#dlg-actions button:has-text("Not now")');
  await page.waitForTimeout(500);
  check('"Not now" changes nothing', /Data sets solved so far: 3/.test(await page.locator('#seed-line').innerText()));
  await page.click('#new-seed'); await page.waitForSelector('dialog[open]');
  await page.click('#dlg-actions button:has-text("Give me new data")');
  await page.waitForFunction(() => !document.getElementById('seed-line') && document.getElementById('flag-input'), null, { timeout: 30000 });
  check('after "Give me new data" the page is back to an unsolved mission with a code box', (await page.locator('#flag-input').count()) === 1 && (await page.locator('#seed-line').count()) === 0);
  await connected();
  await page.click('#terminal-host'); await page.keyboard.type('clear; cat QUESTION.txt\n');
  await waitRows(/Its first line holds the confirmation code/);
  const q = await rows();
  const ext = (q.match(/extension (\.\w+)/) || [])[1], size = (q.match(/exactly (\d+) bytes/) || [])[1], notExec = /NOT executable/.test(q);
  check('the terminal shows the new question (extension, size and permission)', !!ext && !!size, q);
  await page.keyboard.type(`clear; head -n 1 $(find ~/depot -type f -name "*${ext}" -size ${size}c ${notExec ? '! ' : ''}-executable)\n`);
  await waitRows(/confirmation code: [A-Za-z0-9]{32}/);
  const code = ((await rows()).match(/confirmation code: ([A-Za-z0-9]{32})/) || [])[1];
  check('a real find in the browser terminal prints exactly one code', !!code && ((await rows()).match(/confirmation code:/g) || []).length === 1);
  await page.fill('#flag-input', 'y'.repeat(32)); await page.click('text=Check code');
  await page.waitForFunction(() => /not the code/.test(document.getElementById('submit-result').innerText));
  await page.fill('#flag-input', code); await page.click('text=Check code');
  await page.waitForFunction(() => /Variation V01 is complete/.test(document.getElementById('submit-result').innerText), null, { timeout: 20000 });
  check('the right code completes it under its own label (not "Level 201")', !/Level 201/.test(await page.locator('#submit-result').innerText()));
  await page.waitForSelector('#reflection-card');
  check('the debrief names the variation and the data-set count is now 4', /What Variation V01 taught/.test(await page.locator('#after').innerText()) && /Data sets solved so far: 4/.test(await page.locator('#seed-line').innerText()), await page.locator('#seed-line').innerText());
  await page.screenshot({ path: `${OUT}/variations-1-v01-done.png`, fullPage: true });

  console.log('\n== record');
  if (!(await page.evaluate(() => document.getElementById('tools').open))) await page.click('#tools summary');
  await page.click('#record-refresh');
  await page.waitForFunction(() => /Variation V01/.test(document.getElementById('record-table').innerText));
  check('"Your record" lists the variation under its label with its data-set count', /Variation V01[\s\S]*4 data sets/.test(await page.locator('#record-table').innerText()), await page.locator('#record-table').innerText());

  check('no console errors or warnings on the way', problems.length === 0, problems.slice(0, 3).join(' | '));
  await browser.close();
  console.log(`\nbrowser_variations: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  FAIL  crashed: ' + (e.stack || e)); console.log('\nbrowser_variations: ' + pass + ' passed, ' + (fail + 1) + ' failed'); process.exit(1); });
