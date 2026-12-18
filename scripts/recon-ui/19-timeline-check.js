// Step 17: the pre-hydration shell shows a "Timeline" tab; check whether it is reachable after load (fight mode, key 5, hidden pane).
const { open, shot } = require('./lib');
(async () => {
  const { browser, page } = await open('desktop');
  await page.locator('.in-hint-x').click({ timeout: 2000 }).catch(() => {});
  const probe = () => page.evaluate(() => ({ tabs: [...document.querySelectorAll('nav.tabs .tab')].map(t => t.querySelector('b').textContent + (t.hidden || getComputedStyle(t).display === 'none' ? ' (hidden)' : '')), panes: [...document.querySelectorAll('section.pane')].map(p => p.className + (p.hidden ? ' (hidden)' : '')), timelineText: document.body.innerHTML.includes('Timeline') }));
  console.log('combo mode', JSON.stringify(await probe()));
  await page.locator('#mode-seg button').nth(1).click(); await page.waitForTimeout(600);
  console.log('fight mode', JSON.stringify(await probe()));
  await page.keyboard.press('5'); await page.waitForTimeout(400);
  console.log('after key 5', await page.evaluate(() => document.querySelector('nav.tabs .tab[aria-selected=true] b').textContent));
  await browser.close();
})();
