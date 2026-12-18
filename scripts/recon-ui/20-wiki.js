// Step 18: baseline - how the LoL wiki presents its Gold efficiency page (screenshots + structural notes only).
const { chromium, devices } = require('playwright');
const OUT = 'docs/research/screens';
const URL = 'https://wiki.leagueoflegends.com/en-us/Gold_efficiency';
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const resp = await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(3500);
  console.log('status', resp.status(), 'title', await page.title());
  await page.screenshot({ path: OUT + '/wiki-01-gold-efficiency-top-desktop.png' });
  const info = await page.evaluate(() => {
    const heads = [...document.querySelectorAll('h1,h2,h3')].map(h => h.tagName + ' ' + h.innerText.trim().slice(0, 70) + ' @y' + Math.round(h.getBoundingClientRect().top + scrollY));
    const tables = [...document.querySelectorAll('table')].map(t => { const r = t.getBoundingClientRect(); const cs = getComputedStyle(t); const th = [...t.querySelectorAll('tr:first-child th, thead th')].map(x => x.innerText.trim().slice(0, 30)); const td = t.querySelector('tbody td, td'); const tcs = td ? getComputedStyle(td) : null;
      return { cls: t.className, rows: t.rows.length, w: Math.round(r.width), h: Math.round(r.height), y: Math.round(r.top + scrollY), th: th.slice(0, 14), sortable: /sortable/.test(t.className), stickyHead: t.querySelector('th') ? getComputedStyle(t.querySelector('th')).position : '', font: cs.fontSize + ' ' + cs.fontFamily.split(',')[0], cell: tcs ? tcs.fontSize + ' pad ' + tcs.padding + ' border ' + tcs.borderBottomWidth + ' ' + tcs.borderBottomColor + ' color ' + tcs.color + ' bg ' + tcs.backgroundColor : '', firstRow: t.rows[1] ? t.rows[1].innerText.replace(/\s+/g, ' ').slice(0, 160) : '' }; });
    const b = getComputedStyle(document.body);
    return { docH: document.documentElement.scrollHeight, heads, tables, body: { bg: b.backgroundColor, color: b.color, font: b.fontSize + ' ' + b.fontFamily.split(',')[0] }, content: (() => { const c = document.querySelector('#mw-content-text, .mw-parser-output'); const r = c.getBoundingClientRect(); const cs = getComputedStyle(c); return { w: Math.round(r.width), x: Math.round(r.x), font: cs.fontSize, lh: cs.lineHeight, color: cs.color }; })(), tabbers: document.querySelectorAll('.tabber, .tabbertab, .wds-tabber').length, collapsibles: document.querySelectorAll('.mw-collapsible').length, inputs: document.querySelectorAll('#mw-content-text input, #mw-content-text select').length };
  });
  const vis = info.tables.filter(t => t.w > 0).sort((a, b) => b.rows - a.rows);
  console.log('docH', info.docH, 'tables total', info.tables.length, 'visible', vis.length, 'body', JSON.stringify(info.body), 'content', JSON.stringify(info.content), 'tabbers', info.tabbers, 'collapsibles', info.collapsibles, 'inputs', info.inputs);
  console.log(info.heads.slice(0, 9).join('\n'));
  for (const t of vis.slice(0, 4)) console.log(JSON.stringify(t));
  // screenshot the biggest table
  const big = vis[0];
  if (big) { await page.evaluate(y => scrollTo(0, y - 80), big.y); await page.waitForTimeout(800); await page.screenshot({ path: OUT + '/wiki-02-gold-efficiency-table-desktop.png' }); await page.evaluate(y => scrollTo(0, y + 1400), big.y); await page.waitForTimeout(600); await page.screenshot({ path: OUT + '/wiki-03-gold-efficiency-table-midscroll-desktop.png' }); }
  // try sorting on a sortable header
  const sh = page.locator('table.sortable th').nth(3);
  if (await sh.count()) { await sh.scrollIntoViewIfNeeded(); await sh.click().catch(() => {}); await page.waitForTimeout(500); console.log('sorted header class', await sh.getAttribute('class')); }
  await ctx.close();
  const m = await browser.newContext({ ...devices['iPhone 14'] });
  const mp = await m.newPage(); await mp.goto(URL, { waitUntil: 'domcontentloaded' }); await mp.waitForTimeout(4000);
  console.log('mobile title', await mp.title(), 'tables', await mp.evaluate(() => document.querySelectorAll('table').length), 'text', (await mp.evaluate(() => document.body.innerText.slice(0, 200))).replace(/\n+/g, ' | '));
  await mp.screenshot({ path: OUT + '/wiki-04-gold-efficiency-top-mobile.png' });
  const my = await mp.evaluate(() => { const ts = [...document.querySelectorAll('table')].filter(t => t.getBoundingClientRect().width > 0).sort((a, b) => b.rows.length - a.rows.length); const t = ts[0]; if (!t) return null; const r = t.getBoundingClientRect(); return { y: Math.round(r.top + scrollY), w: Math.round(r.width), vw: innerWidth, docW: document.documentElement.scrollWidth, parentOverflow: getComputedStyle(t.parentElement).overflowX, font: getComputedStyle(t).fontSize }; });
  console.log('mobile table', my);
  if (my) { await mp.evaluate(y => scrollTo(0, y - 60), my.y); await mp.waitForTimeout(600); await mp.screenshot({ path: OUT + '/wiki-05-gold-efficiency-table-mobile.png' }); }
  await browser.close();
})();
