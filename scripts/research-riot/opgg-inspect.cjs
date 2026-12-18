// Inspect op.gg's match list DOM: list buttons (text / aria-label / class) below the
// "Recent games"-style list so we can find the per-game "expand details" control.
// Run: NODE_PATH=<playwright> node opgg-inspect.cjs <url>
const { chromium } = require('playwright');
(async () => {
  const [url] = process.argv.slice(2);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en-US',
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36' });
  const page = await ctx.newPage();
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(7000);
  await page.mouse.wheel(0, 1500);
  await page.waitForTimeout(2000);
  const info = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('button, [role="button"], a[href*="matches"]').forEach((b, i) => {
      const r = b.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) return;
      out.push(`${i} <${b.tagName.toLowerCase()}> y=${Math.round(r.y + window.scrollY)} x=${Math.round(r.x)} ${r.width|0}x${r.height|0} text="${(b.innerText || '').trim().slice(0, 30).replace(/\n/g, ' ')}" aria="${b.getAttribute('aria-label') || ''}" href="${b.getAttribute('href') || ''}" class="${(b.className && b.className.baseVal === undefined ? b.className : '').toString().slice(0, 60)}"`);
    });
    return out;
  });
  console.log(info.filter(l => /y=(1[0-9]{3}|[2-9][0-9]{3})/.test(l)).slice(0, 120).join('\n'));
  await browser.close();
})();
