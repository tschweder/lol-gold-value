// Step 15: mobile - two-tap item pick detail, target tab viewport shots.
const { open, shot } = require('./lib');
(async () => {
  const { browser, page } = await open('mobile');
  await page.locator('.in-hint-x').tap({ timeout: 2000 }).catch(() => {});
  await page.locator('.build.a .slot.empty').first().scrollIntoViewIfNeeded();
  await page.locator('.build.a .slot.empty').first().tap(); await page.waitForTimeout(800);
  const t = page.locator('#item-grid .pi').nth(2);
  await t.tap(); await page.waitForTimeout(700);
  console.log('after 1st tap: foot=', JSON.stringify(await page.locator('#item-foot').innerText()), 'tile cls', await t.getAttribute('class'), 'tip', await page.evaluate(() => { const e = document.querySelector('#tip'); return e ? getComputedStyle(e).display + ' ' + e.innerText.slice(0, 120) : 'none'; }));
  console.log('new els', await page.evaluate(() => [...document.querySelectorAll('#picker *')].filter(e => /det|info|peek|sel/.test(e.className) && e.getBoundingClientRect().width > 0).map(e => e.className + ': ' + e.innerText.slice(0, 150))));
  await shot(page, 'mobile-31-item-picker-after-first-tap');
  await t.tap(); await page.waitForTimeout(700);
  console.log('after 2nd tap slots', await page.locator('.build.a .slot').evaluateAll(els => els.map(e => (e.getAttribute('aria-label') || '').replace('Build A, ', ''))));
  await shot(page, 'mobile-34-item-picker-after-second-tap');
  await browser.close();
})();
