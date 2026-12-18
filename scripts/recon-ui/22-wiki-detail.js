// Step 18c: wiki table detail - what the dotted-underlined "Amount" cell reveals on hover, and what sorting does.
const { chromium } = require('playwright');
const OUT = 'docs/research/screens';
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto('https://wiki.leagueoflegends.com/en-us/Gold_efficiency', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(3500);
  const d = await page.evaluate(() => { const t = [...document.querySelectorAll('table.wikitable')].filter(t => t.getBoundingClientRect().width > 0).sort((a, b) => b.rows.length - a.rows.length)[0]; t.id = 'bigtable'; const c = t.rows[1].cells[2]; const inner = c.querySelector('[title]'); return { cellHtml: c.innerHTML.slice(0, 400), title: inner ? inner.getAttribute('title').slice(0, 300) : null, itemCellHtml: t.rows[1].cells[0].innerHTML.replace(/src="[^"]*"/g, 'src').slice(0, 300), thSticky: getComputedStyle(t.querySelector('th')).position, headBg: getComputedStyle(t.querySelector('th')).backgroundColor, linkColor: getComputedStyle(t.querySelector('a')).color, costColor: getComputedStyle(t.rows[1].cells[1].querySelector('span') || t.rows[1].cells[1]).color, rowH: Math.round(t.rows[1].getBoundingClientRect().height), intro: [...document.querySelectorAll('#mw-content-text p')].slice(0, 30).map(p => p.innerText.trim()).filter(x => /table|efficien/i.test(x)).slice(0, 6).map(x => x.slice(0, 260)) }; });
  console.log(JSON.stringify(d, null, 1));
  await page.locator('#bigtable').scrollIntoViewIfNeeded();
  await page.locator('#bigtable tr').nth(3).locator('td').nth(2).hover(); await page.waitForTimeout(900);
  await page.screenshot({ path: OUT + '/wiki-06-amount-hover-desktop.png' });
  await page.locator('#bigtable th').nth(2).click(); await page.waitForTimeout(500); await page.locator('#bigtable th').nth(2).click(); await page.waitForTimeout(700);
  console.log('after sort desc, first rows:', await page.evaluate(() => [...document.querySelector('#bigtable').rows].slice(1, 7).map(r => r.cells[0].innerText.trim() + ' ' + r.cells[2].innerText.trim())));
  await page.evaluate(() => document.querySelector('#bigtable').scrollIntoView()); await page.evaluate(() => scrollBy(0, -70)); await page.waitForTimeout(400);
  await page.screenshot({ path: OUT + '/wiki-07-sorted-by-efficiency-desktop.png' });
  await browser.close();
})();
