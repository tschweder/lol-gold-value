// Step 18b: wiki on mobile. The iPhone-emulated request got an anti-bot interstitial; wait for it to clear, else fall back to a 390px-wide desktop-UA viewport (labelled as such).
const { chromium, devices } = require('playwright');
const OUT = 'docs/research/screens';
const URL = 'https://wiki.leagueoflegends.com/en-us/Gold_efficiency';
const measure = p => p.evaluate(() => { const ts = [...document.querySelectorAll('table.wikitable')].filter(t => t.getBoundingClientRect().width > 0).sort((a, b) => b.rows.length - a.rows.length); const t = ts[0]; if (!t) return null; const r = t.getBoundingClientRect(); return { y: Math.round(r.top + scrollY), w: Math.round(r.width), vw: innerWidth, docW: document.documentElement.scrollWidth, parentOverflow: getComputedStyle(t.parentElement).overflowX, font: getComputedStyle(t).fontSize, rows: t.rows.length, h: Math.round(r.height) }; });
(async () => {
  const browser = await chromium.launch();
  const m = await browser.newContext({ ...devices['iPhone 14'] });
  const mp = await m.newPage(); await mp.goto(URL, { waitUntil: 'domcontentloaded' });
  let ok = false;
  for (let i = 0; i < 6; i++) { await mp.waitForTimeout(3000); const t = await mp.title(); console.log('t+' + (i + 1) * 3 + 's title:', t); if (!/just a moment/i.test(t)) { ok = true; break; } }
  if (ok) { await mp.waitForTimeout(1500); const my = await measure(mp); console.log('iphone table', my); await mp.screenshot({ path: OUT + '/wiki-04-gold-efficiency-top-mobile.png' }); if (my) { await mp.evaluate(y => scrollTo(0, y - 60), my.y); await mp.waitForTimeout(700); await mp.screenshot({ path: OUT + '/wiki-05-gold-efficiency-table-mobile.png' }); } }
  else { await mp.screenshot({ path: OUT + '/wiki-04-mobile-blocked-by-bot-check.png' }); console.log('iPhone emulation stayed on the bot check'); }
  await m.close();
  if (!ok) {
    const c = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const p = await c.newPage(); await p.goto(URL, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(4000);
    console.log('narrow desktop-UA title', await p.title()); const my = await measure(p); console.log('narrow table', my);
    if (my) { await p.evaluate(y => scrollTo(0, y - 60), my.y); await p.waitForTimeout(700); await p.screenshot({ path: OUT + '/wiki-05-gold-efficiency-table-390px-desktop-ua.png' }); }
  }
  await browser.close();
})();
