// Step 14: mobile overlays - champion picker, item picker, tooltips/settings, menus, auto-build, combo editor, tour, receipt layout.
const { open, shot, outline, text } = require('./lib');
const rect = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), pos: cs.position, disp: cs.display }; }, sel);
(async () => {
  const { browser, page } = await open('mobile');
  await page.locator('.in-hint-x').tap({ timeout: 2000 }).catch(() => {});
  console.log('cmp-seg', await rect(page, '#cmp-seg'), 'visible', await page.locator('#cmp-seg').isVisible());
  console.log('add-b / rm-b', await rect(page, '#add-b'), await rect(page, '#rm-b'));
  // champion picker
  await page.locator('#champ-btn').tap(); await page.waitForTimeout(700);
  await shot(page, 'mobile-20-champion-picker-open');
  console.log('cm', await rect(page, '.cm'), 'grid cols', await page.evaluate(() => getComputedStyle(document.querySelector('#champ-grid')).gridTemplateColumns.split(' ').length), 'tile', await rect(page, '.cm .ct'), 'active el', await page.evaluate(() => document.activeElement.id));
  await page.locator('#champ-q').fill('ah'); await page.waitForTimeout(400);
  await shot(page, 'mobile-21-champion-picker-search');
  await page.locator('#champ-x').tap(); await page.waitForTimeout(400);
  // item picker
  await page.locator('.build.a .slot.empty').first().scrollIntoViewIfNeeded();
  await page.locator('.build.a .slot.empty').first().tap(); await page.waitForTimeout(800);
  await shot(page, 'mobile-30-item-picker-open');
  console.log('picker', await rect(page, '#picker'), 'ctl', await rect(page, '.picker-ctl'), 'main', await rect(page, '.picker-main'), 'pi', await rect(page, '#item-grid .pi'), 'scrollY', await page.evaluate(() => scrollY));
  await shot(page, 'mobile-30-item-picker-open-fullpage', { fullPage: true });
  // tap an item in picker: does it pick immediately or show detail first?
  await page.locator('#item-grid .pi').nth(8).tap(); await page.waitForTimeout(700);
  await shot(page, 'mobile-31-item-picker-after-tap');
  console.log('slots A after tap', await page.locator('.build.a .slot').evaluateAll(els => els.map(e => (e.getAttribute('aria-label') || '').replace('Build A, ', ''))));
  console.log('tip visible?', await rect(page, '#tip'), 'picker visible', await page.locator('#picker').isVisible(), 'foot:', await page.locator('#item-foot').innerText().catch(() => ''));
  await page.locator('#picker-x').tap().catch(() => {}); await page.waitForTimeout(400);
  // item settings on mobile
  await page.locator('.build.a .slot .cfg').first().tap(); await page.waitForTimeout(700);
  await shot(page, 'mobile-32-item-settings');
  console.log('imenu', await rect(page, '#item-menu'));
  await page.locator('#item-menu .esc').tap().catch(() => {}); await page.waitForTimeout(300);
  // tap filled slot
  await page.locator('.build.a .slot').nth(1).tap({ position: { x: 15, y: 15 } }); await page.waitForTimeout(700);
  await shot(page, 'mobile-33-filled-slot-tapped');
  console.log('after filled tap: picker', await page.locator('#picker').isVisible(), 'tip', await rect(page, '#tip'), 'rm btn', await page.evaluate(() => { const r = document.querySelector('.build.a .slot:nth-child(2) .rm'); const cs = getComputedStyle(r); return cs.display + ' ' + cs.opacity + ' ' + Math.round(r.getBoundingClientRect().width); }));
  await page.locator('#picker-x').tap().catch(() => {}); await page.waitForTimeout(300);
  // menus
  await page.evaluate(() => scrollTo(0, 0));
  await page.locator('#set-btn').tap(); await page.waitForTimeout(400); await shot(page, 'mobile-40-settings-menu'); console.log('set-menu', await rect(page, '#set-menu'), (await page.locator('#set-menu').innerText()).replace(/\n+/g, ' | '));
  await page.keyboard.press('Escape'); await page.mouse.click(5, 300); await page.waitForTimeout(300);
  await page.locator('#saved-link').tap(); await page.waitForTimeout(400); await shot(page, 'mobile-41-saved-builds'); console.log('saved', await rect(page, '#saved-menu'));
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.locator('#patch-btn').tap(); await page.waitForTimeout(400); await shot(page, 'mobile-42-patch-menu');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // auto-build
  await page.locator('.build.a .act.auto').tap(); await page.waitForTimeout(900);
  await shot(page, 'mobile-43-auto-build'); console.log('ab', await rect(page, '#ab'));
  await shot(page, 'mobile-43-auto-build-fullpage', { fullPage: true });
  await page.locator('#ab-x').tap().catch(() => {}); await page.waitForTimeout(300);
  // combo editor
  await page.locator('#combo-btn').scrollIntoViewIfNeeded(); await page.locator('#combo-btn').tap(); await page.waitForTimeout(600);
  await shot(page, 'mobile-44-combo-editor'); console.log('combo-menu', await rect(page, '#combo-menu'));
  await page.locator('#combo-x').tap().catch(() => {}); await page.waitForTimeout(300);
  // tour
  await page.evaluate(() => scrollTo(0, 0));
  await page.locator('#intro-btn').tap(); await page.waitForTimeout(800);
  await shot(page, 'mobile-45-tour-welcome');
  await browser.close();
  // receipt on mobile
  const r = await open('mobile', 'https://itemize.lol/receipt');
  await r.page.locator('.in-hint-x').tap({ timeout: 1500 }).catch(() => {});
  await shot(r.page, 'mobile-50-receipt-layout');
  await shot(r.page, 'mobile-50-receipt-layout-fullpage', { fullPage: true });
  console.log('receipt mobile scrollH', await r.page.evaluate(() => document.documentElement.scrollHeight), 'scrollW', await r.page.evaluate(() => document.documentElement.scrollWidth));
  await r.browser.close();
})();
