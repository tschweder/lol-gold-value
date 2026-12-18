// Step 4b: item picker - open from empty slot, inspect, filter, search, hover, add.
const { open, shot, outline, text } = require('./lib');
(async () => {
  const { browser, page } = await open('desktop');
  await page.locator('.in-hint-x').click({ timeout: 2000 }).catch(() => {});
  await page.locator('.build.a .slot.empty').first().click();
  await page.waitForTimeout(900);
  await shot(page, 'desktop-40-item-picker-open');
  await shot(page, 'desktop-40-item-picker-open-fullpage', { fullPage: true });
  await outline(page, '#picker', 5, 60);
  await text(page, '#picker', 2500);
  const meta = await page.evaluate(() => {
    const p = document.querySelector('#picker'); const cs = getComputedStyle(p); const r = p.getBoundingClientRect();
    const tiles = [...p.querySelectorAll('button')].filter(b => b.querySelector('.ico.items'));
    const heads = [...p.querySelectorAll('h3, h4, .lbl, .grp-h, .sec')].map(h => h.className + ':' + h.textContent.trim().slice(0, 40));
    return { pos: cs.position, r: r.toJSON(), scrollY, docH: document.documentElement.scrollHeight, tiles: tiles.length, tileSample: tiles.slice(0, 3).map(t => t.outerHTML.replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>').slice(0, 500)), heads: heads.slice(0, 40), active: document.activeElement.id + '.' + document.activeElement.className };
  });
  console.log(JSON.stringify(meta, null, 1));
  await browser.close();
})();
