// Step 10: other routes - receipt layout, champion landing URL, shared link, 404; and the guided tour.
const { open, shot, outline, text } = require('./lib');
(async () => {
  // receipt
  let s = await open('desktop', 'https://itemize.lol/receipt');
  let page = s.page;
  await page.locator('.in-hint-x').click({ timeout: 1500 }).catch(() => {});
  console.log('RECEIPT url', page.url(), 'title', await page.title(), 'scrollH', await page.evaluate(() => document.documentElement.scrollHeight));
  await shot(page, 'desktop-a0-receipt-layout');
  await shot(page, 'desktop-a0-receipt-layout-fullpage', { fullPage: true });
  await text(page, 'body', 3500);
  await outline(page, 'body', 4, 70);
  await s.browser.close();
  // champion landing
  s = await open('desktop', 'https://itemize.lol/garen'); page = s.page;
  console.log('GAREN url', page.url(), 'title', await page.title(), 'scrollH', await page.evaluate(() => document.documentElement.scrollHeight));
  console.log('meta desc', await page.evaluate(() => document.querySelector('meta[name=description]')?.content));
  console.log('h1', await page.evaluate(() => [...document.querySelectorAll('h1,h2')].map(h => h.tagName + ':' + h.innerText.slice(0, 80) + ' vis=' + (h.getBoundingClientRect().width > 1))));
  await shot(page, 'desktop-a1-champion-url-garen');
  console.log((await page.locator('.pane-build').innerText()).replace(/\n+/g, ' | ').slice(0, 500));
  console.log('slots A', await page.locator('.build.a .slot').evaluateAll(els => els.map(e => e.getAttribute('aria-label'))));
  await s.browser.close();
  // shared link
  s = await open('desktop', 'https://itemize.lol/b/HGJHRcj'); page = s.page;
  console.log('SHARED url', page.url(), 'title', await page.title());
  await shot(page, 'desktop-a2-shared-build-link');
  console.log('slots A', await page.locator('.build.a .slot').evaluateAll(els => els.map(e => e.getAttribute('aria-label'))).catch(() => 'n/a'));
  // modify -> url changes?
  await page.locator('.in-hint-x').click({ timeout: 1500 }).catch(() => {});
  await page.locator('.build.a .slot .rm').first().evaluate(b => b.click()); await page.waitForTimeout(600);
  console.log('url after edit', page.url(), 'share btn', await page.locator('#share').innerText());
  await s.browser.close();
  // 404
  s = await open('desktop', 'https://itemize.lol/this-page-does-not-exist'); page = s.page;
  console.log('404 url', page.url(), 'title', await page.title());
  await shot(page, 'desktop-a3-not-found');
  console.log((await page.locator('body').innerText()).slice(0, 400));
  await s.browser.close();
})();
