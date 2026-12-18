// Step 12: tokens round 2 - overlays (menu, modal, tooltip, picker), chips, focus ring, hover, fluid type scale across viewports, motion.
const { open, shot } = require('./lib');
const { chromium } = require('playwright');
const P = `(sel, pseudo) => { const e = typeof sel === 'string' ? document.querySelector(sel) : sel; if (!e) return 'MISSING'; const cs = getComputedStyle(e, pseudo || null); const r = e.getBoundingClientRect();
  return [Math.round(r.width) + 'x' + Math.round(r.height), 'font ' + cs.fontFamily.split(',')[0].replace(/"/g,'') + ' ' + cs.fontSize + ' w' + cs.fontWeight, 'color ' + cs.color, 'bg ' + (cs.backgroundImage !== 'none' ? cs.backgroundImage.slice(0, 140) : cs.backgroundColor), 'border ' + cs.borderTopWidth + ' ' + cs.borderTopStyle + ' ' + cs.borderTopColor, 'radius ' + cs.borderTopLeftRadius, 'pad ' + cs.padding, 'shadow ' + cs.boxShadow, 'outline ' + cs.outlineWidth + ' ' + cs.outlineStyle + ' ' + cs.outlineColor + ' off ' + cs.outlineOffset, 'transition ' + cs.transition.slice(0, 120), cs.backdropFilter !== 'none' ? 'backdrop ' + cs.backdropFilter : '', cs.animationName !== 'none' ? 'anim ' + cs.animationName + ' ' + cs.animationDuration : ''].filter(Boolean).join(' ; '); }`;
