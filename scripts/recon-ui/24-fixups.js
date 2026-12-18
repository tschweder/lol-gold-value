// Step 20: fix-ups - capture the fight editor properly (its button is #fight-btn), read all tour steps, measure welcome modal, contrast ratios.
const { open, shot } = require('./lib');
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return ((x + 0.05) / (y + 0.05)).toFixed(2); };
(async () => {
  const { browser, page } = await open('desktop');
  await page.locator('.in-hint-x').click({ timeout: 2000 }).catch(() => {});
  await page.locator('#mode-seg button').nth(1).click(); await page.waitForTimeout(500);
  await page.locator('#fight-btn').click(); await page.waitForTimeout(600);
  console.log('fight menu rect', await page.evaluate(() => { const r = document.querySelector('#fight-menu').getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); }));
  await shot(page, 'desktop-32-fight-menu-open');
  await page.keyboard.press('Escape'); await page.locator('#mode-seg button').nth(0).click(); await page.waitForTimeout(300);
  await page.locator('#intro-btn').click(); await page.waitForTimeout(700);
  console.log('welcome modal rect', await page.evaluate(() => { const els = [...document.querySelectorAll('.intro, [class*=intro]')].filter(e => e.getBoundingClientRect().width > 300 && e.getBoundingClientRect().width < 1400); return els.map(e => e.className + ' ' + [e.getBoundingClientRect().width, e.getBoundingClientRect().height].map(Math.round).join('x')); }));
  await page.keyboard.press('Enter'); await page.waitForTimeout(700);
  for (let i = 1; i <= 6; i++) { const t = await page.evaluate(() => { const e = document.querySelector('.intro.tour, .tour'); return e && e.getBoundingClientRect().width > 0 ? e.innerText.replace(/\n+/g, ' | ') : null; }); console.log('TOUR', i, t); if (!t) break; if (i === 5) await shot(page, 'desktop-83-tour-step-5'); await page.keyboard.press('Enter'); await page.waitForTimeout(700); }
  await browser.close();
  console.log('reference contrast: faint on bg', cr('#6f948d', '#0c2524'), '| dim on bg', cr('#a3beb7', '#0c2524'), '| text on bg', cr('#ece7d8', '#0c2524'), '| ink on yellow', cr('#141714', '#eef035'), '| ink on pink', cr('#141714', '#ff7fb2'), '| rule on bg', cr('#25504d', '#0c2524'));
  console.log('proposed contrast: text', cr('#ede8da', '#0b2226'), '| dim', cr('#a6bec0', '#0b2226'), '| faint', cr('#7c9aa0', '#0b2226'), '| gold', cr('#f2c94c', '#0b2226'), '| passive', cr('#8fd3c1', '#0b2226'), '| over', cr('#7fd18b', '#0b2226'), '| under', cr('#f08a5d', '#0b2226'), '| ink on gold', cr('#14181a', '#f2c94c'), '| ink on text', cr('#14181a', '#ede8da'), '| faint on well', cr('#7c9aa0', '#071a1d'), '| over vs under', cr('#7fd18b', '#f08a5d'));
})();
