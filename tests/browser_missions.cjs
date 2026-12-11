// Real-browser test of the optional missions in the page (practice P00-P08; variations and extra missions are added to it later).
// Dev-only, like browser_smoke. Needs a fresh game. Env: LADDER_PORT (default 8470), SHOTS (screenshot folder).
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
  const waitRows = (re, ms = 20000) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('.xterm-rows').innerText), re.source, { timeout: ms });
  const connected = () => page.waitForFunction(() => document.getElementById('term-status').textContent === 'Connected', null, { timeout: 30000 });
  const open = async (label) => {
    if (!(await page.evaluate(() => document.getElementById('nav-practice').open))) await page.click('#nav-practice summary');
    await page.click(`#nav-practice button.lvl:has-text("${label}")`);
    await page.waitForFunction((l) => document.getElementById('mission-title')?.textContent.includes(l), label, { timeout: 15000 })
      .catch(async (e) => { throw new Error(`${e.message} (title now: ${await page.locator('#mission-title').innerText()}; nav open: ${await page.evaluate(() => document.getElementById('nav-practice').open)})`); });
  };

  await page.goto(URL); await connected();
  console.log('\n== navigation');
  check('the ladder list does not contain any optional mission', (await page.locator('#level-nav > ul button.lvl').count()) >= 1 && !/Practice/.test(await page.locator('#level-nav > ul').innerText()));
  const sum = page.locator('#nav-practice summary');
  check('the "Practice (optional)" section is a real disclosure widget (details/summary)', /Practice \(optional\)/i.test(await sum.textContent()) && (await page.locator('details#nav-practice > summary').count()) === 1);
  await sum.focus(); await page.keyboard.press('Enter');
  check('the section opens from the keyboard', await page.evaluate(() => document.getElementById('nav-practice').open));
  check('opened, it explains that these are not official levels and that nothing is required', /Not part of the official levels/.test(await page.locator('#nav-practice').innerText()) && /Nothing is required/.test(await page.locator('#nav-practice').innerText()));
  check('it lists the nine practice missions with the label "Practice P0n"', (await page.locator('#nav-practice button.lvl').count()) === 9 && /Practice P00/.test(await page.locator('#nav-practice').innerText()) && /Practice P08/.test(await page.locator('#nav-practice').innerText()));
  await page.waitForTimeout(11000);   // the page refreshes its overview every 10 s: an opened section must stay open
  check('the section stays open across the periodic refresh', await page.evaluate(() => document.getElementById('nav-practice').open));

  console.log('\n== variations are locked on a fresh game');
  await page.click('#nav-variations summary');
  const vnav = await page.locator('#nav-variations').innerText();
  check('the "Variations (optional)" section lists six variations V01 to V06', (await page.locator('#nav-variations button.lvl').count()) === 6 && /Variation V01/.test(vnav) && /Variation V06/.test(vnav), vnav);
  check('on a fresh game all six are locked: disabled buttons, each saying which level opens it',
    (await page.locator('#nav-variations button.lvl[disabled]').count()) === 6 && (await page.locator('#nav-variations button.lvl[disabled]').first().getAttribute('title')) === 'Opens when you finish Level 8.',
    await page.locator('#nav-variations button.lvl').first().getAttribute('title'));
  check('the section says that nothing is required', /Each one opens when you finish the levels it practises/.test(vnav));
  await page.click('#nav-variations summary');

  console.log('\n== P00 sandbox');
  await open('Practice P00'); await connected();
  const t0 = await page.locator('#mission-title').innerText();
  check('the title and the badge say it is an original, optional practice area', /Practice P00: The practice area/.test(t0) && /Original practice area \(optional\)/.test(t0), t0);
  check('it never claims to recreate an official level', !/Recreates official/.test(await page.locator('#objective').innerText()));
  check('there is no code box and no hint button in the sandbox', (await page.locator('#flag-input').count()) === 0 && (await page.locator('#hint-btn').count()) === 0 && (await page.locator('text=Show the solution').count()) === 0);
  check('it lists questions you could answer with the sample data', /Questions you could answer with this data/.test(await page.locator('#objective').innerText()));
  await page.click('#terminal-host'); await page.keyboard.type('clear; id -un; ls sample | wc -l\n');
  await waitRows(/prac00\s+7/);
  check('the terminal is a real login as prac00 with the sample files', /prac00/.test(await rows()));
  await page.screenshot({ path: `${OUT}/missions-1-sandbox.png`, fullPage: true });

  console.log('\n== P00 pipelines, stage by stage');
  check('the optional pipelines block is closed until asked for', (await page.evaluate(() => document.getElementById('demos').open)) === false);
  await page.click('#demos summary');
  await page.waitForSelector('.demo-stage', { timeout: 15000 });
  check('opening it shows the first pipeline, five stages, each with an explanation and real output',
    (await page.locator('.demo-stage').count()) === 5 && /\d+\.\d+\.\d+\.\d+/.test(await page.locator('.demo-result').first().innerText()) && (await page.locator('.demo-stage p').nth(1).innerText()).length > 20, await page.locator('#demo-out').innerText());
  check('it says the output is real and suggests trying your own version first', /output is real/.test(await page.locator('#demo-out').innerText()) && /Try your own version/.test(await page.locator('#demo-out').innerText()));
  await page.selectOption('#demo-pick', 'archive-peek');
  await page.waitForFunction(() => document.querySelectorAll('.demo-stage').length === 2);
  check('choosing another question shows its stages; the archive holds 2 entries', (await page.locator('.demo-result').last().innerText()).trim() === '2', await page.locator('#demo-out').innerText());
  await page.screenshot({ path: `${OUT}/missions-1b-pipelines.png`, fullPage: true });

  console.log('\n== P03 practice exercise');
  await open('Practice P03'); await connected();
  const t3 = await page.locator('#objective').innerText();
  check('the exercise shows its label, badge and a submit box that asks for a confirmation code',
    /Practice P03: Names the shell treats specially/.test(t3) && /Original practice exercise \(optional\)/.test(t3) && (await page.locator('#flag-input').getAttribute('aria-label')) === 'Confirmation code');
  await page.click('#terminal-host'); await page.keyboard.type("clear; cat 'files/$report.txt'\n");
  await waitRows(/confirmation code: [A-Za-z0-9]{32}/);
  const code = ((await rows()).match(/confirmation code: ([A-Za-z0-9]{32})/) || [])[1];
  await page.fill('#flag-input', 'x'.repeat(32)); await page.click('text=Check code');
  await page.waitForFunction(() => /not the code/.test(document.getElementById('submit-result').innerText));
  check('a wrong code is refused kindly', true);
  await page.fill('#flag-input', code); await page.click('text=Check code');
  await page.waitForFunction(() => /Practice P03 is complete/.test(document.getElementById('submit-result').innerText));
  check('the right code completes the exercise, using its own label (not "Level 103")', !/Level 103/.test(await page.locator('#submit-result').innerText()));
  await page.waitForSelector('#reflection-card');
  check('the record line under the code box now says solved (it must not still say "not solved yet")', /This level so far: solved/.test(await page.locator('#record-line').innerText()), await page.locator('#record-line').innerText());
  check('the debrief says "What Practice P03 taught" and offers a retry, like a level', /What Practice P03 taught/.test(await page.locator('#after').innerText()) && (await page.locator('#retry-closed').count()) === 1);
  check('the ladder was not touched by a practice exercise (level 1 is still locked)', /locked/.test(await page.locator('#level-nav > ul li:nth-child(2)').innerText()));
  await page.screenshot({ path: `${OUT}/missions-2-practice-done.png`, fullPage: true });

  console.log('\n== P06 two terminals');
  await open('Practice P06'); await connected();
  check('the page shows a second terminal for the two-process exercise', (await page.locator('#extra-terminals .extra-term').count()) === 1);
  await page.waitForFunction(() => document.getElementById('term-status-2')?.textContent === 'Connected', null, { timeout: 30000 });
  check('both terminals connect', true);

  console.log('\n== record');
  await page.click('#tools summary').catch(() => {});
  if (!(await page.evaluate(() => document.getElementById('tools').open))) await page.click('#tools summary');
  await page.click('#record-refresh');
  await page.waitForFunction(() => /Practice P03/.test(document.getElementById('record-table').innerText));
  check('"Your record" lists the practice exercise under its label and leaves out the sandbox', !/P00/.test(await page.locator('#record-table').innerText()));

  check('no console errors or warnings on the way', problems.length === 0, problems.slice(0, 3).join(' | '));
  await browser.close();
  console.log(`\nbrowser_missions: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  FAIL  crashed: ' + (e.stack || e)); console.log('\nbrowser_missions: ' + pass + ' passed, ' + (fail + 1) + ' failed'); process.exit(1); });
