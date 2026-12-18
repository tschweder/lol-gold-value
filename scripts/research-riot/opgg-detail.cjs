// Expand the first game on an op.gg summoner page and screenshot each detail tab as an element
// screenshot (the expanded detail container), dumping that container's innerText.
// Run: NODE_PATH=<playwright> node opgg-detail.cjs <summoner-url> <prefix>
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const OUT = path.join(__dirname, 'screens');
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const [url, prefix] = process.argv.slice(2);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1200 }, locale: 'en-US',
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36' });
  const page = await ctx.newPage();
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(7000);
  const vis = s => page.locator(s).filter({ visible: true }).first();
  await vis('button:has-text("Show More Detail Games")').click();
  await page.waitForTimeout(3000);
  // container = nearest ancestor of the "Team analysis" tab that also contains "Overview" and a table
  const tab = vis('button:text-is("Team analysis")');
  const container = tab.locator('xpath=ancestor::*[.//table][1]');
  const steps = [
    ['overview', 'button:text-is("Overview")', null],
    ['opscore', 'button:text-is("OP Score")', null],
    ['team-analysis', 'button:text-is("Team analysis")', null],
    ['build', 'button:text-is("Build")', null],
    ['etc', 'button:text-is("Etc.")', null],
    ['team-timeline', 'button:text-is("Team analysis")', 'button:text-is("Timeline")'],
  ];
  for (const [name, sel, sub] of steps) {
    try {
      await vis(sel).click({ timeout: 8000 });
      await page.waitForTimeout(2500);
      if (sub) { await vis(sub).click({ timeout: 8000 }); await page.waitForTimeout(2500); }
      const c = (await container.count()) ? container : page.locator('body');
      await c.screenshot({ path: path.join(OUT, `${prefix}-${name}.png`) });
      const txt = await c.innerText();
      console.log(`=== ${name} ===\n${txt.slice(0, 6000)}`);
    } catch (e) {
      console.log(`=== ${name} FAILED: ${e.message.split('\n')[0]}`);
    }
  }
  await browser.close();
})();
