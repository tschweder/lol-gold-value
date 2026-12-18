// Step 6: top bar - one-build mode, saved builds, patch menu, share link, tour, contact, settings, feedback.
const { open, shot, outline, text } = require('./lib');
const vis = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return r.width > 0 ? { r: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], txt: e.innerText } : 'hidden'; }, sel);
(async () => {
  const { browser, page } = await open('desktop');
  await page.locator('.in-hint-x').click({ timeout: 2000 }).catch(() => {});
  // settings
  await page.locator('#set-btn').click(); await page.waitForTimeout(500);
  await shot(page, 'desktop-60-settings-menu');
  const setMenu = await page.evaluate(() => { const m = document.querySelector('#set-btn').parentElement.querySelector('.menu'); return m ? { txt: m.innerText, html: m.outerHTML.replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>').slice(0, 3500), r: m.getBoundingClientRect().toJSON() } : null; });
  console.log('SETTINGS', JSON.stringify(setMenu, null, 1));
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  // patch
  await page.locator('#patch-btn').click(); await page.waitForTimeout(500);
  await shot(page, 'desktop-61-patch-menu');
  console.log('PATCH', await page.evaluate(() => { const m = document.querySelector('#patch-set .menu'); return m ? m.innerText : null; }));
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  // saved builds
  await page.locator('#saved-link').click(); await page.waitForTimeout(500);
  await shot(page, 'desktop-62-saved-builds-empty');
  console.log('SAVED', await vis(page, '#saved-menu'));
  console.log(await page.evaluate(() => document.querySelector('#saved-menu').outerHTML.replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>').slice(0, 1500)));
  // save
  await page.locator('#saved-menu').getByText('Save', { exact: true }).click().catch(e => console.log('save click fail', e.message.slice(0, 100))); await page.waitForTimeout(600);
  await shot(page, 'desktop-63-saved-builds-one');
  console.log('SAVED after', await vis(page, '#saved-menu'));
  console.log(await page.evaluate(() => document.querySelector('#saved-menu').outerHTML.replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>').slice(0, 2500)));
  console.log('LS keys', await page.evaluate(() => Object.fromEntries(Object.entries(localStorage).map(([k, v]) => [k, v.slice(0, 400)]))));
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  // contact
  await page.locator('#contact-btn').click(); await page.waitForTimeout(400);
  await shot(page, 'desktop-64-contact-menu');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  // share
  await page.locator('#share').click(); await page.waitForTimeout(600);
  await shot(page, 'desktop-65-copy-link-feedback');
  console.log('share btn text', await page.locator('#share').innerText());
  const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(e => 'clip err ' + e.message);
  console.log('CLIPBOARD', clip);
  console.log('URL', page.url());
  // feedback
  await page.getByRole('button', { name: /feedback/i }).last().click(); await page.waitForTimeout(500);
  await shot(page, 'desktop-66-feedback-popover');
  console.log('FB', await vis(page, '#fb-menu'));
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  // One build
  await page.locator('#cmp-seg button').first().click(); await page.waitForTimeout(700);
  await shot(page, 'desktop-70-one-build-mode');
  await text(page, '.hero', 600);
  await text(page, '.pane-build', 800);
  for (const [i, n] of [[1, 'target'], [2, 'breakdown'], [3, 'morestats']]) {
    await page.keyboard.press(String(i + 1)); await page.waitForTimeout(600);
    await shot(page, `desktop-7${i}-one-build-${n}`);
    await text(page, 'section.pane:not([hidden])', 1800);
  }
  await page.keyboard.press('1');
  // tour
  await page.locator('#intro-btn').click(); await page.waitForTimeout(900);
  await shot(page, 'desktop-80-tour-step1');
  const tour = await page.evaluate(() => [...document.querySelectorAll('dialog[open], .tour, .intro, [class*=intro], [class*=tour]')].filter(e => e.getBoundingClientRect().width > 0).map(e => e.tagName + '.' + e.className + ': ' + e.innerText.slice(0, 600)));
  console.log('TOUR', tour);
  await browser.close();
})();
