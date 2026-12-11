// Real-browser test of the milestone C1 page features (Playwright + Chromium). Dev-only, like browser_smoke.
// Expects a fresh game (level 0 not yet solved). Env: LADDER_PORT (default 8470), SHOTS (screenshot folder).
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
  const waitRows = (re, ms = 15000) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('.xterm-rows').innerText), re.source, { timeout: ms });
  const body = () => page.locator('body').innerText();
  const connected = () => page.waitForFunction(() => document.getElementById('term-status').textContent === 'Connected', null, { timeout: 30000 });
  const solveInTerminal = async () => {
    await page.click('#terminal-host'); await page.keyboard.type('clear; cat readme\n');
    await waitRows(/level 0 -> 1/);
    return ((await rows()).match(/\b[A-Za-z0-9]{32}\b/) || [])[0];
  };

  await page.goto(URL); await connected();
  const tools = async () => { if (!(await page.evaluate(() => document.getElementById('tools').open))) await page.click('#tools summary'); };

  check('the objective card shows no stray "null" text', !/null/.test(await page.locator('#objective').innerText()), await page.locator('#objective').innerText());
  console.log('\n== Guided and Challenge');
  const b0 = await body();
  check('guided is the default: the three study-aid groups are on the page', ['Concepts to think about', 'Commands to investigate', 'Documentation to read'].every((h) => (b0).includes(h)));
  await tools();
  check('the mode choice offers Guided and Challenge, Guided selected', (await page.locator('input[name=mode]').count()) === 2 && (await page.locator('input[name=mode][value=guided]').isChecked()));
  await page.check('input[name=mode][value=challenge]');
  await page.waitForFunction(() => /hidden: Challenge mode/.test(document.getElementById('mission').innerText), null, { timeout: 8000 });
  let b = await body();
  check('challenge: study aids are not shown by themselves', !/Concepts to think about/.test(b) && /Show the study aids/.test(b));
  check('challenge: the objective, hints button and submission are still there', /Show hint 1 of 3/.test(b) && (await page.locator('#flag-input').count()) === 1 && /Level 0: The first file/.test(await page.locator('#mission-title').innerText()));
  await page.click('text=Show the study aids');
  await page.waitForSelector('#study-grid h3');
  check('challenge: study aids appear when asked for', /Concepts to think about/.test(await body()));
  await page.screenshot({ path: `${OUT}/learning-1-challenge.png`, fullPage: true });
  await page.check('input[name=mode][value=guided]');
  await page.waitForFunction(() => /nothing here gives the answer/.test(document.getElementById('mission').innerText), null, { timeout: 8000 });
  check('back to guided: study aids shown again, same level and same terminal session', /Concepts to think about/.test(await body()) && (await page.locator('#term-status').innerText()) === 'Connected');

  console.log('\n== Explain this error (text only, never markup)');
  await page.click('#explain-box summary');
  const hostile = '<img src=x onerror="window.__pwn=7"> cat: x: Permission denied';
  await page.fill('#err-in', `${hostile}\ncat: nosuch: No such file or directory\nzorp: unknown`);
  await page.click('#explain-box button');
  await page.waitForSelector('#err-out .item');
  const out = await page.locator('#err-out').innerText();
  check('known messages are explained, the raw line is shown as typed', /Permission was refused|may not read or enter/.test(out) && out.includes('<img src=x onerror="window.__pwn=7">'), out.slice(0, 200));
  check('a message with several causes says that it cannot tell which', /Several causes print this same text/.test(out));
  check('unrecognised lines are counted, not guessed', /1 other line\(s\) were not recognised/.test(out));
  check('pasted markup stayed text: no element, no script', await page.evaluate(() => window.__pwn === undefined && document.querySelectorAll('#err-out img, #err-out script').length === 0));
  await page.fill('#err-in', 'zorp: quux');
  await page.click('#explain-box button');
  await page.waitForFunction(() => /will not guess|not guess/.test(document.getElementById('err-out').innerText));
  check('an unknown message gets an honest "not recognised" answer', /do not recognise/.test(await page.locator('#err-out').innerText()));
  await page.click('#inv-box summary');
  await page.waitForFunction(() => /What am I trying to locate/.test(document.getElementById('inv-card').textContent));
  check('the investigation card is offered as text to copy', /identity, host and directory/.test(await page.locator('#inv-card').innerText()));
  await page.click('#inv-box >> text=Copy the card');
  check('its copy button puts the card on the clipboard', /6\. What did the output tell me/.test(await page.evaluate(() => navigator.clipboard.readText())));

  console.log('\n== solving, the paper card, and the record');
  const code = await solveInTerminal();
  check('the code was found in the real terminal', !!code);
  await page.fill('#flag-input', code); await page.click('text=Check code');
  await page.waitForSelector('#submit-result .result.ok');
  await page.waitForSelector('#reflection-card');
  await page.waitForFunction(() => /Defensive lesson/.test(document.getElementById('reflection-card').textContent));
  const card = await page.locator('#reflection-card').innerText();
  check('the reflection card has the seven headings and two questions', ['Goal:', 'Evidence:', 'Command:', 'Why it worked:', 'Mistake:', 'Next test:', 'Defensive lesson:'].every((h) => card.includes(h)) && /1\. /.test(card) && /2\. Predict/.test(card));
  check('the card does not contain the code', !card.includes(code));
  await page.click('#after >> text=Copy the card');
  check('the card can be copied for paper', (await page.evaluate(() => navigator.clipboard.readText())).includes('Defensive lesson:'));
  check('no notes editor exists: the only text area on the page is the paste box of "Explain this error"', (await page.locator('textarea:not(.xterm-helper-textarea)').count()) === 1);
  const rec = await page.locator('#record-line').innerText();
  check('the level shows its honest record line', /solved/.test(rec) && /hints? shown/.test(rec) && /solution not revealed/.test(rec), rec);
  await Promise.all([page.waitForResponse((r) => r.url().includes('/outside-help')), page.check('#outside-help')]);
  await page.reload(); await connected();
  await page.click('#level-nav button.lvl >> nth=0'); await page.waitForFunction(() => /Level 0:/.test(document.getElementById('mission-title').textContent)); await connected(); await page.waitForSelector('#outside-help');   // after a reload the page opens the first open level (1), so go back to level 0
  check('the self-reported outside-help flag is remembered (and is only ever set by clicking it)', await page.isChecked('#outside-help'));
  await Promise.all([page.waitForResponse((r) => r.url().includes('/outside-help')), page.uncheck('#outside-help')]);
  await page.screenshot({ path: `${OUT}/learning-2-card.png`, fullPage: true });

  console.log('\n== review suggestions on the page');
  await tools();
  await page.fill('#review-d1', '0'); await page.fill('#review-d2', '0'); await page.fill('#review-d3', '0');
  await page.click('#review-save');
  await page.waitForFunction(() => /Saved/.test(document.getElementById('review-msg').textContent));
  await page.waitForSelector('#review:not([hidden])');
  check('with 0 days the solved level is offered back, with a plain explanation', /Worth another look/.test(await page.locator('#review').innerText()) && /Level 0: The first file/.test(await page.locator('#review').innerText()) && /not a measure/.test(await page.locator('#review').innerText()));
  await page.screenshot({ path: `${OUT}/learning-3-review.png`, fullPage: true });
  await page.click('#review >> text=I looked at it again');
  await page.waitForSelector('#review', { state: 'hidden' });
  check('"I looked at it again" removes the suggestion', true);
  await page.evaluate(() => { document.getElementById('review-msg').textContent = ''; });
  await page.fill('#review-d1', '1'); await page.fill('#review-d2', '3'); await page.fill('#review-d3', '7'); await page.click('#review-save');
  await page.waitForFunction(() => /Saved/.test(document.getElementById('review-msg').textContent));
  await page.fill('#review-d1', '5'); await page.click('#review-save');
  await page.waitForFunction(() => /not decreasing|three whole/.test(document.getElementById('review-msg').textContent));
  check('impossible review days are refused with a reason', true);
  await page.fill('#review-d1', '1'); await page.click('#review-save');
  await page.waitForFunction(() => /Saved/.test(document.getElementById('review-msg').textContent));

  console.log('\n== retry with the explanations hidden');
  await page.click('#retry-closed');
  await page.waitForSelector('#dlg[open]');
  const dlg = await page.locator('#dlg').innerText();
  check('the retry dialog says what is reset, what is kept and how hints are treated', /starting state/.test(dlg) && /kept/.test(dlg) && /without judgement/.test(dlg) && /closed-notes/.test(dlg));
  await page.click('#dlg >> text=Start the retry');
  await page.waitForSelector('#retry-banner');
  await connected();
  b = await body();
  check('during the retry the debrief and the card are gone and the study aids are hidden', (await page.locator('#after').isHidden()) && /hidden: a retry hides them/.test(b));
  const code2 = await solveInTerminal();
  check('the recreated level gives the same code through the same real mechanic', code2 === code, `${code2} vs ${code}`);
  await page.fill('#flag-input', code2); await page.click('text=Check code');
  await page.waitForFunction(() => /retry of Level 0 is recorded/.test(document.getElementById('submit-result').innerText));
  await page.waitForSelector('#reflection-card');
  check('finishing the retry brings the explanations back and counts one retry with no help', (await page.locator('#retry-banner').count()) === 0 && /1 retry, 1 with no in-app help and no outside help/.test(await page.locator('#record-line').innerText()), await page.locator('#record-line').innerText());
  await tools();
  await page.click('#record-refresh');
  await page.waitForFunction(() => /Retries/.test(document.getElementById('record-table').innerText));
  const table = await page.locator('#record-table').innerText();
  check('"Your record" lists the level and says it does not measure understanding', /The first file/.test(table) && /does not measure/.test(await page.locator('#record-note').innerText()) && !/master/i.test(await body()));
  await page.screenshot({ path: `${OUT}/learning-4-after-retry.png`, fullPage: true });

  // The one 400 is the deliberately impossible review setting above; the browser logs every failed request.
  const unexpected = problems.filter((m) => !/status of 400 \(Bad Request\)/.test(m));
  check('no console errors or warnings on the way (apart from the one refused setting)', unexpected.length === 0 && problems.length <= 1, problems.slice(0, 3).join(' | '));
  await browser.close();
  console.log(`\nbrowser_learning: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  FAIL  crashed: ' + (e.stack || e)); console.log('\nbrowser_learning: ' + pass + ' passed, ' + (fail + 1) + ' failed'); process.exit(1); });
