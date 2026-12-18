// Step 5: build-slot interactions - hover tooltip, click filled slot, item settings popover, effects popover, remove, drag reorder, keyboard.
const { open, shot, outline, text } = require('./lib');
const slotsOf = (page, b) => page.locator(`.build.${b} .slot`).evaluateAll(els => els.map(e => (e.getAttribute('aria-label') || '').replace(/^Build ., /, '')));
(async () => {
  const { browser, page } = await open('desktop');
  await page.locator('.in-hint-x').click({ timeout: 2000 }).catch(() => {});
  const s0 = page.locator('.build.a .slot').nth(0);
  await s0.hover(); await page.waitForTimeout(700);
  await shot(page, 'desktop-50-slot-hover-tooltip');
  const tip = await page.evaluate(() => [...document.querySelectorAll('.tip')].filter(e => e.getBoundingClientRect().width > 0).map(e => ({ cls: e.className, r: e.getBoundingClientRect().toJSON(), txt: e.innerText, html: e.outerHTML.replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>').replace(/style="[^"]*"/g, '').slice(0, 3000) })));
  console.log('TIP', JSON.stringify(tip, null, 1));
  const rm = await page.evaluate(() => { const r = document.querySelector('.build.a .slot .rm'); const cs = getComputedStyle(r); return { op: cs.opacity, disp: cs.display, r: r.getBoundingClientRect().toJSON(), vis: cs.visibility }; });
  console.log('rm btn on hover', rm);
  // Nashor's Tooth tooltip (has passive)
  await page.locator('.build.a .slot').nth(3).hover(); await page.waitForTimeout(700);
  await shot(page, 'desktop-51-slot-hover-tooltip-passive');
  console.log('TIP2', await page.evaluate(() => [...document.querySelectorAll('.tip')].filter(e => e.getBoundingClientRect().width > 0).map(e => e.innerText).join('\n---\n')));
  // settings popover
  await page.mouse.move(700, 600);
  await page.locator('.build.a .slot').nth(0).locator('.cfg').click(); await page.waitForTimeout(700);
  await shot(page, 'desktop-52-item-settings-popover');
  const im = await page.evaluate(() => { const m = document.querySelector('#item-menu'); return { r: m.getBoundingClientRect().toJSON(), txt: m.innerText, html: m.outerHTML.replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>').slice(0, 3500) }; });
  console.log('ITEM MENU', JSON.stringify(im, null, 1));
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // Rageblade settings
  await page.locator('.build.a .slot').nth(2).locator('.cfg').click(); await page.waitForTimeout(700);
  await shot(page, 'desktop-53-item-settings-popover-stacks');
  console.log('ITEM MENU 2', await page.locator('#item-menu').innerText());
  console.log(await page.evaluate(() => document.querySelector('#item-menu').outerHTML.replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>').slice(0, 3000)));
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // Details expander inside settings popover
  await page.locator('.build.a .slot').nth(0).locator('.cfg').click(); await page.waitForTimeout(500);
  await page.locator('#item-menu .im-det').click(); await page.waitForTimeout(600);
  await shot(page, 'desktop-52b-item-settings-popover-details');
  console.log('ITEM MENU DETAILS', await page.locator('#item-menu').innerText());
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // effects popover (info) - the button only appears on hover for items without settings
  await page.locator('.build.a .slot').nth(3).hover(); await page.waitForTimeout(300);
  await page.locator('.build.a .slot').nth(3).locator('.cfg').click(); await page.waitForTimeout(700);
  await shot(page, 'desktop-54-item-effects-popover');
  console.log('ITEM MENU 3', await page.locator('#item-menu').innerText());
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // click filled slot
  await page.locator('.build.a .slot').nth(1).click({ position: { x: 20, y: 20 } }); await page.waitForTimeout(700);
  await shot(page, 'desktop-55-filled-slot-clicked');
  console.log('picker visible after filled click?', await page.locator('#picker').isVisible(), await page.locator('#picker-for').innerText().catch(() => ''));
  console.log('picker foot', await page.locator('#item-foot').innerText().catch(() => ''));
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  console.log('picker visible after Esc?', await page.locator('#picker').isVisible());
  // drag reorder slot 1 -> slot 4
  console.log('before drag', await slotsOf(page, 'a'));
  console.log('draggable attr', await page.locator('.build.a .slot').first().getAttribute('draggable'));
  const a = await page.locator('.build.a .slot').nth(0).boundingBox(); const d = await page.locator('.build.a .slot').nth(3).boundingBox();
  await page.mouse.move(a.x + 30, a.y + 30); await page.mouse.down(); await page.mouse.move(a.x + 60, a.y + 35, { steps: 4 }); await page.mouse.move(d.x + 30, d.y + 30, { steps: 12 });
  await page.waitForTimeout(300); await shot(page, 'desktop-56-slot-dragging');
  await page.mouse.up(); await page.waitForTimeout(600);
  console.log('after drag', await slotsOf(page, 'a'));
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // drag from A to B empty slot
  const e = await page.locator('.build.b .slot.empty').first().boundingBox();
  const a2 = await page.locator('.build.a .slot').nth(0).boundingBox();
  await page.mouse.move(a2.x + 30, a2.y + 30); await page.mouse.down(); await page.mouse.move(a2.x + 60, a2.y + 35, { steps: 4 }); await page.mouse.move(e.x + 30, e.y + 30, { steps: 15 }); await page.mouse.up(); await page.waitForTimeout(600);
  console.log('after cross drag A', await slotsOf(page, 'a'), 'B', await slotsOf(page, 'b'));
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // keyboard: focus slot, Delete
  await page.locator('.build.a .slot').nth(1).focus(); await page.keyboard.press('Delete'); await page.waitForTimeout(400);
  console.log('after Delete key', await slotsOf(page, 'a'));
  await page.locator('.build.a .slot').nth(1).focus(); await page.keyboard.press('Backspace'); await page.waitForTimeout(400);
  console.log('after Backspace key', await slotsOf(page, 'a'));
  await page.keyboard.press('Escape');
  // remove via x
  const s = page.locator('.build.a .slot:not(.empty)').first(); await s.hover(); await page.waitForTimeout(300);
  await shot(page, 'desktop-57-slot-hover-remove-x', { clip: { x: 0, y: 540, width: 760, height: 180 } });
  await s.locator('.rm').click(); await page.waitForTimeout(500);
  console.log('after rm click', await slotsOf(page, 'a'));
  // Clear
  await page.keyboard.press('Escape');
  await page.locator('#clear-a').click(); await page.waitForTimeout(600);
  console.log('after clear', await slotsOf(page, 'a'));
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await shot(page, 'desktop-58-build-a-empty');
  await text(page, '.hero', 800);
  // undo? ctrl+z
  await page.keyboard.press('Control+z'); await page.waitForTimeout(500);
  console.log('after ctrl+z', await slotsOf(page, 'a'));
  await browser.close();
})();
