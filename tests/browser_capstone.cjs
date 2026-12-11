// Real-browser test of the original capstone C34. Dev-only, like browser_extra.
// Run it right after t25_capstone without a reset: it expects the whole official ladder to be done, the capstone solved once and its
// administrator terminal open (t25 ends with a finished replay). It looks at the navigation (the honest "level 34 does not exist" row and
// the separate capstone section), the capstone page (labels, two real terminals, the paper card) and types into both real terminals.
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
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 1100 } });
  const page = await ctx.newPage();
  const problems = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  const rowsOf = (sel) => page.locator(`${sel} .xterm-rows`).innerText();
  const waitRows = (sel, re, ms = 30000) => page.waitForFunction(([s, src]) => new RegExp(src).test(document.querySelector(`${s} .xterm-rows`)?.innerText || ''), [sel, re.source], { timeout: ms })
    .catch(async (e) => { console.log(`  (waiting for ${re} in ${sel} failed; screen:\n${(await rowsOf(sel).catch(() => '?')).slice(-500)}\n  )`); throw e; });
  const connected = () => page.waitForFunction(() => document.getElementById('term-status').textContent === 'Connected', null, { timeout: 30000 });

  await page.goto(URL); await connected();
  console.log('\n== navigation: the honest ending and the separate capstone section');
  const lvl34 = page.locator('#no-level-34');
  check('the ladder list ends with a disabled "Level 34 ... does not exist (the official chain ends at 33)" row, not a playable level', (await lvl34.count()) === 1 && (await lvl34.isDisabled()) && /does not exist/.test(await lvl34.innerText()), await lvl34.innerText().catch(() => '(none)'));
  if (!(await page.evaluate(() => document.getElementById('nav-capstone').open))) await page.click('#nav-capstone summary');
  const navText = (await page.locator('#nav-capstone').textContent()).replace(/\s+/g, ' ');
  check('the capstone has its own section, labelled as the 34th playable mission and not an official level', /Original capstone \(34th playable mission\)/i.test(navText) && /not an official level/.test(navText) && /Capstone/.test(navText), navText);
  check('the capstone shows as done after the API test and is open', /done/.test(navText) && (await page.locator('#nav-capstone button.lvl:not([disabled])').count()) === 1, navText);
  const pageText = await page.locator('body').innerText();
  check('no roadmap note and no promise of missions that are not there', !/coming soon|planned|roadmap/i.test(pageText), pageText.slice(0, 200));

  console.log('\n== the capstone page');
  if (!(await page.evaluate(() => document.getElementById('nav-capstone').open))) await page.click('#nav-capstone summary');
  await page.click('#nav-capstone button.lvl');
  await page.waitForFunction(() => document.getElementById('mission-title')?.textContent.includes('clinic document-service incident'), null, { timeout: 15000 });
  await connected();
  const title = await page.locator('#mission-title').innerText();
  check('the page title says capstone and that it is not an official Bandit level', /Capstone \(original\)/.test(title) && /not an official Bandit level/.test(title), title);
  const obj = await page.locator('#objective').innerText();
  check('the objective says it is the 34th playable mission, names the ticket and both phases, and the checker', /34th playable mission/.test(obj) && /TICKET\.txt/.test(obj) && /mission-check investigate/.test(obj) && /ladm/.test(obj), obj.slice(0, 300));
  check('there are two real terminals on the page: the first connected, the second labelled for the administrator', (await page.locator('.term-host').count()) === 2 && /cap34@lab/.test(await page.locator('#term-label').innerText()) && /cap34adm@lab/.test(await page.locator('#extra-terminals').innerText()), await page.locator('#extra-terminals').innerText());

  console.log('\n== typing into both real terminals');
  await page.click('#terminal-host'); await page.keyboard.type('id -un; head -2 ~/TICKET.txt; ladm help 2>&1 | head -1\n');
  await waitRows('#terminal-host', /password is required|not allowed/);
  const r1 = await rowsOf('#terminal-host');
  check('the first terminal is the cap34 login, shows the ticket, and may not use ladm', /cap34/.test(r1) && /Incident INC-2417/.test(r1) && /password is required|not allowed/.test(r1), r1.slice(-400));
  await page.waitForFunction(() => document.getElementById('term-status-2')?.textContent === 'Connected', null, { timeout: 30000 }).catch(() => {});
  const st2 = await page.locator('#term-status-2').innerText();
  check('the second terminal (administrator) is open (the investigation phase has passed in this game)', st2 === 'Connected', st2);
  await page.click('#terminal-host-2'); await page.keyboard.type('id -un; ladm help | head -1; sudo -n id 2>&1 | head -1\n');
  await waitRows('#terminal-host-2', /ladm: delegated administration/);
  const r2 = await rowsOf('#terminal-host-2');
  check('the second terminal is cap34adm, runs the validated tool, and has no sudo for anything else', /cap34adm/.test(r2) && /ladm: delegated administration/.test(r2) && /password is required|not allowed/.test(r2) && !/uid=0/.test(r2), r2.slice(-400));
  await page.screenshot({ path: `${OUT}/capstone-1-terminals.png`, fullPage: true });

  console.log('\n== after the mission: debrief and the paper card');
  const card = page.locator('#reflection-card');
  await page.waitForFunction(() => /\S/.test(document.getElementById('reflection-card')?.textContent || '') && !/Loading/.test(document.getElementById('reflection-card')?.textContent || ''), null, { timeout: 15000 }).catch(() => {});
  const cardText = (await card.count()) ? await card.textContent() : '';
  const editors = (await card.count()) ? await card.evaluate((e) => e.parentElement.querySelectorAll('textarea, [contenteditable]').length) : -1;
  check('the paper card is offered (text to copy, no notes editor beside it) and carries the incident-summary prompt', /incident summary|summary of the incident|incident-summary/i.test(cardText) && editors === 0, `editors=${editors} ${cardText.slice(-400)}`);
  const body = await page.locator('#mission-title').evaluate((e) => e.closest('main, body').innerText);
  check('the debrief does not claim mastery', !/\bmastered\b|\bmastery achieved\b/i.test(body));
  await page.screenshot({ path: `${OUT}/capstone-2-debrief.png`, fullPage: true });

  check('no console errors or warnings in the page', problems.length === 0, problems.slice(0, 3).join(' | '));
  await browser.close();
  console.log(`\nbrowser_capstone: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  FAIL  crashed: ' + e.message); process.exit(1); });
