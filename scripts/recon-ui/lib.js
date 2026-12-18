// Shared helpers for UI recon of the reference site. Read-only observation: screenshots + computed styles.
// Playwright is resolved via NODE_PATH (see run.sh) - nothing is installed by these scripts.
const { chromium, devices } = require('playwright');
const path = require('path');
const OUT = 'docs/research/screens';
const URL = 'https://itemize.lol/';

async function open(kind = 'desktop', url = URL) {
  const browser = await chromium.launch();
  const ctxOpts = kind === 'mobile'
    ? { ...devices['iPhone 14'] }
    : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
  const ctx = await browser.newContext(ctxOpts);
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log('PAGEERROR', String(e).slice(0, 200)));
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForSelector('.app', { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1200);
  return { browser, ctx, page, kind };
}
async function shot(page, name, opts = {}) {
  const p = path.join(OUT, name + '.png');
  await page.screenshot({ path: p, ...opts });
  console.log('SHOT', name);
}
// Compact outline of visible elements under a root selector.
async function outline(page, sel = 'body', maxDepth = 7, max = 300) {
  const lines = await page.evaluate(({ sel, maxDepth, max }) => {
    const root = document.querySelector(sel);
    if (!root) return ['<no root ' + sel + '>'];
    const out = [];
    const walk = (el, d) => {
      if (d > maxDepth || out.length >= max) return;
      for (const c of el.children) {
        if (out.length >= max) return;
        const r = c.getBoundingClientRect();
        const cs = getComputedStyle(c);
        if (r.width < 2 || r.height < 2 || cs.display === 'none' || cs.visibility === 'hidden') continue;
        const cls = typeof c.className === 'string' && c.className ? '.' + c.className.trim().split(/\s+/).slice(0, 4).join('.') : '';
        const attrs = ['title', 'aria-label', 'placeholder', 'role', 'aria-pressed', 'aria-selected', 'type', 'data-tip'].map(a => c.getAttribute(a) ? `${a}="${c.getAttribute(a).slice(0, 60)}"` : '').filter(Boolean).join(' ');
        const own = [...c.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join(' ').trim().slice(0, 60);
        out.push('  '.repeat(d) + c.tagName.toLowerCase() + (c.id ? '#' + c.id : '') + cls + ` [${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}]` + (attrs ? ' ' + attrs : '') + (own ? ' "' + own + '"' : ''));
        walk(c, d + 1);
      }
    };
    walk(root, 0);
    return out;
  }, { sel, maxDepth, max });
  console.log(`--- OUTLINE ${sel} ---\n` + lines.join('\n'));
}
async function text(page, sel = 'body', max = 4000) {
  const t = await page.evaluate(({ sel }) => { const e = document.querySelector(sel); return e ? e.innerText : '<none>'; }, { sel });
  console.log(`--- TEXT ${sel} ---\n` + t.replace(/\n{2,}/g, '\n').slice(0, max));
}
module.exports = { open, shot, outline, text, OUT, URL, devices };
