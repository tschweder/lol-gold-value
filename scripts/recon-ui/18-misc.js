// Step 16: misc desktop - tour walk, full build, uniqueness conflicts, ability tooltip, glance tooltip, saved actions, keyboard map, loading state.
const { open, shot, text } = require('./lib');
const { chromium } = require('playwright');
const tipTxt = page => page.evaluate(() => { const e = document.querySelector('#tip'); return e && getComputedStyle(e).display !== 'none' ? e.innerText.replace(/\n+/g, ' | ') : '(no tip)'; });
(async () => {
  // loading state: screenshot as early as possible with a slowed network
  const b0 = await chromium.launch();
  const c0 = await b0.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const p0 = await c0.newPage();
  const cdp = await c0.newCDPSession(p0);
  await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 400, downloadThroughput: 60 * 1024, uploadThroughput: 60 * 1024 });
  const nav = p0.goto('https://itemize.lol/', { waitUntil: 'commit' });
  await nav; await p0.waitForTimeout(700);
  await p0.screenshot({ path: 'docs/research/screens/desktop-c0-loading-early.png' });
  console.log('early body text len', await p0.evaluate(() => document.body ? document.body.innerText.length : -1), 'has .app', await p0.evaluate(() => !!document.querySelector('.app')));
  await p0.waitForTimeout(2500);
  await p0.screenshot({ path: 'docs/research/screens/desktop-c1-loading-mid.png' });
  await b0.close();

  const { browser, page } = await open('desktop');
  await page.locator('.in-hint-x').click({ timeout: 2000 }).catch(() => {});
  // keyboard hints present in DOM
  console.log('KEY HINTS', await page.evaluate(() => [...document.querySelectorAll('.key, kbd, .esc')].map(k => k.textContent.trim() + ' <- ' + (k.parentElement.textContent.trim().slice(0, 30))).slice(0, 30)));
  // ability icon hover
  await page.locator('.skill[data-k=q] .skill-ico').hover(); await page.waitForTimeout(600);
  await shot(page, 'desktop-93-ability-tooltip');
  console.log('ABILITY TIP', await tipTxt(page));
  // glance stat hover
  await page.locator('.glance .gl-h').nth(2).hover(); await page.waitForTimeout(500);
  console.log('GLANCE TIP', await tipTxt(page), '| title', await page.locator('.glance .gl-h').nth(2).getAttribute('title'));
  await page.locator('.glance .gl-v').nth(2).hover(); await page.waitForTimeout(500);
  console.log('GLANCE VAL TIP', await tipTxt(page));
  // more stats row hover
  // fill build A to 6 items incl. duplicate/unique conflict
  await page.locator('.build.a .slot.empty').first().click(); await page.waitForTimeout(500);
  for (const q of ['kraken', 'infinity edge']) { await page.locator('#item-q').fill(q); await page.waitForTimeout(350); await shot(page, 'desktop-49-item-picker-duplicate-' + q.split(' ')[0]); console.log(q, '->', (await page.locator('#item-grid').innerText()).replace(/\n+/g, ' | ').slice(0, 200), '| foot:', await page.locator('#item-foot').innerText()); await page.keyboard.press('Enter'); await page.waitForTimeout(500); console.log('slots', await page.locator('.build.a .slot').evaluateAll(els => els.map(e => (e.getAttribute('aria-label') || '').replace('Build A, ', '') + '[' + e.className.replace('slot', '').trim() + ']')), 'hint:', await page.locator('#items-hint').innerText()); }
  console.log('picker visible after 6th?', await page.locator('#picker').isVisible());
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await shot(page, 'desktop-59-build-six-items');
  await page.keyboard.press('3'); await page.waitForTimeout(500);
  await shot(page, 'desktop-12b-tab-breakdown-six-items');
  await shot(page, 'desktop-12b-tab-breakdown-six-items-fullpage', { fullPage: true });
  console.log('breakdown scroll', await page.evaluate(() => ({ docH: document.documentElement.scrollHeight, paneScroll: [...document.querySelectorAll('section.pane:not([hidden]), section.pane:not([hidden]) *')].filter(e => e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY)).map(e => e.className + ' ' + e.scrollHeight + '/' + e.clientHeight) })));
  // expand "Item effects" row
  const ie = page.locator('section.pane:not([hidden]) .row.line', { hasText: 'Item effects' });
  await ie.click(); await page.waitForTimeout(500);
  await shot(page, 'desktop-12c-breakdown-item-effects-expanded');
  await text(page, 'section.pane:not([hidden]) .table', 1500);
  await page.keyboard.press('1');
  // tour
  await page.locator('#intro-btn').click(); await page.waitForTimeout(700);
  await page.keyboard.press('Enter'); await page.waitForTimeout(900);
  await shot(page, 'desktop-81-tour-step-spotlight');
  const tourTxt = async () => page.evaluate(() => [...document.querySelectorAll('body *')].filter(e => { const cs = getComputedStyle(e); return (cs.position === 'fixed' || cs.position === 'absolute') && +cs.zIndex > 50 && e.getBoundingClientRect().width > 100 && e.innerText && e.innerText.length < 500; }).map(e => e.className + ' z' + getComputedStyle(e).zIndex + ': ' + e.innerText.replace(/\n+/g, ' | ')).slice(0, 4));
  console.log('TOUR 1', await tourTxt());
  for (let i = 2; i <= 9; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(700); const t = await tourTxt(); console.log('TOUR', i, t); if (!t.length) break; if (i === 3) await shot(page, 'desktop-82-tour-step-3'); }
  await page.keyboard.press('Escape');
  await browser.close();
})();
