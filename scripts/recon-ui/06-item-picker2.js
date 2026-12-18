// Step 4c: item picker interactions - hover details, chips, search (nickname/stat), shop sources, pick, replace, remove.
const { open, shot, outline, text } = require('./lib');
(async () => {
  const { browser, page } = await open('desktop');
  await page.locator('.in-hint-x').click({ timeout: 2000 }).catch(() => {});
  await page.locator('.build.a .slot.empty').first().click();
  await page.waitForTimeout(700);
  // hover an item
  const ie = page.locator('#picker button.pi[aria-label^="Infinity Edge"]');
  await ie.hover(); await page.waitForTimeout(600);
  await shot(page, 'desktop-41-item-picker-hover-detail');
  const foot = await page.evaluate(() => {
    const p = document.querySelector('#picker');
    const last = p.lastElementChild; 
    return { kids: [...p.children].map(c => c.tagName + '.' + c.className + '#' + c.id + ' ' + Math.round(c.getBoundingClientRect().height)), lastTxt: last.innerText, lastHtml: last.outerHTML.replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>').slice(0, 2500),
      floating: [...document.querySelectorAll('.tip, .tooltip, [role=tooltip], .pop, .card')].filter(e => e.getBoundingClientRect().width > 0).map(e => e.className + ': ' + e.innerText.slice(0, 300)) };
  });
  console.log(JSON.stringify(foot, null, 1));
  // hover an item with a passive (Kraken Slayer)
  await page.locator('#picker button.pi[aria-label^="Kraken Slayer"]').hover(); await page.waitForTimeout(500);
  await text(page, '#picker > :last-child', 1200);
  // All role
  await page.locator('#item-roles button.role', { hasText: 'All' }).click(); await page.waitForTimeout(500);
  await shot(page, 'desktop-42-item-picker-role-all');
  console.log('ALL tiles', await page.locator('#item-grid button.pi').count(), 'groups', await page.locator('#item-grid .grp').allInnerTexts());
  console.log('grid scroll', await page.evaluate(() => { const g = document.querySelector('#item-grid'); return { sh: g.scrollHeight, ch: g.clientHeight, of: getComputedStyle(g).overflowY }; }));
  // chip filter
  await page.locator('#item-chips .chip', { hasText: 'Anti-heal' }).click(); await page.waitForTimeout(500);
  await shot(page, 'desktop-43-item-picker-chip-antiheal');
  console.log('antiheal tiles', await page.locator('#item-grid button.pi').evaluateAll(els => els.map(e => e.getAttribute('aria-label'))));
  console.log('item-read', await page.locator('#item-read').innerText());
  // multi chip?
  await page.locator('#item-chips .chip', { hasText: 'Ability power' }).click(); await page.waitForTimeout(400);
  console.log('antiheal+AP tiles', await page.locator('#item-grid button.pi').evaluateAll(els => els.map(e => e.getAttribute('aria-label'))));
  console.log('pressed chips', await page.locator('#item-chips .chip[aria-pressed=true]').allInnerTexts());
  await page.locator('#item-chips .chip', { hasText: 'Ability power' }).click();
  await page.locator('#item-chips .chip[aria-pressed=true]').first().click().catch(() => {});
  // search nickname
  await page.locator('#item-q').fill('bork'); await page.waitForTimeout(500);
  await shot(page, 'desktop-44-item-picker-search-nickname');
  console.log('bork ->', await page.locator('#item-grid button.pi').evaluateAll(els => els.map(e => e.getAttribute('aria-label'))), '| read:', await page.locator('#item-read').innerText());
  await page.locator('#item-q').fill('lethality'); await page.waitForTimeout(500);
  await shot(page, 'desktop-45-item-picker-search-stat');
  console.log('lethality ->', (await page.locator('#item-grid button.pi').count()), '| read:', await page.locator('#item-read').innerText(), '| groups', await page.locator('#item-grid .grp').allInnerTexts());
  await page.locator('#item-q').fill('qqqzz'); await page.waitForTimeout(500);
  await shot(page, 'desktop-46-item-picker-search-empty');
  console.log('empty ->', await page.locator('#item-grid').innerText(), '| read:', await page.locator('#item-read').innerText());
  await page.locator('#item-q').fill('');
  // shop ARAM
  await page.locator('#shop .chip', { hasText: 'ARAM' }).click(); await page.waitForTimeout(600);
  console.log('with ARAM tiles', await page.locator('#item-grid button.pi').count(), 'groups', await page.locator('#item-grid .grp').allInnerTexts(), 'shop-now:', await page.locator('#shop-now').innerText());
  await shot(page, 'desktop-47-item-picker-shop-aram');
  await page.locator('#shop .chip', { hasText: 'ARAM' }).click(); await page.waitForTimeout(300);
  // already-owned item state in picker?
  const owned = await page.evaluate(() => [...document.querySelectorAll('#item-grid button.pi')].filter(b => b.className !== 'pi' || b.disabled).slice(0, 10).map(b => b.className + (b.disabled ? ' [disabled]' : '') + ' ' + b.getAttribute('aria-label') + ' title=' + b.title));
  console.log('non-plain tiles', owned);
  // pick Infinity Edge
  await page.locator('#item-q').fill('infinity'); await page.waitForTimeout(400);
  await page.keyboard.press('Enter'); await page.waitForTimeout(900);
  await shot(page, 'desktop-48-after-add-item');
  console.log('picker hidden?', await page.locator('#picker').isHidden(), 'picker-for', await page.locator('#picker-for').innerText().catch(() => ''));
  console.log('slots A', await page.locator('.build.a .slot').evaluateAll(els => els.map(e => e.getAttribute('aria-label') + ' [' + e.className + ']')));
  console.log('gold', await page.locator('.build.a .b-gold').innerText(), 'hint', await page.locator('#items-hint').innerText());
  console.log('URL', page.url());
  await browser.close();
})();
