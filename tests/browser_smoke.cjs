// Real-browser smoke test (Playwright + Chromium). Dev-only: it needs Node and Playwright on the machine running it.
// Env: LADDER_PORT (default 8470). It restarts the app container once to prove the reconnect banner and recovery.
const { chromium } = require('playwright');
const { execSync } = require('node:child_process');
const fs = require('node:fs');
const PORT = process.env.LADDER_PORT || '8470';
const URL = `http://localhost:${PORT}/`;
const OUT = process.env.SHOTS || 'test-results';
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const check = (n, c, d = '') => { c ? (pass++, console.log('  PASS  ' + n)) : (fail++, console.log('  FAIL  ' + n + (d ? '  -> ' + d : ''))); };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  const problems = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  const rows = async () => (await page.locator('.xterm-rows').innerText());
  const waitRows = (re, ms = 15000) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('.xterm-rows').innerText), re.source, { timeout: ms });

  await page.goto(URL);
  await page.waitForFunction(() => document.getElementById('term-status').textContent === 'Connected', null, { timeout: 20000 });
  check('page loads and the terminal connects', true);
  check('mission shows level and honest official mapping', /Level 0: The first file/.test(await page.locator('#mission-title').innerText()) && /Recreates official 0 → 1/.test(await page.locator('#mission-title').innerText()));
  const cols = await page.evaluate(() => 0); const body0 = await page.locator('body').innerText();
  check('no hint or solution text is on the page before asking', !/Run `ls`/.test(body0) && !/cat readme/.test(body0) && !/Show hint 2/.test(body0));
  check('study aids show concepts, commands and docs as separate groups', ['Concepts to think about', 'Commands to investigate', 'Documentation to read'].every((h) => body0.includes(h)));

  // solve in the real terminal
  await page.click('#terminal-host');
  await page.keyboard.type('cat readme\n');
  await waitRows(/level 0 -> 1/);
  const txt = await rows();
  const code = (txt.match(/\b[A-Za-z0-9]{32}\b/) || [])[0];
  check('cat readme in the browser terminal shows the code', !!code);
  await page.screenshot({ path: `${OUT}/browser-1-terminal.png` });
  const dims = (await (async () => { await page.keyboard.type('stty size\n'); await page.waitForTimeout(500); return (await rows()).match(/^(\d+) (\d+)$/m); })());
  check('terminal is at least 80 columns wide at 1366px', dims && Number(dims[2]) >= 80, dims && dims[0]);

  await page.fill('#flag-input', 'z'.repeat(32)); await page.click('text=Check code');
  await page.waitForSelector('#submit-result .result.bad');
  check('wrong code shows a calm failure message', /not the code/.test(await page.locator('#submit-result').innerText()));
  await page.fill('#flag-input', `  ${code}  `); await page.click('text=Check code');
  await page.waitForSelector('#submit-result .result.ok');
  check('right code is accepted and the page says it trimmed whitespace', /removed spaces/.test(await page.locator('#submit-result').innerText()));
  await page.waitForSelector('#after:not([hidden])');
  check('explanation appears after completion', /What Level 0 taught/.test(await page.locator('#after').innerText()) && /For your paper notes/.test(await page.locator('#after').innerText()));
  check('explanations show code styling, not literal backticks', !(await page.locator('#after').innerText()).includes('`') && (await page.locator('#after code').count()) > 5);
  check('nav shows Level 0 done and Level 1 open', /Level 0[^\n]*\n?[^\n]*done/.test(await page.locator('#level-nav').innerText()) && /Level 1[^\n]*\n?[^\n]*open/.test(await page.locator('#level-nav').innerText()), JSON.stringify(await page.locator('#level-nav').innerText()));
  await page.screenshot({ path: `${OUT}/browser-2-solved.png`, fullPage: true });

  // hints one at a time
  await page.click('#hint-btn');
  await page.waitForFunction(() => document.querySelectorAll('#hints-list li:not([hidden])').length === 1);
  check('first hint reveals alone', (await page.locator('#hints-list li:visible').count()) === 1 && /Show hint 2 of 3/.test(await page.locator('#hint-btn').innerText()));

  // health dialog
  await page.click('text=Check lab health');
  await page.waitForSelector('#dlg[open] .checks');
  const health = await page.locator('#dlg').innerText();
  check('health dialog separates infrastructure from expected restrictions', /Infrastructure/.test(health) && /Expected restrictions/.test(health) && /Everything the lab must provide is in place/.test(health));
  check('health dialog does not show the code', !health.includes(code));
  await page.screenshot({ path: `${OUT}/browser-3-health.png` });
  await page.click('#dlg >> text=Close');

  // reset dialog names its scope
  await page.click('text=Reset this level');
  await page.waitForSelector('#dlg[open]');
  const rd = await page.locator('#dlg').innerText();
  check('reset dialog lists what is recreated, ended and kept', /Will be recreated/.test(rd) && /Will be ended/.test(rd) && /Will be kept/.test(rd) && /\/work\/rung00/.test(rd));
  await page.click('#dlg >> text=Cancel');

  // real row/column updates from the height control and from text size
  const rowsOf = async () => { await page.click('#terminal-host'); await page.keyboard.type('clear; stty size\n'); await page.waitForTimeout(700); return (await rows()).match(/^(\d+) (\d+)$/m); };
  await page.selectOption('#term-height', 'compact'); await page.waitForTimeout(500);
  const small = await rowsOf();
  await page.selectOption('#term-height', 'tall'); await page.waitForTimeout(500);
  const tall = await rowsOf();
  check('height control changes the real terminal rows', small && tall && Number(tall[1]) > Number(small[1]) + 5, `${small?.[0]} vs ${tall?.[0]}`);
  const f0 = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.xterm-rows')).fontSize));
  await page.click('#font-plus'); await page.click('#font-plus'); await page.waitForTimeout(400);
  const f1 = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.xterm-rows')).fontSize));
  check('text size control works', f1 > f0, `${f0} -> ${f1}`);
  await page.selectOption('#term-height', 'normal');

  // selection and copy
  await page.click('#terminal-host'); await page.keyboard.type('echo copyme-token\n'); await waitRows(/copyme-token\s*\n/);
  const box = await page.locator('.xterm-rows > div', { hasText: /^copyme-token$/ }).last().boundingBox();
  if (box) { await page.mouse.dblclick(box.x + 30, box.y + box.height / 2); await page.keyboard.press('Control+C'); await page.waitForTimeout(300); }
  const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  check('double-click selects a word and Ctrl+C copies it (no interrupt)', /copyme/.test(clip), JSON.stringify(clip));

  // clipboard whitespace viewer
  await page.click('#tools summary');
  await page.fill('#clip-input', ' a\tb ');
  const view = await page.locator('#clip-view').innerText();
  check('clipboard test field shows spaces and tabs', view.includes('·') && view.includes('→'), JSON.stringify(view));

  // reconnect: restart only the app container
  await page.click('#terminal-host'); await page.keyboard.type('export BMARK=alive; echo "bpid=$$"\n'); await waitRows(/bpid=\d+/);
  const pid1 = (await rows()).match(/bpid=(\d+)\s*\n/)?.[1];
  await page.evaluate(() => {
    window.__saw = { disconnected: false, banner: '' };
    const note = () => {
      if (/Disconnected/.test(document.getElementById('term-status').textContent)) window.__saw.disconnected = true;
      const b = document.getElementById('term-banner');
      if (!b.hidden && /Disconnected/.test(b.textContent) && b.querySelector('button')) window.__saw.banner = b.textContent;
    };
    const opts = { childList: true, characterData: true, subtree: true, attributes: true };
    new MutationObserver(note).observe(document.getElementById('term-status'), opts);
    new MutationObserver(note).observe(document.getElementById('term-banner'), opts);
  });
  execSync('docker compose -f docker-compose.yml -f docker-compose.test.yml restart app', { stdio: 'ignore', env: process.env, timeout: 90000 });
  await page.waitForFunction(() => document.getElementById('term-status').textContent === 'Connected', null, { timeout: 90000 });
  const saw = await page.evaluate(() => window.__saw);
  check('browser showed Disconnected status and a banner with a reconnect button while the app was down', saw.disconnected && saw.banner.includes('Your shell keeps running'), JSON.stringify(saw));
  check('browser reconnects by itself when the app returns', true);
  await page.waitForFunction(() => /Reconnected to your running shell/.test(document.querySelector('.xterm-rows').innerText.replace(/\s+/g, ' ')), null, { timeout: 10000 });
  check('page says it reattached to the running shell', true);
  await page.keyboard.type('echo "again=$$ $BMARK"\n'); await waitRows(/again=\d+ alive/);
  check('same shell process and variables after the app restarted', (await rows()).includes(`again=${pid1} alive`));
  await page.screenshot({ path: `${OUT}/browser-4-reconnected.png` });

  // learner-controlled output can never become markup: typed text and file names are shown as text only
  await page.keyboard.type(`mkdir -p ~/'<i id=boom>x</i>' && echo '<img src=x onerror="window.__pwn=1"><script>window.__pwn=2</script>' && ls -d ~/'<i id=boom>x</i>'\n`);
  await waitRows(/__pwn=2/);
  await page.waitForTimeout(500);
  const injected = await page.evaluate(() => ({
    pwn: window.__pwn === undefined, imgs: document.querySelectorAll('#terminal-host img, #terminal-host script, #terminal-host i#boom, body i#boom').length,
  }));
  check('markup and script printed by the shell stay inert text (no element, no script run)', injected.pwn && injected.imgs === 0, JSON.stringify(injected));
  // a hostile note in the whitespace viewer is also text
  await page.evaluate(() => { document.getElementById('tools').open = true; }); await page.fill('#clip-input', '<img src=x onerror="window.__pwn=3">');
  await page.waitForTimeout(200);
  check('clipboard test field does not interpret markup', (await page.evaluate(() => window.__pwn === undefined && document.querySelectorAll('#clip-view img').length === 0)));

  // settings survive a reload; keyboard: the first Tab stop is the skip link
  const fontBefore = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.xterm-rows')).fontSize));
  await page.reload();
  await page.waitForFunction(() => document.getElementById('term-status').textContent === 'Connected', null, { timeout: 20000 });
  const fontAfter = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.xterm-rows')).fontSize));
  check('text size and height survive a page reload (stored on the server)', fontAfter === fontBefore && (await page.inputValue('#term-height')) === 'normal', `${fontBefore} -> ${fontAfter}`);
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('Tab');
  check('keyboard: first Tab stop is the skip link', await page.evaluate(() => document.activeElement.className === 'skip'));
  await page.keyboard.press('Enter');
  check('keyboard: the skip link moves focus to the terminal', await page.evaluate(() => document.activeElement.id === 'terminal-host' || !!document.activeElement.closest('#terminal-host')));
  const unlabeled = await page.evaluate(() => [...document.querySelectorAll('button, input, select, textarea')].filter((e) => !e.disabled && !(e.getAttribute('aria-label') || e.textContent.trim() || (e.labels && e.labels.length) || e.title)).map((e) => e.id || e.tagName));
  check('every button, input and select has an accessible name', unlabeled.length === 0, unlabeled.join(','));
  const lowContrast = await page.evaluate(() => {
    const lum = (c) => { const [r, g, b] = c.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const bgOf = (e) => { for (let n = e; n; n = n.parentElement) { const c = getComputedStyle(n).backgroundColor; if (!/rgba?\(0, 0, 0, 0\)|transparent/.test(c)) return c; } return 'rgb(255,255,255)'; };
    const bad = [];
    for (const e of document.querySelectorAll('h1,h2,h3,p,li,label,summary,button,code,.chip,.badge,.hint-line,.label')) {
      if (!e.offsetParent || !e.textContent.trim()) continue;
      const cs = getComputedStyle(e); const fg = lum(cs.color); const bg = lum(bgOf(e));
      const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
      const big = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && Number(cs.fontWeight) >= 700);
      if (ratio < (big ? 3 : 4.5)) bad.push(`${e.tagName}.${e.className}:${ratio.toFixed(2)}`);
    }
    return [...new Set(bad)];
  });
  check('visible text meets WCAG AA contrast (4.5:1 normal, 3:1 large)', lowContrast.length === 0, lowContrast.slice(0, 8).join(' '));

  // reset all through the page: needs the typed phrase, then everything starts over
  await page.evaluate(() => { document.getElementById('tools').open = true; });
  check('reset-all button is disabled until the phrase is typed', await page.locator('#reset-all-btn').isDisabled());
  await page.fill('#reset-all-confirm', 'reset all progress');
  check('a wrong-case phrase does not enable it', await page.locator('#reset-all-btn').isDisabled());
  await page.fill('#reset-all-confirm', 'RESET ALL PROGRESS');
  check('the exact phrase enables it', await page.locator('#reset-all-btn').isEnabled());
  await Promise.all([page.waitForNavigation({ timeout: 20000 }), page.click('#reset-all-btn')]);
  await page.waitForFunction(() => document.getElementById('term-status').textContent === 'Connected', null, { timeout: 30000 });
  const afterReset = await page.locator('#level-nav').innerText();
  check('after reset-all through the page, Level 0 is open again and nothing is done', !/done/.test(afterReset) && /Level 0/.test(afterReset));
  const newCode = await (async () => { await page.click('#terminal-host'); await page.keyboard.type('cat readme\n'); await waitRows(/level 0 -> 1/); return ((await rows()).match(/\b[A-Za-z0-9]{32}\b/) || [])[0]; })();
  check('the fresh instance hands out a different code', !!newCode && newCode !== code);

  const real = problems.filter((p) => !/favicon/i.test(p));
  check('no console errors or CSP violations', real.length === 0, real.join(' | '));
  await browser.close();
  console.log(`\nbrowser_smoke: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('browser_smoke crashed:', e.message); process.exit(2); });
