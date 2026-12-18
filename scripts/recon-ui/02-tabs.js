// Step 2: walk the four main tabs on desktop, screenshot each, dump text + outline.
const { open, shot, outline, text } = require('./lib');
(async () => {
  const { browser, page } = await open('desktop');
  // dismiss tour hint if present
  await page.locator('.in-hint-x').click({ timeout: 2000 }).catch(() => console.log('no hint x'));
  await shot(page, 'desktop-01-landing');
  console.log('URL', page.url());
  console.log('LS', await page.evaluate(() => JSON.stringify(Object.fromEntries(Object.entries(localStorage).map(([k, v]) => [k, v.slice(0, 300)])))));
  const tabs = page.locator('nav.tabs button.tab');
  const n = await tabs.count();
  console.log('tabs', n);
  for (let i = 0; i < n; i++) {
    await tabs.nth(i).click();
    await page.waitForTimeout(700);
    const name = ['build', 'target', 'breakdown', 'morestats'][i] || 'tab' + i;
    await shot(page, `desktop-1${i}-tab-${name}`);
    await shot(page, `desktop-1${i}-tab-${name}-fullpage`, { fullPage: true });
    console.log('URL', page.url(), 'scrollH', await page.evaluate(() => document.documentElement.scrollHeight));
    await text(page, 'main, .app', 5000);
  }
  await tabs.nth(1).click(); await page.waitForTimeout(500);
  await outline(page, '.app', 9, 500);
  await browser.close();
})();
