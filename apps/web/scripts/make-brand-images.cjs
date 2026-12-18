// One-off: renders public/og.png (1200×630) and public/apple-touch-icon.png (180×180)
// with the app's own fonts and tokens. Run with the same NODE_PATH as the e2e:
//   NODE_PATH=<playwright node_modules> node scripts/make-brand-images.cjs
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const root = path.resolve(__dirname, '..');
const b64 = (p) => fs.readFileSync(path.join(root, 'node_modules', p)).toString('base64');
const fonts = `
@font-face{font-family:Archivo;font-weight:100 900;src:url(data:font/woff2;base64,${b64('@fontsource-variable/archivo/files/archivo-latin-wght-normal.woff2')}) format('woff2')}
@font-face{font-family:Plex;font-weight:500;src:url(data:font/woff2;base64,${b64('@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2')}) format('woff2')}`;
const coin = (s, w) => `<span style="display:inline-block;width:${s}px;height:${s}px;border-radius:50%;border:${w}px solid #f2c94c;box-shadow:inset 0 0 0 ${w * 0.7}px #071a1d,inset 0 0 0 ${w * 1.7}px #f2c94c"></span>`;
const og = `<html><head><style>${fonts}
body{margin:0;width:1200px;height:630px;background:linear-gradient(180deg,#11313a,#0b2226);color:#ede8da;font-family:Archivo;display:flex;flex-direction:column;justify-content:space-between;padding:64px 72px;box-sizing:border-box}
.w{display:flex;align-items:center;gap:18px;font-size:44px;font-weight:800;letter-spacing:-.01em}.w b{color:#f2c94c}
h1{font-size:76px;line-height:1.02;letter-spacing:-.025em;font-weight:800;margin:0;max-width:1000px}
p{font-size:30px;color:#a6bec0;margin:22px 0 0;max-width:940px;line-height:1.3}
.bar{height:26px;background:rgba(237,232,218,.09);position:relative;margin-top:8px}.s{position:absolute;left:0;top:0;bottom:0;width:52%;background:#f2c94c}
.p{position:absolute;left:52%;top:0;bottom:0;width:21%;background:repeating-linear-gradient(135deg,#8fd3c1 0 7px,rgba(143,211,193,.34) 7px 14px)}.t{position:absolute;left:62%;top:-12px;bottom:-12px;width:4px;background:#ede8da}
.n{font-family:Plex;font-size:26px;color:#a6bec0;display:flex;gap:36px;margin-top:20px}.n b{color:#ede8da;font-weight:500}
</style></head><body><div class="w">${coin(40, 8)}<span>Gold <b>Value</b></span></div>
<div><h1>What is this item actually worth?</h1><p>Gold efficiency of every League of Legends item — passives valued in gold, adjusted for the champion you play.</p></div>
<div><div class="bar"><span class="s"></span><span class="p"></span><span class="t"></span></div><div class="n"><span><b>stats</b> at wiki prices</span><span><b>passives</b> in gold</span><span><b>par</b> = class median</span></div></div></body></html>`;
const icon = `<html><body style="margin:0;width:180px;height:180px;background:#071a1d;display:grid;place-items:center"><svg width="124" height="124" viewBox="0 0 32 32"><circle cx="16" cy="16" r="10" fill="none" stroke="#f2c94c" stroke-width="3"/><path d="M16 9v14M11.5 16h9" stroke="#f2c94c" stroke-width="3" stroke-linecap="round"/></svg></body></html>`;
(async () => {
  const browser = await chromium.launch();
  for (const [html, w, h, file] of [[og, 1200, 630, 'og.png'], [icon, 180, 180, 'apple-touch-icon.png']]) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    await page.setContent(html); await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(root, 'public', file) });
    await page.close();
  }
  await browser.close();
  console.log('wrote public/og.png and public/apple-touch-icon.png');
})();
