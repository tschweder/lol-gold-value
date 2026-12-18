// Browser-rendered previews (Chromium via Playwright): pixel-font specimens, a mock dummy panel,
// and the game-icons.net SVGs rasterised to a 16 px grid.
//
// Usage (Playwright is borrowed through NODE_PATH like scripts/recon-ui/run.sh does):
//   NODE_PATH=<dir containing playwright> \
//     node docs/research/pixel-dummy/tools/render_browser_previews.cjs <fontDir> [gameIconsSvgDir]
// <fontDir>: folder holding unpacked `npm pack @fontsource/<name>` tarballs (…/<pkg>/package/files/*.woff2).
// Nothing here is loaded from the network: every font/image is a local file:// URL.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'previews');
const fontDir = process.argv[2];
const svgDir = process.argv[3];
const url = (p) => 'file://' + p;
// Pages must be loaded from file:// (an about:blank page may not load file:// fonts/images), so each page is
// written to a temp file first. SCRATCH env var picks the folder (default: the OS temp dir).
const SCRATCH = process.env.SCRATCH || require('os').tmpdir();
let pageN = 0;
async function load(page, html) {
  const f = path.join(SCRATCH, `pixel-dummy-preview-${process.pid}-${pageN++}.html`);
  fs.writeFileSync(f, html);
  await page.goto(url(f), { waitUntil: 'load' });
}

const FONTS = [
  ['Press Start 2P', 'press-start-2p', [8, 16]],
  ['Silkscreen', 'silkscreen', [8, 16, 24]],
  ['Pixelify Sans', 'pixelify-sans', [12, 16, 24]],
  ['Tiny5', 'tiny5', [10, 16, 20]],
  ['Jersey 10', 'jersey-10', [16, 20, 32]],
  ['Micro 5', 'micro-5', [16, 20, 30]],
  ['VT323', 'vt323', [16, 20, 32]],
  ['Bytesized', 'bytesized', [8, 16, 24]],
];

function findWoff(pkg, weight) {
  const dirs = fs.readdirSync(fontDir).filter((d) => d.startsWith(`fontsource-${pkg}-`) && !d.endsWith('.tgz'));
  for (const d of dirs) {
    const f = path.join(fontDir, d, 'package', 'files', `${pkg}-latin-${weight}-normal.woff2`);
    if (fs.existsSync(f)) return f;
  }
  return null;
}

const fontFaces = FONTS.map(([fam, pkg]) => {
  const out = [];
  for (const w of [400, 700]) {
    const f = findWoff(pkg, w);
    if (f) out.push(`@font-face{font-family:'${fam}';font-weight:${w};src:url('${url(f)}') format('woff2');}`);
  }
  return out.join('\n');
}).join('\n');

const BASE_CSS = `
${fontFaces}
:root{--bg:#0c2524;--well:#071a1d;--raise:#0f2b31;--rule:#234a52;--text:#ede8da;--dim:#a6bec0;--faint:#7c9aa0;
--gold:#f2c94c;--passive:#8fd3c1;--under:#f08a5d;--ink:#14181a}
html,body{margin:0;background:var(--bg);color:var(--text);font-family:system-ui,sans-serif}
img.px{image-rendering:pixelated}
`;

