// Step 11: measure the visual language from computed styles (colours, type scale, radii, spacing, shadows).
const { open, shot } = require('./lib');
(async () => {
  const { browser, page } = await open('desktop');
  await page.locator('.in-hint-x').click({ timeout: 2000 }).catch(() => {});
  const probe = async (label, sels) => {
    const res = await page.evaluate(({ sels }) => {
      const toHex = c => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return c; const p = m[1].split(/[ ,\/]+/).map(Number); const h = '#' + p.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join(''); return p.length > 3 && p[3] < 1 ? h + ' @' + p[3] : h; };
      const out = {};
      for (const [name, sel] of Object.entries(sels)) {
        const e = document.querySelector(sel);
        if (!e) { out[name] = 'MISSING ' + sel; continue; }
        const cs = getComputedStyle(e); const r = e.getBoundingClientRect();
        out[name] = [
          `${Math.round(r.width)}x${Math.round(r.height)}`,
          `font:${cs.fontFamily.split(',')[0].replace(/"/g, '')} ${cs.fontSize}/${cs.lineHeight} w${cs.fontWeight}` + (cs.letterSpacing !== 'normal' ? ` ls${cs.letterSpacing}` : '') + (cs.textTransform !== 'none' ? ` ${cs.textTransform}` : '') + (cs.fontVariantNumeric !== 'normal' ? ` ${cs.fontVariantNumeric}` : ''),
          `color:${toHex(cs.color)}`,
          `bg:${cs.backgroundImage !== 'none' ? cs.backgroundImage.slice(0, 120) : toHex(cs.backgroundColor)}`,
          `border:${cs.borderTopWidth} ${cs.borderTopStyle} ${toHex(cs.borderTopColor)}` + (cs.borderBottomWidth !== cs.borderTopWidth || cs.borderBottomColor !== cs.borderTopColor ? ` | bottom ${cs.borderBottomWidth} ${toHex(cs.borderBottomColor)}` : ''),
          `radius:${cs.borderTopLeftRadius}`,
          `pad:${cs.paddingTop} ${cs.paddingRight} ${cs.paddingBottom} ${cs.paddingLeft}`,
          cs.boxShadow !== 'none' ? `shadow:${cs.boxShadow}` : '',
          cs.gap !== 'normal' ? `gap:${cs.gap}` : '',
          cs.opacity !== '1' ? `opacity:${cs.opacity}` : '',
        ].filter(Boolean).join(' ; ');
      }
      return out;
    }, { sels });
    console.log(`\n=== ${label} ===`); for (const [k, v] of Object.entries(res)) console.log(k.padEnd(22), v);
  };
  // root + custom properties
  const root = await page.evaluate(() => {
    const out = {}; const cs = getComputedStyle(document.documentElement);
    const names = new Set();
    try { for (const [k] of document.documentElement.computedStyleMap()) if (k.startsWith('--')) names.add(k); } catch (e) {}
    for (const n of names) out[n] = cs.getPropertyValue(n).trim().slice(0, 90);
    return { vars: out, scheme: cs.colorScheme, htmlBg: cs.backgroundColor, bodyBg: getComputedStyle(document.body).backgroundColor, bodyBgImg: getComputedStyle(document.body).backgroundImage.slice(0, 300), bodyFont: getComputedStyle(document.body).fontFamily, bodySize: getComputedStyle(document.body).fontSize, bodyColor: getComputedStyle(document.body).color, metaTheme: document.querySelector('meta[name=theme-color]')?.content, metaScheme: document.querySelector('meta[name=color-scheme]')?.content,
      fonts: [...document.fonts].map(f => `${f.family} ${f.weight} ${f.style} ${f.status}`) };
  });
  console.log(JSON.stringify(root, null, 1));
  await probe('SHELL', { app: '.app', header: 'header.bar', logoB: 'a.mark b', logoSpan: 'a.mark span', navHere: '.nav .here', savedBtn: '#saved-link', segWrap: '#cmp-seg', segOff: '#cmp-seg button[aria-checked=false]', segOn: '#cmp-seg button[aria-checked=true]', tagA: '#cmp-seg .tag.a', tagB: '#cmp-seg .tag.b', patchBtn: '#patch-btn', patchNum: '#patch', shareBtn: '#share', helpBtn: '#intro-btn', hero: 'section.hero', footer: 'footer, .foot, .legal', feedback: '#fb-btn, .fb-btn, button.fb' });
  await probe('HERO', { lbl: '.hero-mode .lbl', totName: '#h-name-a', totNumA: '.tot.a .tot-n i', totNumB: '.tot.b .tot-n i', totBarTrack: '.tot.a .tot-bar', totBarFillA: '#h-bar-a', totBarFillB: '#h-bar-b', totCap: '#h-cap-a', totCapB: '#h-cap-a b', glanceIcon: '.glance .si', glSame: '.gl-v.same', glWinA: '.gl-v.a.win', glLoseA: '.gl-v.a.lose', glWinB: '.gl-v.b.win', metricLbl: '.metric .lbl', mvWin: '.mv.a.win i', mvLose: '.mv.b i', seqChip: '#seq-chips .ki', seqTag: '#seq-tag', ibtn: '#combo-btn' });
  await probe('TABS', { tabs: 'nav.tabs', tabOn: 'nav.tabs .tab[aria-selected=true]', tabOnB: 'nav.tabs .tab[aria-selected=true] b', tabOnSum: 'nav.tabs .tab[aria-selected=true] .sum', tabOff: 'nav.tabs .tab[aria-selected=false]', tabOffB: 'nav.tabs .tab[aria-selected=false] b', key: 'nav.tabs .key' });
  await probe('BUILD PANE', { pane: '.pane-build', champCard: '#champ-btn', champLbl: '#champ-btn .lbl', champName: '#champ-name', champTitle: '#champ-title', swap: '#champ-btn .swap', lvlLbl: '.lvl .lbl', lvlOut: '#lvl-out', rulerPast: '#ruler button.past span', rulerNow: '#ruler button.now span', rulerFuture: '#ruler button:not(.past) span', skillIco: '.skill:not(.passive) .skill-ico', skillKey: '.skill .k', skillRk: '.skill .rk', pipOn: '.pip.on', pipOff: '.pip:not(.on)', select: '.setup select', loadout: '#builds', secLbl: '#builds .sec-head .lbl', shopNow: '#shop-now', bName: '#name-a', bGold: '.build.a .b-gold', bGoldB: '.build.a .b-gold b', actAuto: '.build.a .act.auto', beta: '.beta', actClear: '#clear-a', slots: '.build.a .slots', slot: '.build.a .slot.uniq', slotIcon: '.build.a .slot .ico', slotEmpty: '.build.a .slot.empty', cfg: '.build.a .slot .cfg', tagSm: '.build.a .tag.a.sm', tagSmB: '.build.b .tag.b.sm' });
  // slot underline pseudo
  console.log('slot ::after', await page.evaluate(() => { const s = document.querySelector('.build.a .slot.uniq'); const a = getComputedStyle(s, '::after'); const b = getComputedStyle(s, '::before'); return { after: [a.content, a.backgroundColor, a.height, a.bottom], before: [b.content, b.backgroundColor, b.height] }; }));
  await page.keyboard.press('2'); await page.waitForTimeout(400);
  await probe('TARGET TAB', { h: '.ta-id h2, .ta-name, .ta-txt b', presetChip: '.pane:not([hidden]) .chip', statLabel: '.ta-sl', numInput: '#t-hp', range: '#t-hp-r', note: '.ta-sn', noteB: '.ta-sn b', vsHead: '.ta-vh.lbl', vsBigLabel: '.ta-vl.big', vsBigA: '.ta-vv.a.big', vsBigBwin: '.ta-vv.b.big', vsRow: '.ta-vl:not(.big)', vsVal: '.ta-vv:not(.big)' });
  console.log('bars', await page.evaluate(() => { const pane = document.querySelector('section.pane:not([hidden])'); return [...pane.querySelectorAll('[class*=bar] i, .seg-p, .hp i, .wb i')].slice(0, 12).map(e => { const cs = getComputedStyle(e); return e.className + ' ' + cs.backgroundColor + ' ' + cs.backgroundImage.slice(0, 100) + ' h' + cs.height; }); }));
  await page.keyboard.press('3'); await page.waitForTimeout(400);
  await probe('BREAKDOWN TAB', { th: '.pane:not([hidden]) .bd-h span, .pane:not([hidden]) th, .pane:not([hidden]) .lbl', rowName: '.pane:not([hidden]) .bd-n, .pane:not([hidden]) .nm b', });
  console.log('breakdown outline', await page.evaluate(() => { const pane = document.querySelector('section.pane:not([hidden])'); const out = []; const walk = (el, d) => { if (d > 4 || out.length > 60) return; for (const c of el.children) { const r = c.getBoundingClientRect(); if (r.width < 2) continue; const cs = getComputedStyle(c); out.push('  '.repeat(d) + c.tagName.toLowerCase() + '.' + (typeof c.className === 'string' ? c.className : '') + ` [${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}] ${cs.fontSize} w${cs.fontWeight} ${cs.color} bg ${cs.backgroundColor}` + (c.children.length === 0 ? ' "' + c.textContent.trim().slice(0, 20) + '"' : '')); walk(c, d + 1); } }; walk(pane, 0); return out.join('\n'); }));
  await page.keyboard.press('4'); await page.waitForTimeout(400);
  console.log('morestats outline', await page.evaluate(() => { const pane = document.querySelector('section.pane:not([hidden])'); const out = []; const walk = (el, d) => { if (d > 4 || out.length > 45) return; for (const c of el.children) { const r = c.getBoundingClientRect(); if (r.width < 2) continue; const cs = getComputedStyle(c); out.push('  '.repeat(d) + c.tagName.toLowerCase() + '.' + (typeof c.className === 'string' ? c.className : '') + ` [${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}] ${cs.fontFamily.split(',')[0]} ${cs.fontSize} w${cs.fontWeight} ${cs.color} bt ${cs.borderBottomWidth} ${cs.borderBottomColor}` + (c.children.length === 0 ? ' "' + c.textContent.trim().slice(0, 20) + '"' : '')); walk(c, d + 1); } }; walk(pane, 0); return out.join('\n'); }));
  await browser.close();
})();
