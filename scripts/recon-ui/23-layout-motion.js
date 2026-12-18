// Step 19: page-scroll model, scroll containers, non-zero transitions/animations, icon sizes, z-index layers, ARIA roles summary.
const { open } = require('./lib');
(async () => {
  const { browser, page } = await open('desktop');
  await page.locator('.in-hint-x').click({ timeout: 2000 }).catch(() => {});
  const r = await page.evaluate(() => {
    const cs = s => getComputedStyle(document.querySelector(s));
    const app = cs('.app'), body = cs('body'), html = getComputedStyle(document.documentElement);
    const trans = {}, anims = {};
    for (const e of document.querySelectorAll('*')) { const c = getComputedStyle(e); if (c.transitionDuration && !/^0s(, 0s)*$/.test(c.transitionDuration)) { const k = c.transitionProperty + ' ' + c.transitionDuration + ' ' + c.transitionTimingFunction; (trans[k] = trans[k] || new Set()).add(e.tagName.toLowerCase() + '.' + (typeof e.className === 'string' ? e.className.split(' ')[0] : '')); } if (c.animationName !== 'none') (anims[c.animationName + ' ' + c.animationDuration] = anims[c.animationName + ' ' + c.animationDuration] || new Set()).add(e.className); }
    const roles = {}; for (const e of document.querySelectorAll('[role]')) roles[e.getAttribute('role')] = (roles[e.getAttribute('role')] || 0) + 1;
    const scrollers = [...document.querySelectorAll('*')].filter(e => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.getBoundingClientRect().height > 0).map(e => e.tagName.toLowerCase() + '.' + (typeof e.className === 'string' ? e.className : '') + '#' + e.id + ' ' + getComputedStyle(e).overflowY + ' ' + e.scrollHeight + '/' + e.clientHeight);
    return { app: { display: app.display, rows: app.gridTemplateRows, h: app.height, minH: app.minHeight, of: app.overflow }, body: { of: body.overflow, h: body.height }, htmlOf: html.overflow, main: (() => { const m = document.querySelector('main'); if (!m) return 'no <main>'; const c = getComputedStyle(m); return { of: c.overflowY, h: c.height, pad: c.padding, display: c.display, cols: c.gridTemplateColumns }; })(),
      setup: cs('.setup').gridTemplateColumns + ' gap ' + cs('.setup').gap, loadout: cs('#builds').gridTemplateColumns + ' gap ' + cs('#builds').gap, hero: cs('.hero').gridTemplateColumns + ' | areas ' + cs('.hero').gridTemplateAreas, totals: cs('.totals').gridTemplateColumns + ' gap ' + cs('.totals').gap, tabs: cs('nav.tabs').display + ' pos ' + cs('nav.tabs').position,
      header: cs('header.bar').position + ' ' + cs('header.bar').display + ' ' + cs('header.bar').gridTemplateColumns, trans: Object.fromEntries(Object.entries(trans).map(([k, v]) => [k, [...v].slice(0, 6).join(',')])), anims: Object.fromEntries(Object.entries(anims).map(([k, v]) => [k, [...v].slice(0, 4).join(',')])), roles, scrollers, selection: getComputedStyle(document.body, '::selection').backgroundColor, scrollbar: html.scrollbarColor + ' ' + html.scrollbarWidth, lang: document.documentElement.lang };
  });
  console.log(JSON.stringify(r, null, 1));
  // breakdown + more stats grid columns
  await page.keyboard.press('3'); await page.waitForTimeout(300);
  console.log('breakdown pane', await page.evaluate(() => { const p = document.querySelector('.pane-break'); const c = getComputedStyle(p); const row = getComputedStyle(p.querySelector('.row.line')); return { cols: c.gridTemplateColumns, gap: c.gap, of: c.overflowY, rowCols: row.gridTemplateColumns, rowBorder: row.borderBottom, rowPad: row.padding }; }));
  await page.keyboard.press('4'); await page.waitForTimeout(300);
  console.log('more pane', await page.evaluate(() => { const g = getComputedStyle(document.querySelector('.more-grid')); const row = getComputedStyle(document.querySelector('.more-grid .srow:not(.shead)')); const dim = document.querySelector('.more-grid .srow.same, .more-grid .srow.eq'); return { cols: g.gridTemplateColumns, gap: g.gap, rowCols: row.gridTemplateColumns, rowH: row.height, rowBorder: row.borderBottom, classes: [...new Set([...document.querySelectorAll('.more-grid .srow')].map(e => e.className))], statIcon: (() => { const i = document.querySelector('.more-grid .si'); const c = getComputedStyle(i); return c.width + 'x' + c.height; })() }; }));
  await page.keyboard.press('2'); await page.waitForTimeout(300);
  console.log('target pane', await page.evaluate(() => { const p = getComputedStyle(document.querySelector('.pane-target')); const thumb = getComputedStyle(document.querySelector('#t-hp-r'), '::-webkit-slider-thumb'); return { cols: p.gridTemplateColumns, gap: p.gap, thumb: thumb.width + ' ' + thumb.backgroundColor + ' ' + thumb.borderRadius, range: [document.querySelector('#t-hp-r').min, document.querySelector('#t-hp-r').max, document.querySelector('#t-hp-r').step], ar: [document.querySelector('#t-ar-r').min, document.querySelector('#t-ar-r').max, document.querySelector('#t-ar-r').step] }; }));
  await browser.close();
})();
