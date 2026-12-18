// Expand the first op.gg game, hover the damage cell and an item icon of the highlighted player,
// and capture any tooltip text (does op.gg break damage down by type or by item?).
// Run: NODE_PATH=<playwright> node opgg-hover.cjs <summoner-url>
const { chromium } = require('playwright');
const path = require('path');
const OUT = path.join(__dirname, 'screens');
(async () => {
  const [url] = process.argv.slice(2);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1200 }, locale: 'en-US',
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36' });
  const page = await ctx.newPage();
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(7000);
  await page.locator('button:has-text("Show More Detail Games")').filter({ visible: true }).first().click();
  await page.waitForTimeout(3000);
  const table = page.locator('table').filter({ hasText: 'OP Score' }).filter({ visible: true }).first();
  const rows = table.locator('tbody tr');
  console.log('rows', await rows.count());
  const row = rows.nth(2);
  const cells = row.locator('td');
  const n = await cells.count();
  console.log('cells', n);
  const tooltip = async (label) => {
    await page.waitForTimeout(1200);
    const tips = await page.evaluate(() => Array.from(document.querySelectorAll('[role="tooltip"], [data-radix-popper-content-wrapper], .tooltip, [class*="tooltip"]'))
      .filter(e => e.getBoundingClientRect().width > 0).map(e => e.innerText.trim()).filter(Boolean));
    console.log(`--- ${label} tooltips:`, JSON.stringify(tips).slice(0, 1500));
  };
  for (let i = 0; i < n; i++) {
    const t = (await cells.nth(i).innerText()).replace(/\s+/g, ' ').slice(0, 60);
    console.log('cell', i, t);
  }
  // damage cell = the one containing two numbers with commas, e.g. "13,660 15,000"
  for (let i = 0; i < n; i++) {
    const t = await cells.nth(i).innerText();
    if (/\d{1,3},\d{3}\s+\d{1,3},\d{3}/.test(t)) {
      const bars = cells.nth(i).locator('div');
      await cells.nth(i).hover();
      await tooltip('damage cell');
      const bc = await bars.count();
      for (let b = 0; b < Math.min(bc, 6); b++) {
        await bars.nth(b).hover({ timeout: 2000 }).catch(() => {});
        await tooltip('damage cell div ' + b);
      }
      await page.screenshot({ path: path.join(OUT, 'opgg-hover-damage.png'), clip: await cells.nth(i).boundingBox().then(bx => ({ x: Math.max(0, bx.x - 200), y: Math.max(0, bx.y - 200), width: 700, height: 450 })) });
    }
  }
  const imgs = cells.nth(n - 1).locator('img');
  if (await imgs.count()) {
    await imgs.nth(0).hover();
    await tooltip('first item icon');
    await page.screenshot({ path: path.join(OUT, 'opgg-hover-item.png'), clip: await imgs.nth(0).boundingBox().then(bx => ({ x: Math.max(0, bx.x - 400), y: Math.max(0, bx.y - 350), width: 700, height: 500 })) });
  }
  await browser.close();
})();
