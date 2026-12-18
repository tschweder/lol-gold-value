// Step 8: build pane controls - level slider, ability ranks, max order, auto-build, copy A, full build, name edit, tab keyboard.
const { open, shot, outline, text } = require('./lib');
(async () => {
  const { browser, page } = await open('desktop');
  await page.locator('.in-hint-x').click({ timeout: 2000 }).catch(() => {});
  // level control structure
  console.log(await page.evaluate(() => { const s = document.querySelector('.setup'); return s.outerHTML.replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>').replace(/style="[^"]*"/g, '').replace(/<img[^>]*>/g, '<img/>').slice(0, 4500); }));
  // click level 18
  await page.locator('.setup').getByText('18', { exact: true }).first().click(); await page.waitForTimeout(500);
  await shot(page, 'desktop-90-level-18');
  console.log('after lvl18:', (await page.locator('.setup').innerText()).replace(/\n+/g, ' ').slice(0, 400));
  // keyboard on level slider
  const lv = page.locator('.setup input[type=range]').first();
  if (await lv.count()) { await lv.focus(); await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(300); console.log('range value after ArrowLeft', await lv.inputValue()); }
  // ability rank click
  const ranks = await page.evaluate(() => [...document.querySelectorAll('.setup button')].map(b => b.id + '.' + b.className + ' | ' + (b.getAttribute('aria-label') || b.title || '').slice(0, 80)));
  console.log(ranks);
  // max-order select -> by hand
  const sel = page.locator('.setup select').first();
  await sel.selectOption({ label: 'Set by hand' }).catch(e => console.log('select fail', e.message.slice(0, 100))); await page.waitForTimeout(400);
  await shot(page, 'desktop-91-ranks-set-by-hand');
  console.log('after by-hand:', (await page.locator('.setup').innerText()).replace(/\n+/g, ' ').slice(-300));
  await browser.close();
})();