async function shot(page, html, file, width = 1200) {
  await page.setViewportSize({ width, height: 400 });
  await load(page, `<!doctype html><html><head><meta charset="utf-8"><style>${BASE_CSS}</style></head><body>${html}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
  const h = await page.evaluate(() => document.body.scrollHeight);
  await page.setViewportSize({ width, height: h });
  await page.screenshot({ path: path.join(OUT, file), fullPage: true });
  console.log('wrote', file);
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });

  // ---- 08 font specimens ----------------------------------------------------------------------
  const rows = FONTS.map(([fam, pkg, sizes]) => `
    <div style="padding:10px 16px;border-bottom:1px solid var(--rule)">
      <div style="font:12px system-ui;color:var(--faint);margin-bottom:6px">${fam} &middot; @fontsource/${pkg} &middot; OFL-1.1 &middot; sizes ${sizes.join(' / ')} px
        <span class="tab" data-fam="${fam}"></span></div>
      ${sizes.map((s) => `<div style="font-family:'${fam}';font-size:${s}px;line-height:1.25;white-space:nowrap">
        <span style="color:var(--gold)">-1,284</span> <span style="color:var(--under)">CRIT 2,317!</span>
        MAX HP 3,000 &middot; ARMOR 120 &middot; MR 80 &middot; DR -15% &middot; 0123456789 &middot; DUMMY DESTROYED</div>`).join('')}
    </div>`).join('');
  await shot(page, `<div style="padding:12px 16px;color:var(--gold);font:13px system-ui">Pixel fonts (self-hostable via @fontsource) on #0c2524 &mdash; 1x device pixels, no smoothing tricks</div>${rows}`,
    '08-pixel-fonts.png', 1200);
  // tabular-digit check: width of 1111111111 vs 0000000000 per font
  const tab = await page.evaluate((fams) => {
    const c = document.createElement('canvas').getContext('2d');
    return fams.map((f) => { c.font = `16px '${f}'`; return [f, c.measureText('1111111111').width, c.measureText('0000000000').width]; });
  }, FONTS.map((f) => f[0]));
  fs.writeFileSync(path.join(OUT, '08-pixel-fonts-digit-widths.json'), JSON.stringify(tab, null, 1));
  console.log('digit widths (16px, "1"x10 vs "0"x10):', JSON.stringify(tab));

  // ---- 09 mock panel: original dummy + pixel icons + Silkscreen ---------------------------------
  const A = (p) => url(path.join(ROOT, 'assets', p));
  const icon = (n) => `<img class="px" src="${A('original-dummy/icon-' + n + '.png')}" style="width:33px;height:auto">`;
  const step = (label, ic, val, unit = '') => `
    <div class="row">${icon(ic)}<span class="lbl">${label}</span>
      <span class="stp"><button>&minus;</button><b>${val}${unit}</b><button>+</button></span></div>`;
  const mock = `
  <style>
    .wrap{display:flex;gap:24px;padding:24px;align-items:flex-start;font-family:'Silkscreen';}
    .stage{position:relative;width:384px;height:360px;background:var(--well);
      box-shadow:0 0 0 3px var(--ink),0 0 0 6px var(--rule);display:flex;align-items:flex-end;justify-content:center}
    .stage .ground{position:absolute;left:0;right:0;bottom:0;height:42px;background:repeating-linear-gradient(90deg,#123a3a 0 6px,#0f3233 6px 12px)}
    .stage img{position:relative;width:256px;margin-bottom:18px}
    .hp{position:absolute;top:16px;left:16px;right:16px}
    .bar{height:18px;background:var(--ink);box-shadow:0 0 0 3px var(--ink);position:relative}
    .bar i{position:absolute;inset:3px auto 3px 3px;width:58%;background:#7fd18b;box-shadow:inset 0 -3px 0 #4f9a5b}
    .bar u{position:absolute;inset:3px auto 3px 58%;width:12%;background:var(--under)}
    .hp .t{display:flex;justify-content:space-between;font-size:16px;margin-bottom:8px;color:var(--text)}
    .num{position:absolute;font-size:24px;color:var(--gold);text-shadow:3px 3px 0 var(--ink)}
    .num.crit{color:var(--under);font-size:32px}
    .panel{width:380px;background:var(--raise);box-shadow:0 0 0 3px var(--ink),0 0 0 6px var(--rule);padding:16px}
    .panel h3{margin:0 0 12px;font-size:16px;color:var(--gold);font-weight:400}
    .row{display:flex;align-items:center;gap:10px;height:44px;border-bottom:3px solid var(--band, #0d282f)}
    .lbl{flex:1;font-size:16px;color:var(--dim)}
    .stp{display:flex;align-items:center;gap:6px}
    .stp b{min-width:84px;text-align:center;font-weight:400;font-size:16px;background:var(--well);padding:6px 4px;box-shadow:0 0 0 3px var(--ink)}
    .stp button{font:16px 'Silkscreen';width:30px;height:30px;color:var(--ink);background:var(--gold);border:0;box-shadow:inset -3px -3px 0 #b8862a,0 0 0 3px var(--ink);cursor:pointer}
    .presets{display:flex;gap:8px;margin-top:14px;flex-wrap:wrap}
    .presets span{font-size:16px;padding:6px 10px;background:var(--well);box-shadow:0 0 0 3px var(--ink);color:var(--text)}
    .presets span.on{background:var(--gold);color:var(--ink)}
  </style>
  <div class="wrap">
    <div class="stage"><div class="ground"></div>
      <div class="hp"><div class="t"><span>TARGET DUMMY</span><span>1,740 / 3,000</span></div><div class="bar"><i></i><u></u></div></div>
      <span class="num" style="left:250px;top:110px">-312</span><span class="num crit" style="left:24px;top:96px">-1,284!</span>
      <img class="px" src="${A('original-dummy/dummy-worn.png')}"></div>
    <div class="panel"><h3>DUMMY SETTINGS</h3>
      ${step('MAX HP', 'heart', '3,000')}${step('CURRENT HP', 'heart-broken', '58', '%')}
      ${step('ARMOR', 'shield', '120')}${step('MAGIC RES', 'orb', '80')}${step('DMG REDUCTION', 'dr', '15', '%')}
      <div class="presets"><span>SQUISHY</span><span class="on">BRUISER</span><span>TANK</span></div></div>
  </div>
  <div style="display:flex;gap:16px;padding:0 24px 24px;align-items:flex-end">
    ${['idle', 'hit-flash', 'hit-lean', 'worn', 'destroyed'].map((f) => `<div style="text-align:center;font:16px Silkscreen;color:var(--faint)">
      <img class="px" src="${A('original-dummy/dummy-' + f + '.png')}" style="width:192px;display:block;background:var(--well)">${f}</div>`).join('')}
  </div>`;
  await shot(page, mock, '09-mock-panel-original-dummy.png', 1100);

  // ---- 07 game-icons.net: smooth vector vs. forced onto a 16px grid ----------------------------
  if (svgDir && fs.existsSync(svgDir)) {
    const svgs = fs.readdirSync(svgDir).filter((f) => f.endsWith('.svg')).sort();
    const cells = svgs.map((f) => `<div style="text-align:center;font:11px system-ui;color:var(--dim);width:150px">
      <img src="${url(path.join(svgDir, f))}" style="width:64px;height:64px;filter:invert(1)">
      <canvas data-src="data:image/svg+xml;base64,${fs.readFileSync(path.join(svgDir, f)).toString('base64')}" width="64" height="64" style="image-rendering:pixelated;margin-left:8px"></canvas>
      <div>${f.replace('.svg', '').replace('_', ' / ')}</div></div>`).join('');
    await page.setViewportSize({ width: 1240, height: 400 });
    await load(page, `<!doctype html><html><head><meta charset="utf-8"><style>${BASE_CSS}</style></head><body>
      <div style="padding:12px 16px;color:var(--gold);font:13px system-ui">game-icons.net (CC BY 3.0) &mdash; left: vector at 64px; right: rasterised to 16x16 then scaled 4x (what a "pixel" version would look like)</div>
      <div style="display:flex;flex-wrap:wrap;gap:12px;padding:12px 16px">${cells}</div></body></html>`);
    await page.evaluate(async () => {
      for (const c of document.querySelectorAll('canvas[data-src]')) {
        const img = new Image();
        img.src = c.dataset.src;
        await img.decode();
        const s = document.createElement('canvas'); s.width = s.height = 16;
        const sc = s.getContext('2d'); sc.drawImage(img, 0, 0, 16, 16);
        const d = sc.getImageData(0, 0, 16, 16);
        for (let i = 0; i < d.data.length; i += 4) { // threshold: dark glyph -> gold, rest transparent
          const on = d.data[i + 3] > 128; // glyph = opaque pixels of the transparent-background SVG
          d.data[i] = 242; d.data[i + 1] = 201; d.data[i + 2] = 76; d.data[i + 3] = on ? 255 : 0;
        }
        sc.putImageData(d, 0, 0);
        const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false; ctx.drawImage(s, 0, 0, 64, 64);
      }
    });
    const h = await page.evaluate(() => document.body.scrollHeight);
    await page.setViewportSize({ width: 1240, height: h });
    await page.screenshot({ path: path.join(OUT, '07-game-icons-net.png'), fullPage: true });
    console.log('wrote 07-game-icons-net.png');
  }
  await browser.close();
})();
