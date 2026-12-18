// Step 3: champion picker - open, inspect, search, filter, pick.
const { open, shot, outline, text } = require('./lib');
(async () => {
  const { browser, page } = await open('desktop');
  await page.locator('.in-hint-x').click({ timeout: 2000 }).catch(() => {});
  await page.keyboard.press('c');
  await page.waitForTimeout(900);
  await shot(page, 'desktop-20-champion-picker-open');
  await outline(page, '.cm', 6, 16);
  const info = await page.evaluate(() => {
    const cm = document.querySelector('.cm');
    const cs = getComputedStyle(cm);
    const cells = [...cm.querySelectorAll('button, a')].filter(e => e.getBoundingClientRect().width > 0);
    return { pos: cs.position, bg: cs.backgroundColor, z: cs.zIndex, n: cells.length, parent: cm.parentElement.tagName + '.' + cm.parentElement.className, parentBg: getComputedStyle(cm.parentElement).backgroundColor,
      sample: cells.slice(0, 14).map(c => c.outerHTML.slice(0, 260)), active: document.activeElement.outerHTML.slice(0, 200) };
  });
  console.log(JSON.stringify(info, null, 1));
  // type search
  await page.keyboard.type('gar');
  await page.waitForTimeout(500);
  await shot(page, 'desktop-21-champion-picker-search');
  await text(page, '.cm', 800);
  // clear and click role filter
  for (let i = 0; i < 3; i++) await page.keyboard.press('Backspace');
  await page.locator('.cm').getByText('Tank', { exact: true }).click();
  await page.waitForTimeout(500);
  await shot(page, 'desktop-22-champion-picker-filter-tank');
  await text(page, '.cm', 600);
  // no-result state
  await page.locator('.cm input').fill('zzzz');
  await page.waitForTimeout(400);
  await shot(page, 'desktop-23-champion-picker-empty');
  await text(page, '.cm', 400);
  await page.locator('.cm input').fill('');
  await page.locator('.cm').getByText('All', { exact: true }).click();
  await page.waitForTimeout(300);
  // hover a champion
  const g = page.locator('.cm').getByText('Garen', { exact: true }).first();
  await g.hover(); await page.waitForTimeout(400);
  await g.click();
  await page.waitForTimeout(1500);
  console.log('URL after pick', page.url());
  await shot(page, 'desktop-24-after-pick-garen');
  await text(page, '.app', 3000);
  await browser.close();
})();
