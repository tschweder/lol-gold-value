// Recon: how do stat sites present a single game's per-player analysis?
// Run: NODE_PATH=<playwright> node opgg-recon.cjs <url> <outPrefix> [clickSelector ...]
// (see ../recon-ui/run.sh for the NODE_PATH that resolves playwright; no browsers installed here)
// Loads <url>, screenshots, dumps visible text; then for each clickSelector clicks the first match,
// waits, screenshots again and dumps text. Output screenshots go to ./screens/.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const [url, prefix, ...clicks] = process.argv.slice(2);
const OUT = path.join(__dirname, 'screens');
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36',
    locale: 'en-US',
  });
  const page = await ctx.newPage();
  const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(e => ({ status: () => 'ERR ' + e.message }));
  await page.waitForTimeout(6000);
  console.log('status', resp.status(), 'url', page.url(), 'title', await page.title());
  // dismiss common cookie banners
  for (const s of ['button:has-text("Accept")', 'button:has-text("AGREE")', 'button:has-text("I agree")', 'button:has-text("Consent")']) {
    await page.locator(s).first().click({ timeout: 1500 }).catch(() => {});
  }
  await page.screenshot({ path: path.join(OUT, `${prefix}-0.png`) });
  console.log('--- TEXT 0 ---\n' + (await page.evaluate(() => document.body.innerText)).slice(0, 5000));
  let i = 1;
  for (const sel of clicks) {
    try {
      await page.locator(sel).filter({ visible: true }).first().scrollIntoViewIfNeeded({ timeout: 5000 });
      await page.locator(sel).filter({ visible: true }).first().click({ timeout: 8000 });
      await page.waitForTimeout(3500);
      await page.screenshot({ path: path.join(OUT, `${prefix}-${i}.png`), fullPage: false });
      const box = await page.locator(sel).filter({ visible: true }).first().boundingBox().catch(() => null);
      if (box) {
        await page.screenshot({ path: path.join(OUT, `${prefix}-${i}-region.png`), clip: { x: 0, y: Math.max(0, box.y - 50), width: 1440, height: 1000 } }).catch(() => {});
      }
      console.log(`--- CLICK ${i}: ${sel} ---`);
      console.log((await page.evaluate(() => document.body.innerText)).slice(0, 9000));
    } catch (e) {
      console.log(`--- CLICK ${i}: ${sel} FAILED: ${e.message.split('\n')[0]}`);
    }
    i++;
  }
  await browser.close();
})();
