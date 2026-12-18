// Recon step 1: load landing page, dump visible text + structural outline, take first screenshots.
const { chromium, devices } = require('playwright');
const path = require('path');
const OUT = 'docs/research/screens';
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const reqs = [];
  page.on('request', r => reqs.push(r.method() + ' ' + r.resourceType() + ' ' + r.url()));
  page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE ERR', m.text().slice(0, 200)); });
  const resp = await page.goto('https://itemize.lol/', { waitUntil: 'networkidle', timeout: 60000 });
  console.log('status', resp.status(), 'url', page.url(), 'title', await page.title());
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.join(OUT, 'desktop-01-landing.png') });
  await page.screenshot({ path: path.join(OUT, 'desktop-01-landing-fullpage.png'), fullPage: true });
  const info = await page.evaluate(() => {
    const txt = document.body.innerText;
    const outline = [];
    const walk = (el, d) => {
      if (d > 6) return;
      for (const c of el.children) {
        const r = c.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) continue;
        outline.push('  '.repeat(d) + c.tagName.toLowerCase() + (c.id ? '#' + c.id : '') + (c.className && typeof c.className === 'string' ? '.' + c.className.split(/\s+/).slice(0, 3).join('.') : '') + ` [${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}]` + (c.children.length === 0 ? ' "' + (c.textContent || '').trim().slice(0, 40) + '"' : ''));
        walk(c, d + 1);
      }
    };
    walk(document.body, 0);
    return { txt: txt.slice(0, 6000), outline: outline.slice(0, 400), scrollH: document.documentElement.scrollHeight };
  });
  console.log('scrollHeight', info.scrollH);
  console.log('--- TEXT ---\n' + info.txt);
  console.log('--- OUTLINE ---\n' + info.outline.join('\n'));
  console.log('--- REQUESTS ---\n' + [...new Set(reqs.map(r => r.replace(/\?.*$/, '')))].slice(0, 80).join('\n'));
  console.log('total requests', reqs.length);
  await browser.close();
})();