(async () => {
  const { browser, page } = await open('desktop');
  await page.locator('.in-hint-x').click({ timeout: 2000 }).catch(() => {});
  const p = (label, sel) => page.evaluate(`(${P})(${JSON.stringify(sel)})`).then(v => console.log(label.padEnd(20), v));
  // champion modal
  await page.keyboard.press('c'); await page.waitForTimeout(600);
  console.log('--- champion modal');
  await p('veil', '.veil'); await p('cm', '.cm'); await p('cm title', '#cm-title'); await p('search', '#champ-q'); await p('esc', '#champ-x'); await p('chip on', '#champ-chips .chip[aria-pressed=true]'); await p('chip off', '#champ-chips .chip[aria-pressed=false]'); await p('tile', '.cm .ct'); await p('tile img', '.cm .ct .ci'); await p('grid', '#champ-grid');
  console.log('grid cols', await page.evaluate(() => { const g = getComputedStyle(document.querySelector('#champ-grid')); return g.gridTemplateColumns + ' gap ' + g.gap + ' maxH ' + g.maxHeight + ' of ' + g.overflowY; }));
  await page.locator('.cm .ct').nth(5).hover(); await page.waitForTimeout(250);
  console.log('tile hover', await page.evaluate(`(${P})(document.querySelectorAll('.cm .ct')[5])`), '|| img', await page.evaluate(`(${P})(document.querySelectorAll('.cm .ct .ci')[5])`));
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.waitForTimeout(200);
  console.log('focused', await page.evaluate(() => document.activeElement.className + ' ' + document.activeElement.textContent.slice(0, 20)), await page.evaluate(`(${P})(document.activeElement)`));
  await shot(page, 'desktop-25-champion-picker-keyboard-focus');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // item picker
  await page.locator('.build.a .slot.empty').first().click(); await page.waitForTimeout(600);
  console.log('--- item picker');
  await p('picker', '#picker'); await p('picker-ctl', '.picker-ctl'); await p('role tab on', '#item-roles .role[aria-selected=true]'); await p('role tab off', '#item-roles .role[aria-selected=false]'); await p('grp head', '#item-grid .grp'); await p('pi tile', '#item-grid .pi'); await p('foot', '#item-foot'); await p('slot sel', '.build.a .slot.sel');
  console.log('grid', await page.evaluate(() => { const g = getComputedStyle(document.querySelector('#item-grid')); return g.display + ' cols ' + g.gridTemplateColumns.slice(0, 80) + ' gap ' + g.gap; }));
  await page.locator('#item-grid .pi').nth(3).hover(); await page.waitForTimeout(400);
  console.log('pi hover', await page.evaluate(`(${P})(document.querySelectorAll('#item-grid .pi')[3])`));
  console.log('--- tooltip'); await p('tip', '#tip'); await p('tip name', '#tip .tn b'); await p('tip gold', '#tip .gold'); await p('tip label', '#tip .tl'); await p('tip val', '#tip .tv'); await p('tip icon', '#tip .ti');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // menus
  await page.locator('#saved-link').click(); await page.waitForTimeout(400);
  console.log('--- menu'); await p('saved menu', '#saved-menu'); await p('btn primary', '#saved-save');
  await page.keyboard.press('Escape');
  await page.locator('.build.a .slot .cfg').first().click(); await page.waitForTimeout(400);
  console.log('--- item menu'); await p('imenu', '#item-menu'); await p('stepper btn', '#item-menu .stp button'); await p('effect name', '#item-menu .ie-h b'); await p('effect type', '#item-menu .ie-t'); await p('effect num', '#item-menu .ie-n'); await p('effect raw', '#item-menu .ie-r'); await p('bar', '#item-menu .ka-bar'); await p('bar fill', '#item-menu .ka-bar i');
  await page.keyboard.press('Escape');
  // button hover + focus
  await page.locator('#share').hover(); await page.waitForTimeout(250); await p('share hover', '#share');
  await page.locator('#share').focus(); await page.waitForTimeout(250); await p('share focus', '#share');
  await page.keyboard.press('Tab'); await page.waitForTimeout(200); console.log('kb focus ring:', await page.evaluate(`(${P})(document.activeElement)`));
  await p('feedback fab', '.fb, #fb, [class*=fb-btn], .feedback');
  console.log('feedback el', await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Feedback'); const cs = getComputedStyle(b); return b.id + '.' + b.className + ' pos ' + cs.position + ' bg ' + cs.backgroundColor + ' color ' + cs.color + ' radius ' + cs.borderRadius + ' shadow ' + cs.boxShadow + ' font ' + cs.fontSize + ' w' + cs.fontWeight + ' pad ' + cs.padding; }));
  console.log('reduced-motion/prefers', await page.evaluate(() => ({ dark: matchMedia('(prefers-color-scheme: dark)').matches, light: matchMedia('(prefers-color-scheme: light)').matches })));
  await browser.close();
  // fluid scale + light scheme check
  const b2 = await chromium.launch();
  for (const [w, h, scheme] of [[1024, 768, 'dark'], [1280, 800, 'dark'], [1440, 900, 'dark'], [1920, 1080, 'dark'], [2560, 1440, 'dark'], [1440, 900, 'light']]) {
    const ctx = await b2.newContext({ viewport: { width: w, height: h }, colorScheme: scheme });
    const pg = await ctx.newPage(); await pg.goto('https://itemize.lol/', { waitUntil: 'networkidle' }); await pg.waitForTimeout(600);
    const r = await pg.evaluate(() => ({ html: getComputedStyle(document.documentElement).fontSize, body: getComputedStyle(document.body).fontSize, bodyBg: getComputedStyle(document.body).backgroundColor, text: getComputedStyle(document.body).color, heroNum: getComputedStyle(document.querySelector('.tot-n i')).fontSize, slot: Math.round(document.querySelector('.slot').getBoundingClientRect().width), headerH: Math.round(document.querySelector('header.bar').getBoundingClientRect().height), heroH: Math.round(document.querySelector('.hero').getBoundingClientRect().height), scrollH: document.documentElement.scrollHeight, scrollW: document.documentElement.scrollWidth, pad: getComputedStyle(document.querySelector('header.bar')).paddingLeft }));
    console.log(w + 'x' + h, scheme, JSON.stringify(r));
    if (w === 1920) await pg.screenshot({ path: 'docs/research/screens/desktop-b0-wide-1920.png' });
    if (w === 1024) await pg.screenshot({ path: 'docs/research/screens/desktop-b1-narrow-1024.png' });
    if (scheme === 'light') await pg.screenshot({ path: 'docs/research/screens/desktop-b2-prefers-light.png' });
    await ctx.close();
  }
  await b2.close();
})();
