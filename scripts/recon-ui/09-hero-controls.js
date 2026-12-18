// Step 7: hero controls - fight mode, crit mode, damage mode (raw / dummy / enemy champion), combo editor, level, ranks, auto-build, tour walk.
const { open, shot, outline, text } = require('./lib');
const hero = async page => console.log('HERO:', (await page.locator('.totals').innerText()).replace(/\n+/g, ' | ').slice(0, 300), '||', (await page.locator('.hero-side').innerText()).replace(/\n+/g, ' '));
(async () => {
  const { browser, page } = await open('desktop');
  await page.locator('.in-hint-x').click({ timeout: 2000 }).catch(() => {});
  // Fight mode
  await page.locator('#mode-seg button').nth(1).click(); await page.waitForTimeout(700);
  await shot(page, 'desktop-31-fight-mode');
  await hero(page);
  console.log('combo area:', await page.locator('#combo').innerText());
  // open fight menu
  const fm = await page.evaluate(() => [...document.querySelectorAll('#combo button')].map(b => b.id + '.' + b.className + ' ' + (b.getAttribute('aria-label') || b.title || b.innerText.slice(0, 30))));
  console.log(fm);
  await page.locator('#combo-btn').click().catch(() => {}); await page.waitForTimeout(600);
  await shot(page, 'desktop-32-fight-menu-open');
  console.log('FIGHT MENU', await page.locator('#fight-menu').innerText().catch(() => 'n/a'));
  console.log(await page.evaluate(() => document.querySelector('#fight-menu').outerHTML.replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>').replace(/style="[^"]*"/g, '').slice(0, 2500)));
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.locator('#mode-seg button').nth(0).click(); await page.waitForTimeout(400);
  // combo editor: My order + presets
  await page.locator('#combo-btn').click(); await page.waitForTimeout(500);
  await page.locator('#combo-menu').getByText('Presets').click(); await page.waitForTimeout(400);
  await shot(page, 'desktop-33-combo-presets');
  console.log('COMBO MENU', (await page.locator('#combo-menu').innerText()).replace(/\n+/g, ' | '));
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.locator('#combo-btn').click().catch(() => {}); await page.waitForTimeout(300);
  await page.locator('#combo-menu').getByText('+ Q').click().catch(e => console.log('no +Q', e.message.slice(0, 80))); await page.waitForTimeout(400);
  await shot(page, 'desktop-34-combo-my-order-added');
  console.log('COMBO MENU after +Q', (await page.locator('#combo-menu').innerText()).replace(/\n+/g, ' | '));
  console.log('step html', await page.evaluate(() => { const s = document.querySelector('#combo-menu [draggable], #combo-menu .step, #combo-menu li'); return s ? s.outerHTML.replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>').slice(0, 700) : 'none'; }));
  await page.locator('#combo-menu').getByText('Reset').click().catch(() => {}); await page.waitForTimeout(300);
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  // crits
  await page.locator('#crit-seg button').nth(2).click(); await page.waitForTimeout(400); await hero(page);
  await page.locator('#crit-seg button').nth(0).click(); await page.waitForTimeout(300);
  // damage: raw
  await page.locator('#tseg button').nth(0).click(); await page.waitForTimeout(600);
  await shot(page, 'desktop-35-damage-raw-output'); await hero(page);
  console.log('tabs:', (await page.locator('nav.tabs').innerText()).replace(/\n+/g, ' | '));
  await page.keyboard.press('2'); await page.waitForTimeout(500);
  await shot(page, 'desktop-36-target-tab-raw-output');
  await text(page, 'section.pane:not([hidden])', 800);
  // damage: enemy champion
  await page.locator('#tseg button').nth(2).click(); await page.waitForTimeout(900);
  await shot(page, 'desktop-37-damage-enemy-champion'); await hero(page);
  console.log('tabs:', (await page.locator('nav.tabs').innerText()).replace(/\n+/g, ' | '));
  await page.keyboard.press('2'); await page.waitForTimeout(600);
  await shot(page, 'desktop-38-target-tab-enemy-champion');
  await text(page, 'section.pane:not([hidden])', 2500);
  await outline(page, 'section.pane:not([hidden])', 6, 70);
  await browser.close();
})();
