// Redesign log (checks whose meaning changed with the redesign; none was dropped without a deleted feature):
//   Phase 1: the header beta marker moved to the footer (check re-scoped); grade C reads "C est."; the match legend
//            sits behind "Measured vs estimate (?)" (checks open it first).
//   Phase 3a: /dummy no longer writes the champion into the URL (that silent write re-weighted Items).
//   Phase 3b: the workbench replaces /build, /dummy and /champions/:id/damage (they redirect, see `redirects`):
//            deleted with them — the build-tester and table intro boxes (the table's text moved behind a (?)), the
//            context-bar fight control on the build page, the links between the three damage views; the flows now
//            run on the workbench (same checks, new URLs and selectors).
//   Phase 4: the global context bar is gone; the same controls (same test ids) open from the ContextChip on the
//            Items, item and champion pages ("change"); the champion page's "Use as context" button is gone.
//   Phase 5: /methodology became /guide (the model moved into a collapsed appendix); sitemap 567 → 393 URLs
//            (no /build, /dummy, /methodology, /champions/*/damage; + /items, /guide).
//   Phase 7: routes 48 → 44: the deleted /build, /dummy and /champions/:id/damage routes (3 × 4 widths) are replaced
//            by / on a first visit and the workbench Damage tab (2 × 4 widths); screenshots renamed (desktop-wb-*,
//            mobile-wb-*).
//   Phase 6: match → workbench ("Open in workbench", from=match: back line), match item icons open the drawer.
// Pixel dummy (2026-12-05, SPEC-dummy-play §2): the damage-over-time chart is deleted from the Damage tab and replaced by
//   the played pixel dummy (new `play` section). Re-scoped with it: `dummy` "time to kill … with the kill marked on the
//   chart" → the model's time to kill only (the kill marker went with the chart); `expert` Simple damage and
//   `workbench` "2 → Damage" check the stage instead of the chart; on "Over a fight" the pixel panel (visible in Simple
//   too) replaces the Expert-only dummy fields, so `expert` "X switches Expert on" checks the Expert-only "Watch the
//   model play" button instead of `dummy-d.hp`. No check dropped.
// Smite trainer (2026-12-05): new route /smite (static shell, sitemap 393 → 394 URLs; `pages` count updated), new
//   sections `procs` (items / runes on the dummy) and `smite`. No check dropped.
// End-to-end flows for Gold Value against `vite preview` of the production build
// (real engine, real data, the production Content-Security-Policy header).
// Loads every route at 1440 / 1024 / 768 / 360, exercises the main flows, times
// the interactions, asserts no console errors and no third-party requests, and
// saves screenshots to e2e/screens/.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const BASE = process.env.BASE_URL || 'http://localhost:4173';
const OUT = path.join(__dirname, 'screens');
fs.mkdirSync(OUT, { recursive: true });
const only = process.argv[2];

const results = [];
const timings = [];
const pairs = [];
const heroSix = [];
let lastPage = null;
const consoleErrors = [];
const foreign = new Set();
// Match API: never Riot. Every /api/ request is answered by the dev mock (anonymised fixtures, scripts/dev-riot-mock.mjs).
let mockMod = null;
let apiMode = null;           // 'private' | 'expired' | 'busy' → every API request answers with that state
let expectApiErrors = false;  // the match-state checks provoke 4xx/5xx from /api/ on purpose
const FIX = path.resolve(__dirname, '../../../data/fixtures/riot');
const fixture = (id) => JSON.parse(fs.readFileSync(path.join(FIX, `${id}.match.json`), 'utf8'));
async function mockApi(ctx) {
  mockMod ??= await import(path.join(__dirname, '../scripts/dev-riot-mock.mjs'));
  const handle = mockMod.createMockApi({ mode: () => apiMode });
  await ctx.route('**/api/**', async (route) => {
    const u = new URL(route.request().url());
    const r = handle(route.request().method(), u.pathname, u.searchParams);
    await new Promise((res) => setTimeout(res, u.pathname.startsWith('/api/match/') ? 60 : 20));
    await route.fulfill({ status: r.status, headers: { 'content-type': 'application/json; charset=utf-8', ...r.headers }, body: JSON.stringify(r.body) });
  });
}
let currentFlow = '';
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail, flow: currentFlow }); console.log(`${ok ? '  ok  ' : ' FAIL '} ${name}${detail ? ` — ${detail}` : ''}`); };
const section = (s) => console.log(`\n── ${s}`);

const DESKTOP = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
const PHONE = { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36' };

async function open(browser, opts, url = '/', { intro = false, expert = true } = {}) {
  const ctx = await browser.newContext(opts);
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  // Most flows run as a returning visitor (intro dismissed); the intro has its own checks.
  if (!intro) await ctx.addInitScript(() => { try { localStorage.setItem('gv.intro.table', '1'); localStorage.setItem('gv.intro.build', '1'); } catch {} });
  // Functional checks run in Expert (every control visible); the `expert` section covers Simple.
  if (expert) await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('gv.e2e.expertSet')) { localStorage.setItem('gv.expert', '1'); sessionStorage.setItem('gv.e2e.expertSet', '1'); } } catch {} });
  await mockApi(ctx);
  const page = await ctx.newPage();
  lastPage = page;
  page.on('console', (m) => { if (m.type() === 'error' && !(expectApiErrors && /Failed to load resource/.test(m.text()) && /\/api\//.test(m.location().url || ''))) consoleErrors.push(`${page.url()} :: ${m.text()}`); });
  page.on('pageerror', (e) => consoleErrors.push(`${page.url()} :: pageerror ${String(e).slice(0, 300)}`));
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(BASE) && !u.startsWith('data:') && !u.startsWith('blob:')) foreign.add(u); });
  page.on('response', (r) => { if (r.status() >= 400 && !(expectApiErrors && r.url().includes('/api/'))) consoleErrors.push(`${page.url()} :: HTTP ${r.status()} ${r.url()}`); });
  if (url) await go(page, url);
  return { ctx, page };
}
async function go(page, url) {
  await page.goto(BASE + url, { waitUntil: 'networkidle' });
  await page.waitForSelector('main .page:not([aria-busy])', { timeout: 15000 });
  await page.evaluate(() => document.fonts.ready);
}
const shot = async (page, name, opts = {}) => { await page.waitForTimeout(260); await page.screenshot({ path: path.join(OUT, `${name}.png`), ...opts }); console.log(`  shot ${name}.png`); };
// On a phone the layout viewport silently grows to fit overflowing content, so compare against the DEVICE width.
const overflow = async (page) => {
  const iw = page.viewportSize().width;
  const r = await page.evaluate((iw) => {
    const sw = Math.max(document.documentElement.scrollWidth, window.innerWidth);
    const bad = [];
    if (sw > iw) for (const el of document.querySelectorAll('body *')) {
      const b = el.getBoundingClientRect();
      const inner = el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0 && getComputedStyle(el).overflowX === 'visible';
      if (((b.right > iw + 1 && b.width > 0) || inner) && getComputedStyle(el).position !== 'fixed' && !el.closest('.md-table, .picker__stats, .champ-picker__chips')) bad.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}→${Math.round(b.right)}`);
    }
    return { sw, bad: bad.slice(-4).join(' ') };
  }, iw);
  return { sw: r.sw, iw, bad: r.bad };
};
const param = (page, k) => new URL(page.url()).searchParams.get(k);
const text = async (page, sel) => ((await page.locator(sel).first().textContent()) || '').replace(/\s+/g, ' ').trim();
const num = (s) => Number(String(s).replace(/−/g, '-').replace(/[^\d.-]/g, ''));
const itemCount = (page) => (param(page, 'items') || '').split(',').filter(Boolean).length;

/**
 * Times one interaction inside the page: from the input event that starts it to the
 * LAST DOM mutation it causes (so deferred renders are included), in milliseconds.
 */
async function timed(page, label, action, { budget = 100, first = false } = {}) {
  await page.evaluate(() => {
    const t = (window.__t = { start: null, first: null, last: null, long: [] });
    const onStart = () => { if (t.start === null) t.start = performance.now(); };
    for (const ev of ['keydown', 'pointerdown', 'input', 'change']) window.addEventListener(ev, onStart, { capture: true, once: true });
    t.mo = new MutationObserver(() => { if (t.start !== null) { t.last = performance.now(); if (t.first === null) t.first = t.last; } });
    t.mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
    try { t.po = new PerformanceObserver((l) => { for (const e of l.getEntries()) t.long.push(Math.round(e.duration)); }); t.po.observe({ entryTypes: ['longtask'] }); } catch {}
  });
  await action();
  await page.waitForTimeout(450);
  const r = await page.evaluate(() => { const t = window.__t; t.mo.disconnect(); if (t.po) t.po.disconnect(); return { first: t.start !== null && t.first !== null ? t.first - t.start : null, last: t.start !== null && t.last !== null ? t.last - t.start : null, long: t.long }; });
  // `first`: the visible response (e.g. the slider's own value); `last` also covers follow-up renders such as the debounced URL sync.
  const ms = first ? r.first : r.last;
  timings.push({ label, ms, note: first && r.last !== null ? `everything settled after ${r.last.toFixed(0)} ms` : '', long: r.long });
  check(`timing: ${label} feels instant`, ms !== null && ms < budget && r.long.every((d) => d < 120), ms === null ? 'no DOM change observed' : `${ms.toFixed(0)} ms from input to ${first ? 'first' : 'last'} DOM update (budget ${budget} ms)${r.long.length ? `; long tasks: ${r.long.join(', ')} ms` : '; no long task'}`);
  return r;
}

const ROUTES = [
  ['table', '/items'],
  ['workbench-first-visit', '/'],
  ['item', '/items/3118?champ=Karthus'],
  ['item-free', '/items/3340'],
  ['champion', '/champions/Karthus?champ=Karthus'],
  ['workbench-damage', '/?champ=Zed&items=3142,3814&tab=damage'],
  ['workbench', '/?champ=Jinx&items=3031,3046,3094'],
  ['match', '/match'],
  ['match-game', '/match/NA1_5625991781?p=3'],
  ['guide', '/guide'],
  ['notfound', '/no-such-page'],
];

async function routes(browser) {
  section('Every route, loaded fresh at 1440, 1024, 768 and 360');
  for (const w of [1440, 1024, 768, 360]) {
    const opts = w === 360 ? PHONE : { viewport: { width: w, height: 900 }, deviceScaleFactor: 1 };
    const { ctx, page } = await open(browser, opts, null);
    for (const [name, url] of ROUTES) {
      const before = consoleErrors.length;
      await go(page, url);
      await page.waitForTimeout(120);
      const o = await overflow(page);
      const body = await page.evaluate(() => getComputedStyle(document.body).fontSize);
      // the 404 route is expected to log nothing either: the server answers every path with the app
      check(`${name} @${w}: loads clean, no horizontal scroll, body ≥ 13px`, o.sw <= o.iw && parseFloat(body) >= 13 && consoleErrors.length === before, `scrollWidth ${o.sw}/${o.iw} ${o.bad} body ${body}${consoleErrors.length > before ? ' :: ' + consoleErrors.slice(before).join(' | ') : ''}`);
      if (w === 1440) await shot(page, `desktop-${name}`);
      if (w === 360) await shot(page, `mobile-${name}`);
      if ((w === 1024 || w === 768) && (name === 'table' || name === 'build')) await shot(page, `tablet-${w}-${name}`);
    }
    await ctx.close();
  }
}

async function table(browser) {
  section('Efficiency table: class par, ranking, not-ranked group, n/a, sort, search, drawer, slider, champion');
  const { ctx, page } = await open(browser, DESKTOP, '/items');
  const ranked = () => page.locator('[data-testid=ranked-rows] tr[data-item]').count();
  const effs = () => page.locator('[data-testid=ranked-rows] tr[data-item] [data-testid=eff]').evaluateAll((els) => els.map((e) => parseInt(e.textContent, 10)));

  check('default view: legendaries only, sorted by total efficiency', (await ranked()) === 107 && (await page.locator('[data-testid=class-legendary][aria-checked=true]').count()) === 1 && (await effs()).every((e, i, a) => i === 0 || a[i - 1] >= e), `${await ranked()} rows, top ${(await effs()).slice(0, 4).join('% ≥ ')}%`);
  const median = parseInt(await text(page, '[data-testid=class-median]'), 10);
  check('class median is the par: shown in the band, the legend and as a signed delta on every row', median > 110 && median < 150 && /median legendary/.test(await text(page, '[data-testid=table-legend]')) && (await page.locator('[data-testid=ranked-rows] [data-testid=vs-par]').count()) === 107, `median legendary ${median}%; first row ${await text(page, '[data-testid=ranked-rows] tr[data-item] .effcell')}`);
  const firstEff = (await effs())[0];
  const firstDelta = num(await text(page, '[data-testid=ranked-rows] tr[data-item] [data-testid=vs-par]'));
  check('the delta is efficiency minus the class median', firstDelta === firstEff - median, `${firstEff}% − ${median}% = ${firstDelta}`);

  // (c) non-rankable items are outside the default ranking
  check('(c) no non-rankable item in the default ranking', (await page.locator('[data-testid=ranked-rows] tr[data-rankable=false]').count()) === 0 && (await page.locator('[data-testid=unranked-rows] tr[data-item]').count()) === 0, await text(page, '[data-testid=unranked-head]'));
  await page.click('[data-testid=toggle-unranked]');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('nr') === '1');
  const unr = await page.locator('[data-testid=unranked-rows] tr[data-item]').count();
  check('not-ranked group opens on demand, every row carries its cost note', unr === 4 && (await page.locator('[data-testid=unranked-rows] [data-testid=costnote]').count()) === 4, `${unr} rows: ${await text(page, '[data-testid=unranked-rows] tr[data-item] .col-unranked')}`);
  await shot(page, 'desktop-table-unranked-legendary');
  await page.click('[data-testid=toggle-unranked]');

  await page.click('[data-testid=class-all]');
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=ranked-rows] tr[data-item]').length > 150);
  const allRanked = await ranked();
  const names = await page.locator('[data-testid=ranked-rows] tr[data-item] .itemcell__name').evaluateAll((els) => els.slice(0, 8).map((e) => e.textContent));
  check('(c) all classes: 191 ranked, the 25 non-rankable items are not among them', allRanked === 191 && (await page.locator('[data-testid=ranked-rows] tr[data-rankable=false]').count()) === 0 && !names.some((n) => /Bloodsong|Celestial|Dream Maker|Solstice|Realmspike|Muramana|Crimson Lucidity/.test(n)), `top: ${names.slice(0, 5).join(', ')}`);
  check('max efficiency in the ranking is sane (no 400–800% rows)', (await effs())[0] < 300, `top ${(await effs())[0]}%`);

  // (d) cost-0 items render n/a
  await page.click('[data-testid=class-other]');
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=ranked-rows] tr[data-item]').length < 20);
  await page.click('[data-testid=toggle-unranked]');
  await page.waitForSelector('[data-testid=unranked-rows] tr[data-item="3340"]');
  const na = await text(page, 'tr[data-item="3340"] [data-testid=eff]');
  const big = await text(page, 'tr[data-item="3877"] .col-unranked');
  check('(d) a cost-0 item (Stealth Ward) renders “n/a”, not 0%', na === 'n/a', `“${na}” · ${await text(page, 'tr[data-item="3340"] [data-testid=costnote]')}`);
  check('free quest upgrades show their percentage only with the “not ranked” tag and cost note', /not ranked/.test(big) && /Free quest upgrade/.test(big), big.slice(0, 120));
  await shot(page, 'desktop-table-other-unranked');
  await page.click('[data-testid=toggle-unranked]');
  await page.click('[data-testid=class-legendary]');
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=ranked-rows] tr[data-item]').length === 107);

  await page.click('[data-testid=sort-cost]');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('sort') === 'cost');
  const costs = await page.locator('[data-testid=ranked-rows] td.col-cost').evaluateAll((els) => els.slice(0, 12).map((e) => Number(e.textContent.replace(/[^\d]/g, ''))));
  check('sort by cost, second click reverses', costs.every((c, i) => i === 0 || costs[i - 1] >= c), costs.slice(0, 6).join(' ≥ '));
  await timed(page, 're-sort 107 rows', () => page.click('[data-testid=sort-total]'));
  await page.click('[data-testid=class-all]');
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=ranked-rows] tr[data-item]').length > 150);
  await timed(page, 're-sort all 191 ranked rows', () => page.click('[data-testid=sort-cost]'));
  await page.click('[data-testid=class-legendary]');
  await page.click('[data-testid=sort-eff]');

  await page.keyboard.press('/');
  await page.keyboard.type('lethality');
  await page.waitForSelector('.filterbar__reading');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('q') === 'lethality');
  await page.waitForTimeout(150);
  check('search by stat word is echoed and looks through every class', (await ranked()) > 8 && (await ranked()) < 40 && (await page.locator('[data-testid=class-all][aria-checked=true]').count()) === 1, `${await ranked()} rows, ${await text(page, '.filterbar__reading')}`);
  await page.fill('[data-testid=table-search]', 'muramana');
  await page.waitForSelector('[data-testid=unranked-rows] tr[data-item="3042"]');
  check('searching a transform-only item finds it in the not-ranked group with its note', /Cannot be bought/.test(await text(page, 'tr[data-item="3042"] [data-testid=costnote]')), await text(page, 'tr[data-item="3042"] .col-unranked'));
  await shot(page, 'desktop-table-search-muramana');
  await page.fill('[data-testid=table-search]', '');
  await page.click('.filterbar .chip:text-is("AP")');
  await page.click('.filterbar .chip:text-is("Haste")');
  await page.waitForTimeout(150);
  check('stat chips AND together (legendary + AP + haste)', (await ranked()) > 2 && (await ranked()) < 60 && param(page, 'stat') === 'ap,haste', `${await ranked()} rows`);
  await page.click('.filterbar__reset');
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=ranked-rows] tr[data-item]').length === 107);

  const totalBefore = await text(page, 'tr[data-item="3157"] td.col-total .num');
  await page.click('[data-testid=cchip-open]');
  await page.click('[data-testid=cchip-popover] [role=radio]:text-is("A+B")');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('g') === 'ab');
  const totalAfter = await text(page, 'tr[data-item="3157"] td.col-total .num');
  check('grade filter A+B removes the grade-C estimate (Zhonya’s stasis)', num(totalAfter) < num(totalBefore), `${totalBefore} → ${totalAfter}`);
  await page.click('[data-testid=cchip-popover] [role=radio]:text-is("All")');
  await page.keyboard.press('Escape');

  await page.fill('[data-testid=table-search]', 'black cleaver');
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=ranked-rows] tr[data-item]').length === 1);
  await page.locator('[data-testid=ranked-rows] tr[data-item]').first().focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('[data-testid=item-drawer]');
  check('row opens the item drawer and writes it to the URL', param(page, 'item') === '3071');
  await page.fill('[data-testid=table-search]', '');
  await page.waitForTimeout(200);
  await shot(page, 'desktop-table-drawer');

  const before = await text(page, '[data-testid=detail-passive-gold]');
  const slider = page.locator('[data-testid=item-drawer] [data-testid=tunable-slider]').first();
  await slider.focus();
  await timed(page, 'slider step re-values the item', () => page.keyboard.press('ArrowLeft'), { budget: 50, first: true });
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft');
  await page.waitForFunction(() => [...new URL(location.href).searchParams.keys()].some((k) => k.startsWith('t.3071.')), null, { timeout: 4000 });
  const after = await text(page, '[data-testid=detail-passive-gold]');
  check('moving a tunable slider re-values the passive live and syncs to the URL', before !== after, `passives ${before} → ${after} · ${page.url().split('?')[1]}`);
  // a real drag across the track: many input events in a row
  const box = await slider.boundingBox();
  // a real drag across the track: 25 input events in a row. What matters is that no single frame blocks.
  // (the "first response" of a drag includes the pointer travelling to the first step, so its budget is looser;
  //  the assertion that matters is the next one: no frame blocked while dragging)
  const drag = await timed(page, 'slider drag across the track (25 input events): first response', async () => {
    await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.9, box.y + box.height / 2, { steps: 25 });
    await page.mouse.up();
  }, { budget: 150, first: true });
  check('slider drag: no frame blocked for 50 ms or more', drag.long.length === 0, drag.long.length ? `long tasks ${drag.long.join(', ')} ms` : 'no long task during the drag');
  await page.locator('[data-testid=item-drawer] .steps summary').first().click();
  await shot(page, 'desktop-drawer-slider-steps');
  await page.waitForTimeout(250);
  const tunedUrl = page.url();
  const tunedValue = await text(page, '[data-testid=detail-passive-gold]');
  await page.keyboard.press('Escape');
  await page.waitForSelector('[data-testid=item-drawer]', { state: 'detached' });
  check('Esc closes the drawer', param(page, 'item') === null);

  await page.keyboard.press('c');
  await page.waitForFunction(() => document.activeElement && document.activeElement.matches('.champ-picker input'));
  await shot(page, 'desktop-champion-picker');
  await page.keyboard.type('karth');
  await timed(page, 'champion switch re-values the whole table', () => page.keyboard.press('Enter'), { budget: 150 });
  await page.waitForFunction(() => new URL(location.href).searchParams.get('champ') === 'Karthus' && /Karthus/.test(document.querySelector('[data-testid=sort-fit]').textContent));
  check('champion picked with the keyboard (C, type, Enter); the table re-sorts for Karthus', (await page.locator('td.col-fit .fitcell').count()) === 107, `${await text(page, '[data-testid=sort-fit]')} · top: ${await text(page, '[data-testid=ranked-rows] tr[data-item] .itemcell__name')}`);
  await shot(page, 'desktop-table-karthus');
  await page.keyboard.press('c');
  await page.waitForFunction(() => document.activeElement && document.activeElement.matches('.champ-picker input'));
  await page.keyboard.type('jinx');
  await timed(page, 'second champion switch (Karthus → Jinx)', () => page.keyboard.press('Enter'), { budget: 150 });

  // shared URL → same state in a fresh browser context
  const fresh = await open(browser, DESKTOP, tunedUrl.replace(BASE, ''));
  await fresh.page.waitForSelector('[data-testid=item-drawer]');
  check('shared table URL restores drawer + tunable in a fresh context', (await text(fresh.page, '[data-testid=detail-passive-gold]')) === tunedValue, `${await text(fresh.page, '[data-testid=detail-passive-gold]')} vs ${tunedValue}`);
  // stale / garbage URL state is ignored gracefully
  await go(fresh.page, '/items?t.3118.bogusKey=5&t.3118.zoneShare=99&t.999999.x=1&scn=nonsense-preset&champ=Nobody&cls=zzz&sort=zzz&stat=foo&lvl=77&g=q&play=banana&items=1,2,3');
  check('stale URL state (renamed tunables, unknown champion/preset/class/items) is ignored, not an error', (await fresh.page.locator('[data-testid=ranked-rows] tr[data-item]').count()) === 107 && (await fresh.page.locator('.empty--error').count()) === 0);
  await go(fresh.page, '/?champ=Nobody&items=6672,999999,3006&scn=late-nowhere&t.6672.gone=3');
  check('stale build URL: unknown items dropped, the rest valued', (await fresh.page.locator('.slot--filled').count()) === 2 && num(await text(fresh.page, '[data-testid=hero-value]')) > 1000, await text(fresh.page, '[data-testid=hero-value]'));
  await fresh.ctx.close();
  await ctx.close();

  // the intro moved behind “What am I looking at? (?)” (Phase 3b: no intro boxes)
  const first = await open(browser, DESKTOP, '/items', { intro: true });
  await first.page.click('[data-testid=table-help-open]');
  const help = await text(first.page, '[data-testid=table-help-popover]');
  check('the “what am I looking at” explanation is one click away, not an intro box', (await first.page.locator('[data-testid=intro]').count()) === 0 && /100% is not par/.test(help) && /same stat is worth different gold/.test(help) && (await first.page.locator('.band__lede').count()) === 1);
  await first.ctx.close();
}

async function story(browser) {
  section('The champion story: Malignance for Karthus vs Anivia, mana on a manaless champion, costs, estimates');
  const { ctx, page } = await open(browser, DESKTOP, '/items/3118?champ=Karthus');
  const read = async () => ({
    value: num(await text(page, '[data-testid=detail-value]')),
    ult: num(await text(page, '[data-effect="ult-haste"] [data-testid=effect-gold]')),
    fit: (await page.locator('[data-effect="ult-haste"] [data-testid=effect-fit]').count()) ? await text(page, '[data-effect="ult-haste"] [data-testid=effect-fit]') : '(fit ×1.00)',
  });
  const k = await read();
  await shot(page, 'desktop-malignance-karthus');
  // switch through the UI, the way a visitor would: the "worth most / least to" chips or the picker
  await page.keyboard.press('c');
  await page.waitForFunction(() => document.activeElement && document.activeElement.matches('.champ-picker input'));
  await page.keyboard.type('anivia');
  await timed(page, 'champion switch on the item page', () => page.keyboard.press('Enter'), { budget: 100 });
  await page.waitForFunction(() => new URL(location.href).searchParams.get('champ') === 'Anivia');
  const a = await read();
  await shot(page, 'desktop-malignance-anivia');
  check('(a) Malignance’s ultimate-haste line: worth gold to Karthus, nothing to Anivia (her ultimate is a toggle)', k.ult >= 50 && a.ult === 0 && /×0\.00/.test(a.fit), `Karthus ${k.ult} g (${k.fit}) vs Anivia ${a.ult} g (${a.fit}); item totals for the record: Karthus ${k.value} g, Anivia ${a.value} g`);
  check('“worth most / least to” lists make the champion story discoverable', (await page.locator('[data-testid=worth-most] .champ-val').count()) === 5 && (await page.locator('[data-testid=worth-least] .champ-val').count()) === 5, `most: ${await text(page, '[data-testid=worth-most]')}`);
  await page.locator('[data-testid=worth-most] .champ-val').first().click();
  await page.waitForFunction(() => !['Anivia', 'Karthus'].includes(new URL(location.href).searchParams.get('champ')));
  check('clicking a champion chip switches the context', !!param(page, 'champ'), `now ${param(page, 'champ')}: ${await text(page, '[data-testid=detail-value]')}`);

  await go(page, '/items/3118');
  check('generic mode says who the passive is valued on', (await page.locator('[data-testid=reference-users] .champ-val').count()) >= 5 && /typical buyers/.test(await text(page, '[data-testid=reference-users]')), (await text(page, '[data-testid=reference-users]')).slice(0, 150));
  check('item detail reads efficiency against the class median', /vs median legendary/.test(await text(page, '[data-testid=detail-vs-par]')), await text(page, '[data-testid=detail-efficiency]'));

  // (b) a manaless champion shows mana at 0
  await go(page, '/champions/Garen');
  const manaFit = await text(page, '[data-testid=fit-table] tr[data-stat=mana] [data-testid=fit-value]');
  check('(b) Garen (no mana): mana fit is ×0.00 on the champion page', /×0\.00/.test(manaFit), `${manaFit} — ${await text(page, '[data-testid=fit-table] tr[data-stat=mana] .fit-reason')}`);
  await go(page, '/items/3118?champ=Garen');
  const manaFitItem = await text(page, '.ledger--stats tr[data-stat=mana] [data-testid=stat-fit]');
  const manaGold = await text(page, '.ledger--stats tr[data-stat=mana] td:last-child');
  check('(b) Garen: the 600 mana on Malignance is worth 0 g', manaFitItem === '×0.00' && num(manaGold) === 0, `fit ${manaFitItem}, value ${manaGold}`);
  await go(page, '/?champ=Garen&items=3118,3003&tab=stats');
  const manaBuild = await text(page, '[data-testid=stat-table] tr[data-stat=mana]');
  check('(b) Garen: mana is 0 in the build’s per-stat tab too', /×0\.00/.test(manaBuild), manaBuild);
  await go(page, '/items/2522?champ=Garen');
  const nu = await page.locator('[data-testid=not-usable]').count();
  check('requirement-gated effects read “not usable by Garen” with the reason, not ×0.00', nu >= 3 && /does not use mana/.test(await text(page, '[data-effect="ability-amp"]')) && (await page.locator('[data-effect="ability-amp"] [data-testid=effect-fit]').count()) === 0, `${nu} lines: ${(await text(page, '[data-effect="ability-amp"]')).slice(0, 110)}`);

  // costs are shown as costs
  await go(page, '/items/2522?champ=Karthus');
  const cost = await text(page, '[data-effect="mana-cost"] .effect__line');
  check('a cost effect (Actualizer: doubled mana costs) is tagged as a cost and never positive', /cost/.test(cost) && num(await text(page, '[data-effect="mana-cost"] [data-testid=effect-gold]')) <= 0, cost.slice(0, 140));
  await shot(page, 'desktop-item-cost-effect');

  // estimates are labelled and their rationale is reachable
  await go(page, '/items/3157');
  check('grade C is labelled “C est.” and the rationale is on the page', (await page.locator('.grade--c:has-text("est.")').count()) >= 1 && (await text(page, '.effect__why')).length > 60 && /of which estimates/.test(await text(page, '.legend')), (await text(page, '.effect__why')).slice(0, 110));
  await go(page, '/champions/Ashe');
  check('a utility ultimate is labelled as an estimate (“est.”) with its rationale', /est\./.test(await text(page, '[data-testid=utility-ult]')) && /Why:/.test(await text(page, '[data-testid=utility-ult]')), (await text(page, '[data-testid=utility-ult]')).slice(0, 130));
  await shot(page, 'desktop-champion-utility-ult');
  await go(page, '/champions/Ahri');
  const floor = await text(page, '[data-testid=fit-table] tr[data-stat=mana]');
  await go(page, '/items/3118?champ=Ahri');
  const floorItem = await text(page, '.ledger--stats tr[data-stat=mana] th');
  check('the mana out-of-fight floor is labelled as an estimate (“est.”), with its reason, on the champion and the item', /est\./.test(floor) && /assumed floor/.test(floor) && /est\./.test(floorItem) && /out-of-fight floor/.test(floorItem), `${floor.slice(0, 110)} … | ${floorItem.slice(0, 90)}`);
  const fitK = num((await (async () => { await go(page, '/champions/Karthus'); return text(page, '[data-testid=fit-table] tr[data-stat=ultimateHaste] [data-testid=fit-value]'); })()).replace('×', ''));
  await go(page, '/champions/Anivia');
  const fitA = num((await text(page, '[data-testid=fit-table] tr[data-stat=ultimateHaste] [data-testid=fit-value]')).replace('×', ''));
  check('champion profile: ultimate haste fit Karthus ≫ Anivia (toggle)', fitA <= 0.15 && fitK >= 5 * Math.max(fitA, 0.01), `Karthus ×${fitK}, Anivia ×${fitA}`);

  // champion page: fit columns are gold per point (not percent), playstyle default, kit notes and parse quality
  await go(page, '/champions/Jinx?champ=Jinx');
  const head = await text(page, '[data-testid=fit-table] thead');
  const adRow = await text(page, '[data-testid=fit-table] tr[data-stat=attackDamage]');
  check('champion page: reference columns are gold per point, with no percent sign', /g \/ pt here/i.test(head) && /g \/ pt typical/i.test(head) && !/%\s*$/.test(adRow) && !/\d%/.test(adRow.replace(/gains \d+% of/, '')), `${head} | ${adRow.slice(-40)}`);
  await go(page, '/champions/Ezreal?champ=Ezreal');
  await page.click('[data-testid=cchip-open]');
  const ezBasis = await text(page, '[data-testid=playstyle-basis]');
  check('Ezreal’s default playstyle is 85% damage and the basis reads well', /85%/.test(await text(page, '[data-testid=playstyle-value]')) && /85% damage/.test(await text(page, '[data-testid=champ-playstyle]')) && /class: marksman/.test(ezBasis) && /class: marksman/.test(await text(page, '[data-testid=champ-playstyle-basis]')), `“${ezBasis}” → ${await text(page, '[data-testid=playstyle-note]')}`);
  await go(page, '/?champ=Soraka');
  const sorakaEff = parseInt(await text(page, '[data-testid=hero-eff]'), 10);
  check('Soraka’s default enchanter build no longer reads above ~170%', sorakaEff > 60 && sorakaEff <= 170, `${sorakaEff}% (${await text(page, '[data-testid=hero-value]')} g, ${await text(page, '[data-testid=stage-label]')})`);
  await go(page, '/champions/Soraka');
  check('abilities paid for in health show the health cost (Soraka W)', /max health health|% max health/.test(await text(page, '[data-testid=cost-W]')) && /mana/.test(await text(page, '[data-testid=cost-W]')), await text(page, '[data-testid=cost-W]'));
  await go(page, '/items/6672');
  const kr = await text(page, '.pcard__text');
  check('level-range passive texts are formatted cleanly (no “(lvl 1-18)”)', !/\(lvl/.test(kr) && /150–200 \(melee, by level\) \/ 120–160 \(ranged, by level\)/.test(kr), kr.slice(0, 130));
  await go(page, '/champions/Jinx?champ=Jinx');
  check('champion page: default playstyle with its basis, parse quality and kit notes are shown', /85% damage/.test(await text(page, '[data-testid=champ-playstyle]')) && /Partially parsed/.test(await text(page, '.champ-head__meta')) && (await page.locator('.champ-side .notes li').count()) >= 2, await text(page, '.champ-side .notes'));
  await ctx.close();
}

async function consistency(browser) {
  section('One valuation path, playstyle, wrong builds, not-ownable items, no raw tokens');
  const { ctx, page } = await open(browser, DESKTOP, null);

  // (i) the item page and a one-item build show the same gold (same scenario on both)
  for (const [item, champ, name] of [[3118, 'Karthus', 'Malignance'], [3031, 'Jinx', 'Infinity Edge'], [3083, 'Garen', 'Warmog’s Armor']]) {
    await go(page, `/items/${item}?champ=${champ}&scn=mid-bruiser`);
    const onItem = num(await text(page, '[data-testid=detail-value]'));
    await go(page, `/?champ=${champ}&items=${item}&scn=mid-bruiser`);
    const inBuild = num(await text(page, '[data-testid=hero-value]'));
    const row = num(await text(page, '.btable tbody [data-testid=row-value]'));
    pairs.push(`${name} / ${champ}: item page ${onItem} g, one-item build ${inBuild} g`);
    check(`(i) ${name} for ${champ}: item page and one-item build agree to the gold`, onItem === inBuild && row === inBuild && onItem > 0, `item page ${onItem} g · build hero ${inBuild} g · build row ${row} g`);
  }

  // (ii) playstyle: changes an off-role item, neutral restores role-agnostic numbers, reset restores the default
  await go(page, '/items/3083?champ=Jinx');
  const val = async () => num(await text(page, '[data-testid=detail-value]'));
  const d0 = await val();
  const note = await text(page, '[data-testid=role-note]');
  await page.click('[data-testid=cchip-open]');
  check('(ii) an off-role item says why it is low: “playstyle takes N g off this item”', /Playstyle takes [\d,]+ g off this item for Jinx/.test(note) && /survivability counts at \d+%/.test(note), note.slice(0, 150));
  check('the context popover explains the playstyle control in one line and marks the default', /85%/.test(await text(page, '[data-testid=playstyle-value]')) && /default/.test(await text(page, '[data-testid=playstyle-value]')) && /scaled down/.test(await text(page, '[data-testid=playstyle-note]')), await text(page, '[data-testid=playstyle-note]'));
  await shot(page, 'desktop-item-playstyle');
  await page.locator('[data-testid=playstyle-slider]').focus();
  await timed(page, 'playstyle slider step re-values the page', () => page.keyboard.press('ArrowLeft'), { budget: 100 });
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowLeft');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('play') === '50');
  const d50 = await val();
  await page.click('[data-testid=playstyle-neutral]');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('play') === 'neutral');
  const dn = await val();
  const off = await page.locator('[data-testid=role-note-off]').count();
  const fresh = await open(browser, DESKTOP, '/items/3083?champ=Jinx&play=neutral');
  const dnFresh = num(await text(fresh.page, '[data-testid=detail-value]'));
  await fresh.ctx.close();
  await page.click('[data-testid=playstyle-neutral]');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('play') === null);
  const dBack = await val();
  check('(ii) playstyle moves the off-role item; “no role weighting” gives the role-agnostic number; turning it off restores the default', d50 > d0 * 1.2 && dn > d50 && off === 1 && dn === dnFresh && dBack === d0, `Warmog’s on Jinx: ${d0} g at 85% damage → ${d50} g at 50% → ${dn} g neutral (fresh load ${dnFresh}) → ${dBack} g back at default`);
  await go(page, '/items/3031?champ=Jinx');
  const ie0 = await val();
  await go(page, '/items/3031?champ=Jinx&play=neutral');
  check('(ii) an on-role item barely moves with role weighting off', Math.abs((await val()) - ie0) / ie0 < 0.05, `Infinity Edge on Jinx: ${ie0} g default, ${await val()} g neutral`);
  await go(page, '/items/3083?champ=Jinx&play=20');
  await page.click('[data-testid=cchip-open]');
  check('(ii) a custom playstyle is in the URL and can be reset', (await page.locator('[data-testid=playstyle-reset]').count()) === 1 && /20%/.test(await text(page, '[data-testid=playstyle-value]')));
  await page.click('[data-testid=playstyle-reset]');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('play') === null);

  // (iii) a deliberately wrong build reads clearly below the right one
  const read = async (items) => { await go(page, `/?champ=Jinx&items=${items}`); return { eff: parseInt(await text(page, '[data-testid=hero-eff]'), 10), value: num(await text(page, '[data-testid=hero-value]')), cost: num(await text(page, '[data-testid=hero-cost]')), reading: (await page.locator('[data-testid=sum-champ]').count()) ? await text(page, '[data-testid=sum-champ]') : '' }; };
  const crit = await read('6672,3006,3031,3046,3036,3072');
  await shot(page, 'desktop-wb-jinx-crit');
  const tank = await read('3068,3111,3075,3084,3083,3065');
  await shot(page, 'desktop-wb-jinx-tank');
  const roleRows = await page.locator('[data-testid=row-role]').count();
  check('(iii) full tank on Jinx reads clearly below her crit build', crit.eff > tank.eff + 40 && tank.eff < 100, `crit ${crit.eff}% (${crit.value} g for ${crit.cost} g) vs tank ${tank.eff}% (${tank.value} g for ${tank.cost} g)`);
  check('(iii) the tank build says why: “Jinx gets less out of them”, with the playstyle share, and the rows it hits are tagged', /Jinx gets less out of them/.test(tank.reading) && /playstyle −[\d,]+/.test(tank.reading) && roleRows >= 3, `${roleRows} rows tagged · ${tank.reading}`);
  check('the crit build shows at a glance why a carry reads above the generic figure', /Jinx gets more out of them/.test(crit.reading), crit.reading);

  // (iv) a duplicate unique item is not ownable: zero value, cost not counted, reason shown
  await go(page, '/?champ=Ezreal&items=3078,3078,3031');
  const dupRow = page.locator('.btable tbody tr').nth(1);
  const dupText = ((await dupRow.textContent()) || '').replace(/\s+/g, ' ');
  check('(iv) a duplicate unique item shows as not ownable, with zero value and its cost left out', (await dupRow.getAttribute('data-not-ownable')) === 'true' && /only one Trinity Force can be owned/.test(dupText) && num(await dupRow.locator('[data-testid=row-value]').textContent()) === 0 && num(await text(page, '[data-testid=hero-cost]')) === 3333 + 3500, `${dupText.slice(0, 120)} · gold spent ${await text(page, '[data-testid=hero-cost]')}`);
  await shot(page, 'desktop-wb-not-ownable');

  // (v) no raw data tokens anywhere in rendered text (closed "how we valued it" steps included)
  const RAW = /(\b[a-z]+[A-Z][A-Za-z]*:(total|bonus|base)\b|\{[0-9a-f]{6,}\}|\b(abilityPower|attackDamage|maxHealth|bonusHealth|magicResist|attackSpeedPercent|armorShredPercent|mrShredFlat)\b|resource\(|@[A-Za-z]+@|\{\{|undefined|NaN|\[object)/;
  const scan = async (url) => { await go(page, url); const t = await page.evaluate(() => document.querySelector('main').textContent); const m = RAW.exec(t); return m ? `${url}: “…${t.slice(Math.max(0, m.index - 40), m.index + 40).replace(/\s+/g, ' ')}…”` : null; };
  const bad = [];
  for (const u of ['/items?cls=all&nr=1', '/items?cls=all&nr=1&champ=Jinx', '/?champ=Ezreal&items=3078,3100,3078,3031,3033,3036', '/?champ=Jinx&items=6672,3006,3031,3046,3036,3072&tab=stats', '/methodology']) { const r = u === '/methodology' ? null : await scan(u); if (r) bad.push(r); }
  const ITEMS = [3118, 2522, 6672, 3153, 3078, 3084, 6653, 3094, 3504, 3071, 3157, 3065, 3031, 3083, 3100, 3033, 3165, 3075, 2520, 3089];
  for (const [i, id] of ITEMS.entries()) { const r = await scan(`/items/${id}${i % 2 ? '?champ=Jinx' : ''}`); if (r) bad.push(r); }
  const CHAMPS = ['Jinx', 'Karthus', 'Anivia', 'Garen', 'Ashe', 'Ezreal', 'Soraka', 'Kassadin', 'Ahri', 'Yuumi'];
  for (const c of CHAMPS) { const r = await scan(`/champions/${c}`); if (r) bad.push(r); }
  check('(v) no raw tokens (“abilityPower:total”, “{8b55a7b3}”, undefined, NaN) in the table, 2 builds, 20 item pages and 10 champion pages', bad.length === 0, bad.slice(0, 4).join(' || '));
  // a dozen passive texts read as player language
  await go(page, '/items/3118');
  const mal = await text(page, '.pcard__text >> nth=1');
  await go(page, '/items/6672');
  const kra = await text(page, '.pcard__text');
  check('passive texts are in player language', /60 \+ 5% AP magic damage per second/.test(mal) && /bonus physical damage On-Hit/.test(kra), `${mal.slice(0, 90)} | ${kra.slice(0, 70)}`);
  const lvl = [];
  for (const id of [6672, 3072, 3087, 3155, 3181, 3302, 3173]) { await go(page, `/items/${id}`); if (/\(lvl/.test(await page.evaluate(() => document.querySelector('main').textContent))) lvl.push(id); }
  check('no “(lvl 1-18)” left in the passive texts of seven items that have level ranges', lvl.length === 0, lvl.join(', '));
  await ctx.close();
}

async function build(browser) {
  section('Build tester: auto stage, keyboard build, remove/undo/reorder, warnings, swap, share');
  const { ctx, page } = await open(browser, DESKTOP, '/');
  check('a fresh device opening / gets the question “Who are you playing?” and no champion is written', !param(page, 'champ') && (await page.locator('[data-testid=first-visit]').count()) === 1, page.url());
  await go(page, '/?champ=Jinx&items=6672,3006,3031,3046');
  const stage = async () => ({ auto: await page.getAttribute('[data-testid=stage]', 'data-auto'), phase: await page.getAttribute('[data-testid=stage]', 'data-phase'), note: await text(page, '[data-testid=stage-note]'), hero: await text(page, '[data-testid=hero-stage]') });
  let s = await stage();
  check('(e) the fight stage is auto-selected from the build’s cost and says so', s.auto === 'true' && s.phase === 'late' && /auto-selected/.test(s.note) && /auto/.test(s.hero) && param(page, 'scn') === null, `${s.hero} — ${s.note}`);
  check('the stage selector offers four stages plus Auto, incl. “Full”', (await page.locator('[data-testid=stage] [role=radio]').allTextContents()).join('|') === 'Auto|Early|Mid|Late|Full');
  check('hero reads efficiency against the par for these items', /vs par/.test(await text(page, '[data-testid=hero-vs-par]')), `${await text(page, '[data-testid=hero-value]')} g, ${await text(page, '[data-testid=hero-eff]')}`);
  await shot(page, 'desktop-wb-default');
  for (const [items, want, label] of [['6672', 'early', 'Early game (level 6) vs bruiser'], ['6672,3006,3031', 'mid', 'Mid game (level 11) vs bruiser'], ['6672,3006,3031,3046,3036', 'late', 'Late game (level 16) vs bruiser'], ['6672,3006,3031,3046,3036,3072', 'full', 'Full build (level 18) vs bruiser']]) {
    await go(page, `/?champ=Jinx&items=${items}`);
    s = await stage();
    const shown = await text(page, '[data-testid=stage-label]');
    const engineStage = await page.getAttribute('[data-testid=stage]', 'data-stage');
    check(`(e) auto stage for a ${await text(page, '[data-testid=hero-cost]')} build → ${want}: the label is the engine’s BuildValuation.stage`, s.auto === 'true' && s.phase === want && shown === label && engineStage === `${want}-bruiser` && new RegExp(want === 'full' ? 'full build' : want).test(s.hero) && /18|16|11|6/.test(await page.inputValue('[data-testid=lo-level] input')), `stage.label “${shown}” · hero “${s.hero}” · level ${await page.inputValue('[data-testid=lo-level] input')}`);
  }
  await go(page, '/?champ=Jinx&items=6672,3006,3031,3046,3036,3072&scn=auto-tank');
  check('auto stage keeps the chosen target: six items vs tank → full-tank', (await page.getAttribute('[data-testid=stage]', 'data-stage')) === 'full-tank' && (await text(page, '[data-testid=stage-label]')) === 'Full build (level 18) vs tank');
  await go(page, '/?champ=Jinx&items=6672,3006,3031,3046,3036,3072');
  // the hero takes the number apart: stats + passives = typical buyer, ± champion = total
  const part = async (id) => num((await text(page, `[data-testid=${id}] .sum__num`)).split('g')[0]);
  const sum = { stats: await part('sum-stats'), passives: await part('sum-passives'), generic: await part('sum-generic'), champ: await part('sum-champ'), total: num(await text(page, '[data-testid=hero-value]')) };
  heroSix.push(`hero: ${sum.total} g for Jinx · spent ${await text(page, '[data-testid=hero-cost]')} · ${await text(page, '[data-testid=hero-eff]')} · ${await text(page, '[data-testid=hero-sum]')}`);
  check('hero decomposition: stats at wiki prices + passives = typical buyer; + what Jinx gets beyond = the headline', Math.abs(sum.stats + sum.passives - sum.generic) <= 2 && Math.abs(sum.generic + sum.champ - sum.total) <= 2 && sum.champ > 1000, `${sum.stats} + ${sum.passives} = ${sum.generic}; + ${sum.champ} = ${sum.total}`);
  // override: a full build judged mid game reads too high, and the engine says so
  const lateEff = await text(page, '[data-testid=hero-eff]');
  await page.click('[data-testid=stage] [role=radio]:text-is("Mid")');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('scn') === 'mid-bruiser');
  s = await stage();
  const warn = await text(page, '[data-testid=build-warnings]');
  const banner = (await page.locator('[data-testid=overstated]').count()) ? await text(page, '[data-testid=overstated]') : '';
  check('(e) the user can override the stage; the engine’s warning is surfaced prominently (banner over the results + hero tag)', s.auto === 'false' && s.phase === 'mid' && /pick a later preset/.test(warn) && /overstated/i.test(banner) && /pick a later preset/.test(banner) && (await page.locator('[data-testid=hero-overstated]').count()) === 1, `late ${lateEff} → mid ${await text(page, '[data-testid=hero-eff]')} · ${banner.slice(0, 130)}`);
  await shot(page, 'desktop-wb-stage-override');
  await page.click('[data-testid=overstated] .btn');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('scn') === null);
  check('(e) “Use the automatic stage” restores it and the banner goes away', (await stage()).auto === 'true' && (await stage()).phase === 'full' && (await page.locator('[data-testid=overstated]').count()) === 0);
  await page.click('[data-testid=stage] [role=radio]:text-is("Full")');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('scn') === 'full-bruiser');
  check('the Full stage can be selected by hand', (await stage()).auto === 'false' && (await stage()).phase === 'full' && (await page.inputValue('[data-testid=lo-level] input')) === '18');
  await page.click('[data-testid=stage] [role=radio]:text-is("Auto")');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('scn') === null);

  // (e) best swap for a full build
  await page.keyboard.press('4');
  await page.waitForSelector('[data-testid=swap-table]');
  const swapRows = await page.locator('[data-testid=swap-row]').count();
  // the workbench shows the headline value on the Value tab: read it there and come back
  const valueOf = async () => { const t = param(page, 'tab'); await page.click('[data-testid=wbtab-value]'); const v = num(await text(page, '[data-testid=hero-value]')); if (t) { await page.click(`[data-testid=wbtab-${t}]`); await page.waitForTimeout(80); } return v; };
  const v0 = await valueOf();
  await page.waitForSelector('[data-testid=swap-row]');
  const gain = num(await text(page, '[data-testid=swap-row] [data-testid=swap-gold]'));
  const what = `${await text(page, '[data-testid=swap-row] th .itemcell__name')} → ${await text(page, '[data-testid=swap-row] td .itemcell__name')}`;
  const swapParts = await page.locator('[data-testid=swap-row]').evaluateAll((rows) => rows.map((r) => ({ own: Number(r.querySelector('[data-testid=row-own]').dataset.own), rest: Number(r.querySelector('[data-testid=row-rest]').dataset.rest), total: Number(r.querySelector('[data-testid=swap-gold]').dataset.total), text: r.textContent.replace(/\s+/g, ' ').trim() })));
  check('swap rows show the new item’s own value and “the rest”, and the two sum to gold gained', swapParts.length >= 3 && swapParts.every((p) => Math.abs(p.own + p.rest - p.total) <= 1) && /Own value/.test(await text(page, '[data-testid=swap-note]')), swapParts.slice(0, 1).map((p) => `${p.own} + ${p.rest} = ${p.total}`).join(''));
  for (const p of swapParts.slice(0, 3)) heroSix.push(`swap: ${p.text}`);
  await shot(page, 'desktop-wb-best-swap');
  const items0 = param(page, 'items');
  await page.locator('[data-testid=swap-do]').first().click();
  await page.waitForFunction((i) => new URL(location.href).searchParams.get('items') !== i, items0);
  const v1 = await valueOf();
  check('(e) best swap (engine.rankSwaps): a full build gets ranked single-item swaps, and applying one adds the promised value', swapRows >= 1 && Math.abs(v1 - v0 - gain) <= 2 && itemCount(page) === 6, `${swapRows} rows; ${what}: ${v0} + ${gain} → ${v1}`);
  await page.click('[data-testid=toast-action]');
  await page.waitForFunction((i) => new URL(location.href).searchParams.get('items') === i, items0);
  check('the swap can be undone', (await valueOf()) === v0);
  await page.waitForSelector('[data-testid=swap-row]');
  await page.click('.tabpanel [role=radio]:text-is("Top swaps")');
  await page.waitForTimeout(200);
  check('“Top swaps” ranks swaps whichever item they replace', (await page.locator('[data-testid=swap-row]').count()) >= 3);
  await timed(page, 'best-swap tab recomputes (6 × every candidate)', () => page.click('.tabpanel [role=radio]:text-is("All items")'), { budget: 400 });
  await timed(page, 'picker opens on a full build (marginal value of every item)', () => page.click('[data-slot="2"] .slot__main'), { budget: 150 });
  await page.waitForSelector('[data-testid=item-picker]');
  await shot(page, 'desktop-wb-picker-full');
  await page.keyboard.press('Escape');
  await page.keyboard.press('c');
  await page.waitForFunction(() => document.activeElement && document.activeElement.matches('.champ-picker input'));
  await page.keyboard.type('garen');
  await timed(page, 'champion switch on the build page (swap tab open)', () => page.keyboard.press('Enter'), { budget: 400 });
  await page.waitForFunction(() => new URL(location.href).searchParams.get('champ') === 'Garen');

  // six items with the keyboard only (the champion explicit: /build no longer writes one)
  await go(page, '/?champ=Jinx');
  await page.click('button:text-is("Clear")');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('items') === '');
  check('clear empties the build; the stage is still the engine’s answer for an empty build', (await page.locator('.slot--filled').count()) === 0 && (await stage()).auto === 'true' && (await stage()).phase === ((await page.getAttribute('[data-testid=stage]', 'data-stage')) || '').split('-')[0]);
  await shot(page, 'desktop-wb-empty');
  await page.locator('[data-slot="0"] .slot__main').focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement && document.activeElement.matches('[data-testid=picker-search]'));
  const queries = ['kraken', 'berserker', 'infinity', 'phantom', 'lord dom', 'bloodth'];
  for (const [i, q] of queries.entries()) {
    await page.keyboard.type(q);
    if (i === 2) { await page.waitForTimeout(150); await shot(page, 'desktop-wb-picker'); }
    if (i === 3) await timed(page, 'picker: Enter adds the item and re-values the build', () => page.keyboard.press('Enter'), { budget: 150 });
    else await page.keyboard.press('Enter');
    await page.waitForFunction((n) => (new URL(location.href).searchParams.get('items') || '').split(',').filter(Boolean).length === n, i + 1);
  }
  await page.waitForSelector('[data-testid=item-picker]', { state: 'detached' });
  const ids = (param(page, 'items') || '').split(',');
  check('six items built via the docked picker with the keyboard; it closes itself when full', ids.join() === '6672,3006,3031,3046,3036,3072', ids.join());
  const full = await text(page, '[data-testid=hero-value]');
  await shot(page, 'desktop-wb-six');

  await page.locator('[data-slot="2"]').hover();
  await page.click('[data-testid=remove-2]');
  await page.waitForFunction(() => (new URL(location.href).searchParams.get('items') || '').split(',').length === 5);
  const filled = await page.locator('.slot').evaluateAll((els) => els.map((e) => e.classList.contains('slot--filled')));
  check('remove compacts the slots and offers undo', filled.join() === 'true,true,true,true,true,false' && (await page.locator('[data-testid=toast-action]').count()) === 1, filled.join());
  await page.click('[data-testid=toast-action]');
  await page.waitForFunction(() => (new URL(location.href).searchParams.get('items') || '').split(',').length === 6);
  check('undo (toast) restores the build', param(page, 'items') === ids.join() && (await text(page, '[data-testid=hero-value]')) === full);
  await page.locator('[data-slot="5"] .slot__main').focus();
  await page.keyboard.press('Delete');
  await page.waitForFunction(() => (new URL(location.href).searchParams.get('items') || '').split(',').length === 5);
  await page.keyboard.press('Control+z');
  await page.waitForFunction(() => (new URL(location.href).searchParams.get('items') || '').split(',').length === 6);
  check('Delete removes the focused slot, Ctrl+Z undoes it', param(page, 'items') === ids.join());
  await page.locator('[data-slot="0"] .slot__main').focus();
  await page.keyboard.press('Shift+ArrowRight');
  await page.waitForFunction(() => (new URL(location.href).searchParams.get('items') || '').startsWith('3006,6672'));
  const box0 = await page.locator('[data-slot="0"]').boundingBox();
  const box3 = await page.locator('[data-slot="3"]').boundingBox();
  await page.mouse.move(box0.x + 30, box0.y + 30); await page.mouse.down();
  await page.mouse.move(box3.x + 20, box3.y + 30, { steps: 8 }); await page.mouse.move(box3.x + 32, box3.y + 32, { steps: 3 }); await page.mouse.up();
  await page.waitForTimeout(250);
  check('reorder with Shift+→ and by drag and drop', (param(page, 'items') || '').split(',')[3] === '3006', param(page, 'items'));

  await page.keyboard.press('3');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('tab') === 'stats');
  check('per-stat tab: diverging bars and a verdict', (await page.locator('.stable .diverge').count()) >= 4 && (await page.locator('.stat-verdict').count()) === 1, await text(page, '.stat-verdict'));
  await shot(page, 'desktop-wb-per-stat');
  await page.click('[data-testid=remove-5]', { force: true });
  await page.keyboard.press('4');
  await page.waitForSelector('[data-testid=next-table]');
  const nextNames = await page.locator('[data-testid=next-table] .itemcell__name').evaluateAll((els) => els.map((e) => e.textContent));
  const perGold = await page.locator('[data-testid=next-per-gold]').evaluateAll((els) => els.map((e) => parseInt(e.textContent, 10)));
  check('next item: explains own value vs the effect on the other items, says it is not a recommendation and what it is sorted by (per gold by default)', (await page.getAttribute('[data-testid=next-table]', 'data-sort')) === 'goldPerGold' && perGold.every((v, i) => i === 0 || perGold[i - 1] >= v) && /Own value is what the item itself is worth to Jinx/.test(await text(page, '[data-testid=next-note]')) && /not a recommendation/.test(await text(page, '[data-testid=next-note]')) && /Sorted by gold added per gold spent/.test(await text(page, '[data-testid=next-sorted]')) && /Per gold ▼/i.test(await text(page, '[data-testid=next-table] thead')), `${nextNames.slice(0, 3).join(', ')} · ${perGold.slice(0, 5).join('% ≥ ')}%`);
  const nextParts = await page.locator('[data-testid=next-row]').evaluateAll((rows) => rows.map((r) => ({ own: Number(r.querySelector('[data-testid=row-own]').dataset.own), rest: Number(r.querySelector('[data-testid=row-rest]').dataset.rest), total: Number(r.querySelector('[data-testid=next-gold]').dataset.total), text: r.textContent.replace(/\s+/g, ' ').trim() })));
  check('next-item rows show own value and the interaction part, and the two sum to gold added', nextParts.length >= 5 && nextParts.every((p) => Math.abs(p.own + p.rest - p.total) <= 1) && nextParts[0].rest > 500 && /makes your other 5 items worth more/.test(nextParts[0].text), nextParts.slice(0, 2).map((p) => `${p.own} + ${p.rest} = ${p.total}`).join(' · '));
  for (const p of nextParts.slice(0, 3)) heroSix.push(`next (5 items): ${p.text}`);
  check('next item: free upgrades are never listed', !nextNames.some((n) => /Bloodsong|Celestial|Dream Maker|Solstice|Realmspike|Crimson Lucidity|Gunmetal|Muramana/.test(n)));
  await shot(page, 'desktop-wb-next-item');
  await page.click('.tabpanel [role=radio]:text-is("Most value")');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('by') === 'gold');
  const golds = await page.locator('[data-testid=next-gold]').evaluateAll((els) => els.map((e) => Number(e.textContent.replace(/[^\d]/g, ''))));
  check('next item: “Most value” re-sorts by gold added (and is in the URL)', golds.every((v, i) => i === 0 || golds[i - 1] >= v), golds.slice(0, 5).join(' ≥ '));
  await page.click('.tabpanel [role=radio]:text-is("Best value per gold")');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('by') === null);
  await page.locator('[data-testid=next-add]').first().click();
  await page.waitForFunction(() => (new URL(location.href).searchParams.get('items') || '').split(',').length === 6);
  check('best next item: one-click add fills the free slot', (await page.locator('.slot--filled').count()) === 6, `added ${nextNames[0]}`);

  await page.click('[data-testid=lo-pin]');
  await page.locator('[data-slot="5"]').hover();
  await page.click('[data-testid=remove-5]');
  await page.keyboard.press('1');
  await page.waitForSelector('[data-testid=hero-compare]');
  check('compare: pinned build B shown against the edited build', /g/.test(await text(page, '[data-testid=hero-compare]')), await text(page, '[data-testid=hero-compare]'));
  await shot(page, 'desktop-wb-compare');

  await page.keyboard.press('1');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('tab') === null);
  const url = page.url();
  const hero = await text(page, '[data-testid=hero-value]');
  const fresh = await open(browser, DESKTOP, url.replace(BASE, ''));
  check('shared build URL gives the same state in a fresh context', (await text(fresh.page, '[data-testid=hero-value]')) === hero && (await fresh.page.locator('.slot--filled').count()) === 5 && fresh.page.url() === url, `${await text(fresh.page, '[data-testid=hero-value]')} vs ${hero}`);
  await fresh.ctx.close();

  await go(page, '/?champ=Ezreal&items=3078,3100,3078,3031,3033,3036');
  const warns = await page.locator('[data-testid=build-warnings] li').count();
  const wtxt = await text(page, '[data-testid=build-warnings]');
  check('item-limit and duplicate notices use the engine’s own readable reasons, each once', warns >= 3 && warns <= 5 && !/\{[0-9a-f]{6,}\}/.test(wtxt) && /only one Trinity Force can be owned/.test(wtxt) && /only one Spellblade \(Sheen\) item/.test(wtxt) && (await page.locator('[data-testid=row-not-ownable]').count()) === 3, `${warns} notices: ${wtxt.slice(0, 170)}`);
  await shot(page, 'desktop-wb-warnings');
  await page.locator('.btable tbody tr').first().click();
  await page.waitForSelector('[data-testid=item-drawer]');
  check('per-item row opens the item drawer', param(page, 'item') === '3078');
  await shot(page, 'desktop-wb-drawer');
  await ctx.close();

  // (the build intro was deleted in Phase 3b; the workbench asks one question instead)
  const first = await open(browser, DESKTOP, '/', { intro: true });
  check('first visit to / asks who you are playing', (await first.page.locator('[data-testid=first-visit]').count()) === 1);
  for (const [w, u] of [[1024, '/'], [768, '/'], [768, '/items'], [1024, '/items']]) {
    await first.page.setViewportSize({ width: w, height: 900 });
    await go(first.page, u);
    const o = await overflow(first.page);
    check(`first visit ${u} @${w}: no horizontal scroll`, o.sw <= o.iw, `${o.sw} vs ${o.iw} ${o.bad}`);
  }
  await first.ctx.close();
  const firstPhone = await open(browser, PHONE, '/', { intro: true });
  const fo = await overflow(firstPhone.page);
  check('first visit on a phone: the question fits 360 px', (await firstPhone.page.locator('[data-testid=first-visit]').count()) === 1 && fo.sw <= fo.iw, `${fo.sw} vs ${fo.iw} ${fo.bad}`);
  await shot(firstPhone.page, 'mobile-workbench-first-visit');
  await firstPhone.ctx.close();
}

async function pages(browser) {
  section('Item page, guide, meta tags, static files, CSP');
  const { ctx, page } = await open(browser, DESKTOP, '/items/3157?champ=Karthus');
  const v0 = await text(page, '[data-testid=detail-value]');
  await page.locator('[data-testid=tunable-slider]').first().focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(300);
  const v1 = await text(page, '[data-testid=detail-value]');
  check('item page: slider changes the total value', v0 !== v1 && (await page.locator('[data-testid=passive-card]').count()) >= 1, `${v0} → ${v1}`);
  await shot(page, 'desktop-item-tuned');
  await page.click('.tun .link:text-is("reset")');
  await page.waitForTimeout(300);
  check('reset returns to the default and clears the URL', (await text(page, '[data-testid=detail-value]')) === v0 && ![...new URL(page.url()).searchParams.keys()].some((k) => k.startsWith('t.')), page.url().split('?')[1]);

  await go(page, '/items/3340');
  check('(d) item page of a cost-0 item: efficiency “n/a” with the cost note', /^n\/a/.test(await text(page, '[data-testid=detail-efficiency]')) && /Costs nothing/.test(await text(page, '[data-testid=costnote]')), `${await text(page, '[data-testid=detail-efficiency]')} · ${await text(page, '[data-testid=costnote]')}`);
  await go(page, '/items/3877');
  check('item page of a free upgrade: “not ranked” with the cost note, no class-median verdict', /Not ranked/.test(await text(page, '[data-testid=costnote]')) && (await page.locator('[data-testid=detail-vs-par]').count()) === 0, `${await text(page, '[data-testid=detail-efficiency]')} · ${(await text(page, '[data-testid=costnote]')).slice(0, 90)}`);
  await shot(page, 'desktop-item-not-ranked');

  await go(page, '/methodology#how-to-read-an-efficiency-number');
  check('/methodology#… lands on /guide#… (the old link keeps its section)', new URL(page.url()).pathname === '/guide' && new URL(page.url()).hash === '#how-to-read-an-efficiency-number');
  const h2s = await page.locator('.prose h2').evaluateAll((els) => els.map((e) => e.textContent));
  check('the guide has the user-facing sections, and the engine’s model.md in the appendix, incl. “How to read an efficiency number”', h2s.includes('How to read an efficiency number') && h2s.some((h) => /Known limitations/.test(h)) && h2s.length >= 14 && (await page.locator('.prose table').count()) >= 6 && /endorsed by Riot Games/.test(await text(page, '#legal + p')), `${h2s.length} sections, ${await page.locator('.prose table').count()} tables`);
  const lim = await page.locator('[data-testid=limits] > ul > li').count();
  check('the guide has one merged “Known limitations” list (12 shown, the rest one click away), pulled from the model text', lim >= 8 && lim <= 12 && /Carries read high/.test(await text(page, '[data-testid=limits]')) && /and \d+ more/.test(await text(page, '[data-testid=limits]')) && /model, not match data/.test(await text(page, '[data-testid=limits]')), `${lim} limitations: ${(await text(page, '[data-testid=limits] li')).slice(0, 110)}`);
  check('the footer carries the “beta — a model, not match data” marker linking to the limitations (moved from the header, Phase 1)', /Beta/i.test(await text(page, '[data-testid=beta]')) && /model, not match data/.test(await text(page, '[data-testid=beta]')) && /#known-limitations$/.test(await page.getAttribute('[data-testid=beta]', 'href')));
  check('deep link lands on the section', (await page.evaluate(() => Math.abs(document.getElementById('how-to-read-an-efficiency-number').getBoundingClientRect().top))) < 200);
  check('no unrendered markdown leaks into the page', !(await page.evaluate(() => /(^|\s)(\*\*|##\s|\|---)/.test(document.querySelector('.prose').innerText))));
  await shot(page, 'desktop-guide-how-to-read');
  await go(page, '/methodology#8-effect-values-effects-ts');
  await page.waitForTimeout(300);
  check('an old link into the model opens the appendix at that section', (await page.locator('[data-testid=appendix][open]').count()) === 1 && (await page.evaluate(() => Math.abs(document.getElementById('model-8-effect-values-effects-ts').getBoundingClientRect().top))) < 200);
  await go(page, '/guide');
  check('the appendix (full model, stat prices, presets, data sources) is collapsed by default', (await page.locator('[data-testid=appendix]:not([open])').count()) === 1 && (await page.locator('[data-testid=appendix] #live-stat-prices').count()) === 1 && (await page.locator('[data-testid=appendix] #scenario-presets').count()) === 1 && (await page.locator('[data-testid=appendix] #data-sources').count()) === 1);
  check('footer carries the patch and the Riot disclaimer', /Patch \d+\.\d+/.test(await text(page, '.footer__row')) && /isn.t endorsed by Riot Games/.test(await text(page, '.footer__legal')));

  // per-route titles and descriptions while navigating in the app
  const meta = async () => page.evaluate(() => ({ t: document.title, d: document.querySelector('meta[name=description]').content, og: document.querySelector('meta[property="og:title"]').content, c: document.querySelector('link[rel=canonical]').href, r: document.querySelector('meta[name=robots]').content }));
  const seen = [];
  for (const u of ['/', '/items', '/items/3118', '/champions/Karthus', '/guide', '/nope']) { await go(page, u); seen.push(await meta()); }
  check('every route sets its own <title>, description, og:title and canonical', new Set(seen.map((m) => m.t)).size === 6 && seen.every((m) => m.t === m.og && m.t.includes('Gold Value')) && /Malignance/.test(seen[2].t) && /Karthus/.test(seen[3].t) && seen[0].c.endsWith('/') && seen[1].c.endsWith('/items') && seen[5].r === 'noindex' && seen[0].r !== 'noindex', seen.map((m) => m.t).join(' | '));

  // what a crawler or link preview gets without running scripts, and the static files
  const raw = async (u) => { const r = await page.request.get(BASE + u); return { status: r.status(), type: r.headers()['content-type'] || '', csp: r.headers()['content-security-policy'] || '', body: await r.text() }; };
  const shell = await raw('/items/3118');
  const idx = await raw('/');
  check('static shells: /items/3118 is served with its own title, description and og tags', /<title>Malignance — gold value and efficiency — Gold Value<\/title>/.test(shell.body) && /og:url" content="https:\/\/lol\.stragas\.com\/items\/3118"/.test(shell.body) && /og:image" content="https:\/\/lol\.stragas\.com\/og\.png"/.test(shell.body));
  check('the document is served with the production Content-Security-Policy (and the app ran under it)', /default-src 'none'/.test(idx.csp) && /script-src 'self'/.test(idx.csp) && !/unsafe-eval/.test(idx.csp), idx.csp);
  check('index.html has no inline scripts and references only same-origin assets', !/<script(?![^>]*\ssrc=)[^>]*>/.test(idx.body) && !/(src|href)="https?:\/\/(?!lol\.stragas\.com)/.test(idx.body));
  const robots = await raw('/robots.txt'); const sitemap = await raw('/sitemap.xml'); const fav = await raw('/favicon.svg'); const og = await page.request.get(BASE + '/og.png');
  check('robots.txt, sitemap.xml, favicon and og image are served', robots.status === 200 && /Sitemap: https:\/\/lol\.stragas\.com\/sitemap\.xml/.test(robots.body) && (sitemap.body.match(/<loc>/g) || []).length === 394 && fav.status === 200 && /svg/.test(fav.type) && og.status() === 200 && /png/.test(og.headers()['content-type']), `${(sitemap.body.match(/<loc>/g) || []).length} sitemap URLs`);
  const assets = [...idx.body.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
  check('entry assets are content-hashed (safe to cache forever)', assets.length >= 2 && assets.every((a) => /-[\w-]{8}\.(js|css)$/.test(a)), assets.join(' '));
  check('no source maps are shipped', !fs.readdirSync(path.join(__dirname, '..', 'dist', 'assets')).some((f) => f.endsWith('.map')));
  await ctx.close();
}

async function damage(browser) {
  section('Damage vs a target dummy');
  const { ctx, page } = await open(browser, DESKTOP, '/champions/Jinx/damage?dt=practice');
  const vals = (type) => page.locator(`[data-testid=ability-cards] [data-type=${type}] [data-testid=line-after]`).evaluateAll((els) => els.map((e) => Number(e.textContent.replace(/[^\d.]/g, ''))));
  const setField = async (param, v) => { const inp = page.locator(`[data-testid="dummy-${param}"] input`); await inp.fill(String(v)); await inp.press('Enter'); await page.waitForFunction((p) => new URL(location.href).searchParams.has(p), param); await page.waitForTimeout(80); };
  const p0 = await vals('physical'), m0 = await vals('magic');
  check('the old damage link lands on the workbench’s “One cast each”: ability cards and the auto attack on a 0/0 practice dummy', (await page.locator('[data-testid^=card-]').count()) >= 5 && p0.length > 0 && m0.length > 0 && /100%/.test(await text(page, '[data-testid=mitigation]')), `${p0.length} physical, ${m0.length} magic lines; ${await text(page, '[data-testid=mitigation]')}`);
  await shot(page, 'desktop-wb-cast-jinx-practice');
  await timed(page, 'damage view recomputes on a dummy field change', async () => { const inp = page.locator('[data-testid="dummy-d.ar"] input'); await inp.fill('150'); await inp.press('Enter'); }, { budget: 100 });
  await page.waitForFunction(() => new URL(location.href).searchParams.get('d.ar') === '150');
  const p1 = await vals('physical'), m1 = await vals('magic');
  check('more armor lowers every physical line and no magic line', p1.every((v, i) => v < p0[i] || p0[i] === 0) && p1.some((v, i) => v < p0[i]) && m1.join() === m0.join() && (await page.locator('[data-testid=dummy-custom]').count()) === 1, `physical ${p0.slice(0, 3).join('/')} → ${p1.slice(0, 3).join('/')}; magic ${m0.join('/')} → ${m1.join('/')}`);
  await setField('d.mr', 150);
  const p2 = await vals('physical'), m2 = await vals('magic');
  check('more magic resist lowers every magic line and no physical line', m2.every((v, i) => v < m1[i] || m1[i] === 0) && m2.some((v, i) => v < m1[i]) && p2.join() === p1.join(), `magic ${m1.join('/')} → ${m2.join('/')}`);
  check('the mitigation sentence follows the dummy', /Takes 40% of physical and 40% of magic damage/.test(await text(page, '[data-testid=mitigation]')), await text(page, '[data-testid=mitigation]'));
  await page.click('[data-testid=dummy-reset]');
  await page.waitForFunction(() => !new URL(location.href).searchParams.has('d.ar'));
  check('Reset restores the preset dummy', (await vals('physical')).join() === p0.join() && (await page.locator('[data-testid=dummy-custom]').count()) === 0);

  await go(page, '/champions/Garen/damage?dt=practice');
  const t0 = await page.locator('[data-testid=card-R] [data-type=true] [data-testid=line-after]').allTextContents();
  await setField('d.ar', 300); await setField('d.mr', 300);
  const t1 = await page.locator('[data-testid=card-R] [data-type=true] [data-testid=line-after]').allTextContents();
  check('true damage is unchanged by armor and magic resist (Garen R)', t0.length > 0 && t0.join() === t1.join(), `${t0.join()} → ${t1.join()}`);
  await setField('d.cur', 30);
  const t2 = await page.locator('[data-testid=card-R] [data-type=true] [data-testid=line-after]').allTextContents();
  check('a missing-health execute grows as the dummy’s current health drops (Garen R at 30%)', num(t2.join('+').split('+').reduce((a, b) => a + num(b), 0)) > num(t1.join('+').split('+').reduce((a, b) => a + num(b), 0)), `${t1.join(' + ')} → ${t2.join(' + ')}`);
  await shot(page, 'desktop-wb-cast-garen');

  // ranks within legal limits
  await go(page, '/champions/Karthus/damage');
  const rk = async () => ({ q: num(await text(page, '[data-testid=rank-Q]')), w: num(await text(page, '[data-testid=rank-W]')), e: num(await text(page, '[data-testid=rank-E]')), r: num(await text(page, '[data-testid=rank-R]')), pts: await text(page, '[data-testid=rank-points]') });
  let r = await rk();
  check('level 11: ranks use all 11 points, R is 2, every + is disabled', r.q + r.w + r.e + r.r === 11 && r.r === 2 && (await page.locator('[data-testid$=-up]:not([disabled])').count()) === 0, JSON.stringify(r));
  await page.click('[data-testid=rank-Q-down]');
  await page.waitForFunction(() => /^\d{4}$/.test(new URL(location.href).searchParams.get('ranks') || ''));
  check('taking a point off Q frees one point: the + buttons below their caps come back, R stays capped at 2', (await page.isEnabled('[data-testid=rank-Q-up]')) && !(await page.isEnabled('[data-testid=rank-R-up]')), JSON.stringify(await rk()));
  await page.locator('[data-testid=lo-level] input').fill('5'); await page.locator('[data-testid=lo-level] input').press('Enter');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('lvl') === '5');
  r = await rk();
  check('level 5: R 0 and not learnable, at most 3 ranks per basic ability, at most 5 points', r.r === 0 && !(await page.isEnabled('[data-testid=rank-R-up]')) && Math.max(r.q, r.w, r.e) <= 3 && r.q + r.w + r.e <= 5 && /not learned/.test(await text(page, '[data-testid=card-R]')), JSON.stringify(r));
  await page.click('[data-testid=ranks-default]');

  // combo: kills a low-health dummy, editable with the keyboard
  await go(page, '/champions/Zed/damage?dt=practice&d.hp=600&dv=combo');
  check('the combo kills a 600-health dummy: marker, step and overkill shown', (await page.locator('[data-testid=kill-marker]').count()) === 1 && /kills on step \d+/.test(await text(page, '[data-testid=combo-kills]')) && /overkill/.test(await text(page, '[data-testid=combo-kills]')), await text(page, '.dcombo__result'));
  await shot(page, 'desktop-wb-cast-zed-kill');
  await go(page, '/champions/Zed/damage?dt=practice&d.hp=20000&dv=combo');
  check('against a 20,000-health dummy the combo does not kill', (await page.locator('[data-testid=kill-marker]').count()) === 0 && /leaves/.test(await text(page, '[data-testid=combo-left]')));
  const n0 = await page.locator('[data-testid=combo-chip]').count();
  const total0 = num(await text(page, '[data-testid=combo-total]'));
  await page.click('[data-testid=add-A]');
  await page.waitForFunction(() => new URL(location.href).searchParams.has('combo'));
  check('adding an auto attack adds a chip and raises the total', (await page.locator('[data-testid=combo-chip]').count()) === n0 + 1 && num(await text(page, '[data-testid=combo-total]')) > total0, `${n0} → ${n0 + 1} chips, ${total0} → ${await text(page, '[data-testid=combo-total]')}`);
  const before = param(page, 'combo');
  await page.locator('[data-testid=combo-chip]').first().focus();
  await page.keyboard.press('Shift+ArrowRight');
  await page.waitForFunction((b) => new URL(location.href).searchParams.get('combo') !== b, before);
  const moved = param(page, 'combo');
  check('Shift+→ on a chip moves the step', moved[1] === before[0] && moved[0] === before[1], `${before} → ${moved}`);
  await page.waitForFunction(() => document.activeElement && document.activeElement.matches('[data-testid=combo-chip]'));
  await page.waitForTimeout(60);
  await page.keyboard.press('Delete');
  await page.waitForFunction((m) => new URL(location.href).searchParams.get('combo') !== m, moved);
  check('Delete removes the focused step', param(page, 'combo').length === moved.length - 1, `${moved} → ${param(page, 'combo')}`);

  // alternatives counted by the dummy's state
  const evR = async (cur) => { await go(page, `/champions/Evelynn/damage?lvl=16&dt=practice&d.cur=${cur}`); return { below: await page.getAttribute('[data-testid=card-R] [data-cond=below]', 'data-counted'), above: await page.getAttribute('[data-testid=card-R] [data-cond=above]', 'data-counted'), why: (await page.locator('[data-testid=card-R] [data-testid=not-counted]').allTextContents()).join(' ') }; };
  const e29 = await evR(29), e31 = await evR(31);
  check('Evelynn R counts the execute at 29% health and not at 31%; the other line says why it is not counted', e29.below === 'true' && e29.above === 'false' && e31.below === 'false' && e31.above === 'true' && /below 30% health — the dummy is at 31% health/.test(e31.why) && /above 30% health — the dummy is at 29% health/.test(e29.why), `29%: ${e29.why} | 31%: ${e31.why}`);
  await shot(page, 'desktop-wb-cast-evelynn');
  const vR = [];
  for (const cur of [100, 66, 33, 20]) { await go(page, `/champions/Veigar/damage?lvl=16&dt=practice&d.cur=${cur}`); vR.push(num(await text(page, '[data-testid=card-R] [data-testid=card-total]'))); }
  check('Veigar R grows as the dummy’s health drops and stops at 33%', vR[0] < vR[1] && vR[1] < vR[2] && vR[2] === vR[3], vR.join(' → '));
  await go(page, '/champions/Darius/damage?lvl=16&dt=practice');
  const d0 = num(await text(page, '[data-testid=card-R] [data-testid=card-total]'));
  await page.locator('[data-testid=stacks-R] input').fill('0'); await page.locator('[data-testid=stacks-R] input').press('Enter');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('stk.R') === '0');
  const dz = num(await text(page, '[data-testid=card-R] [data-testid=card-total]'));
  await page.locator('[data-testid=stacks-R] button[aria-label=Increase]').click(); await page.locator('[data-testid=stacks-R] button[aria-label=Increase]').click();
  await page.waitForFunction(() => new URL(location.href).searchParams.get('stk.R') === '2');
  const d2 = num(await text(page, '[data-testid=card-R] [data-testid=card-total]'));
  check('Darius R: the stacks stepper changes the number (and is in the URL)', dz < d2 && d2 < d0, `default ${d0}, 0 stacks ${dz}, 2 stacks ${d2}`);
  await shot(page, 'desktop-wb-cast-darius');
  await go(page, '/champions/Karthus/damage?lvl=16&combo=QEARA');
  const toggleCard = await text(page, '[data-testid=card-E] [data-testid=card-toggle]');
  await page.click('[data-testid=dv-combo]');
  await page.waitForSelector('[data-testid=combo]');
  check('a toggle card shows damage per second while on, and the combo lists it without adding it', /per second while on/.test(toggleCard) && /Defile on: \d+ per second, not in the total/.test(await text(page, '[data-testid=combo-toggles]')) && /\/s/.test(await text(page, '[data-testid=combo-chip] >> nth=1')), `${toggleCard} · ${await text(page, '[data-testid=combo-toggles]')}`);
  await shot(page, 'desktop-wb-cast-karthus-toggle');
  const iconIssues = [];
  for (const c of ['Karthus', 'Zed', 'Jinx', 'Garen', 'Evelynn', 'Vi']) {
    await go(page, `/champions/${c}/damage?lvl=16`);
    await page.evaluate(() => Promise.all([...document.querySelectorAll('.acard__icon')].map((i) => (i.complete ? null : new Promise((r) => { i.onload = r; i.onerror = r; })))));
    const r = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('[data-testid=ability-cards] .acard[data-slot]:not([data-slot=A])')];
      return {
        cards: cards.length,
        noIcon: cards.filter((c) => { const i = c.querySelector('img.acard__icon'); return !i || !i.naturalWidth; }).map((c) => c.dataset.slot),
        generic: [...document.querySelectorAll('[data-testid=ability-cards] .dline__label')].map((e) => e.textContent).filter((t) => /^Damage \d+$/.test(t.trim())),
      };
    });
    if (r.noIcon.length || r.generic.length) iconIssues.push(`${c}: no icon ${r.noIcon.join(',')} generic ${r.generic.join(',')}`);
  }
  check('every ability card on Karthus, Zed, Jinx, Garen, Evelynn and Vi has its icon and labelled lines', iconIssues.length === 0, iconIssues.join(' | '));
  await shot(page, 'desktop-wb-cast-vi');

  // URL round-trip
  await go(page, '/champions/Jinx/damage?dt=late-tank&d.cur=60&d.dr=10&crit=always&ranks=5531&combo=WAEARA&items=3031,3046&dv=combo');
  const snap = async (p) => [await text(p, '[data-testid=combo-total]'), await text(p, '[data-testid=mitigation]'), await text(p, '[data-testid=caster-stats]'), await p.locator('[data-testid=combo-chip]').count()].join(' | ');
  const a = await snap(page);
  const fresh = await open(browser, DESKTOP, '/champions/Jinx/damage?dt=late-tank&d.cur=60&d.dr=10&crit=always&ranks=5531&combo=WAEARA&items=3031,3046&dv=combo');
  const b = await snap(fresh.page);
  check('a damage URL (dummy, ranks, crit, combo, items) gives the same view in a fresh context', a === b && /10%|90%/.test(a), a.slice(0, 160));
  await fresh.ctx.close();

  for (const [c, u] of [['karthus', '/champions/Karthus/damage'], ['jinx', '/champions/Jinx/damage?items=6672,3006,3031'], ['zed', '/champions/Zed/damage?items=3142,3814']]) { await go(page, u); await shot(page, `desktop-wb-cast-${c}`, { fullPage: true }); }

  // the workbench's Damage tab uses the loadout's items (no second item list)
  await go(page, '/?champ=Jinx&items=6672,3006,3031&tab=damage&dv=cast');
  await page.waitForSelector('[data-testid=wb-damage] [data-testid=ability-cards]');
  check('the Damage tab computes with the loadout’s items (one item list, in the loadout)', (await page.locator('[data-testid=loadout] .slot--filled').count()) === 3 && (await page.locator('[data-testid=wb-damage] .slot').count()) === 0 && (await page.locator('[data-testid^=card-]').count()) >= 5);
  await ctx.close();

  const m = await open(browser, PHONE, '/champions/Jinx/damage?items=6672,3006,3031');
  const o = await overflow(m.page);
  check('damage view on a phone: no horizontal scroll', o.sw <= o.iw, `${o.sw} vs ${o.iw} ${o.bad}`);
  await shot(m.page, 'mobile-wb-cast-jinx', { fullPage: true });
  await m.ctx.close();
}

async function caps(browser) {
  section('Crit cap');
  const { ctx, page } = await open(browser, DESKTOP, '/?champ=Jinx&items=3031,3046,3036,3085,3095,3006');
  const badges = async () => page.locator('[data-testid^=overcap-]').evaluateAll((els) => els.map((e) => e.dataset.testid));
  check('5 crit items: 25% over the cap on the 5th crit item only (slot 5)', (await badges()).join() === 'overcap-4' && /25% crit chance over the 100% cap: 0 g/.test(await text(page, '.btable tbody tr:nth-child(5) [data-testid=row-overcap]')) && (await page.locator('[data-testid=row-overcap]').count()) === 1, `${(await badges()).join()} · ${await text(page, '[data-testid=row-overcap]')}`);
  await shot(page, 'desktop-wb-crit-cap');
  await page.locator('[data-slot="5"] .slot__main').focus();
  for (let i = 5; i > 0; i--) {
    await page.waitForFunction((k) => document.activeElement && document.activeElement.closest(`[data-slot="${k}"]`), i);
    await page.keyboard.press('Shift+ArrowLeft');
    await page.waitForFunction((k) => (new URL(location.href).searchParams.get('items') || '').split(',')[k - 1] === '3006', i);
  }
  check('moving the boots to slot 1 moves the badge with the slot order (now slot 6)', (await badges()).join() === 'overcap-5', (await badges()).join());
  await page.keyboard.press('3');
  await page.waitForSelector('[data-testid=capbar]');
  check('per-stat tab: “125% → 100% effective, 25% wasted” on a bar, and in the stat sheet', /125% → 100% effective, 25% wasted/.test(await text(page, '[data-testid=capbar]')) && /125% → 100%/.test(await text(page, '[data-testid=sheet-capped]')));
  await shot(page, 'desktop-wb-crit-cap-stats');
  await page.keyboard.press('1');
  await page.locator('[data-slot="2"]').hover();
  await page.click('[data-testid=remove-2]');
  await page.waitForFunction(() => (new URL(location.href).searchParams.get('items') || '').split(',').length === 5);
  check('removing one crit item (4 crit items = exactly 100%) clears the over-cap badge', (await badges()).length === 0 && (await page.locator('[data-testid=row-overcap]').count()) === 0, (await badges()).join());
  await page.keyboard.press('3');
  check('4 crit items: no cap bar and no waste in the per-stat tab', (await page.locator('[data-testid=capbar]').count()) === 0 && (await page.locator('[data-testid=sheet-capped]').count()) === 0);
  await page.keyboard.press('4');
  await page.waitForSelector('[data-testid=next-table]');
  while (await page.locator('.tabpanel button:has-text("Show 10 more")').count()) await page.click('.tabpanel button:has-text("Show 10 more")');
  const CRIT = [2512, 2523, 3031, 3033, 3036, 3046, 3085, 3094, 3095, 3508, 6673, 6675, 6676];
  const rows = await page.locator('[data-testid=next-row]').evaluateAll((els, crit) => els.map((r) => ({ id: Number(r.dataset.item), crit: crit.includes(Number(r.dataset.item)), note: r.querySelector('[data-testid=next-overcap]')?.textContent ?? '' })), CRIT);
  const critRows = rows.filter((r) => r.crit);
  check('at 100% crit, every crit item suggested next shows its crit as over the cap (and no other item does)', critRows.length >= 1 && critRows.every((r) => /25% crit chance over the cap/.test(r.note)) && rows.filter((r) => !r.crit).every((r) => !r.note), `${critRows.length} crit items in the list, e.g. ${critRows[0]?.note}`);
  await go(page, '/champions/Jinx/damage?items=3031,3046,3036,3085,3095,3006');
  check('damage view caster stats show raw and effective crit chance', /125% → 100%/.test(await text(page, '[data-testid=caster-stats] [data-stat="Crit chance"]')), await text(page, '[data-testid=caster-stats] [data-stat="Crit chance"]'));
  await ctx.close();
}

async function runes(browser) {
  section('Runes: page editor, build tester, damage view, champion page');
  const { ctx, page } = await open(browser, DESKTOP, '/?champ=Ahri&items=6655,3020,4645');
  await page.waitForSelector('[data-testid=rune-editor]');
  check('build tester: the champion’s recommended page by default, shown as icons', /Default page/.test(await text(page, '[data-testid=rune-source]')) && (await page.locator('[data-testid=rune-editor] [data-testid=rune-summary] img').count()) >= 11 && !param(page, 'rp'));
  await page.waitForSelector('[data-testid=rune-results]');
  check('results have a Runes section marked “free — not part of efficiency”, one row per rune and shard', /free — not part of efficiency/.test(await text(page, '[data-testid=rune-free]')) && (await page.locator('[data-testid=rune-row]').count()) >= 6, `${await page.locator('[data-testid=rune-row]').count()} rows`);
  const effBefore = await text(page, '.btable tfoot .effcell__pct');
  await page.click('[data-testid=rune-edit]');
  await page.waitForSelector('[data-testid=rune-page-editor]');
  // keyboard: arrows move within a row and choose; one tab stop per row
  await page.locator('[data-testid=rune-primary-tree] [aria-checked=true]').focus();
  const tree0 = await page.getAttribute('[data-testid=rune-primary-tree] [aria-checked=true]', 'data-rune');
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => !!new URL(location.href).searchParams.get('rp'));
  const tree1 = await page.getAttribute('[data-testid=rune-primary-tree] [aria-checked=true]', 'data-rune');
  await page.locator('[data-testid=rune-p0] [aria-checked=true]').focus();
  const key0 = await page.getAttribute('[data-testid=rune-p0] [aria-checked=true]', 'data-rune');
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction((k) => document.querySelector('[data-testid=rune-p0] [aria-checked=true]')?.getAttribute('data-rune') !== k, key0);
  const key1 = await page.getAttribute('[data-testid=rune-p0] [aria-checked=true]', 'data-rune');
  await page.locator('[data-testid=rune-shard0] [aria-checked=true]').focus();
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(150);
  const secChecked = await page.locator('[data-testid^=rune-s] [aria-checked=true]').count();
  check('keyboard: arrow keys change the primary tree, the keystone and a shard; the page stays legal and goes to the URL', tree0 !== tree1 && key0 !== key1 && /Your page/.test(await text(page, '[data-testid=rune-source]')) && (await page.locator('[data-testid=rune-problems]').count()) === 0 && secChecked >= 2, `tree ${tree0}→${tree1}, keystone ${key0}→${key1}, rp=${param(page, 'rp')}`);
  // a third secondary row replaces the older pick: always two runes from two different rows
  const rowsWith = async () => page.$$eval('[data-testid=rune-s1],[data-testid=rune-s2],[data-testid=rune-s3]', (rs) => rs.map((r) => r.querySelectorAll('[aria-checked=true]').length));
  const before = await rowsWith();
  const emptyRow = before.findIndex((c) => c === 0) + 1;
  const rpBefore = param(page, 'rp');
  await page.click(`[data-testid=rune-s${emptyRow}] [role=radio] >> nth=0`);
  await page.waitForFunction((v) => new URL(location.href).searchParams.get('rp') !== v, rpBefore);
  await page.waitForFunction((r) => !!document.querySelector(`[data-testid=rune-s${r}] [aria-checked=true]`), emptyRow);
  const after = await rowsWith();
  check('secondary: picking a rune in the third row drops the older pick — never two from one row, never three', after.reduce((a, b) => a + b, 0) === 2 && after.every((c) => c <= 1) && after[emptyRow - 1] === 1, `${before} → ${after}`);
  const sub0 = await page.getAttribute('[data-testid=rune-secondary-tree] [aria-checked=true]', 'data-rune');
  await page.click(`[data-testid=rune-primary-tree] [data-rune="${sub0}"]`);
  await page.waitForFunction((t) => document.querySelector('[data-testid=rune-primary-tree] [aria-checked=true]')?.getAttribute('data-rune') === t, sub0);
  check('choosing the secondary tree as primary swaps the trees instead of allowing the same tree twice', (await page.getAttribute('[data-testid=rune-primary-tree] [aria-checked=true]', 'data-rune')) === sub0 && (await page.getAttribute('[data-testid=rune-secondary-tree] [aria-checked=true]', 'data-rune')) !== sub0 && (await page.locator('[data-testid=rune-problems]').count()) === 0);
  await page.hover('[data-testid=rune-p0] [role=radio] >> nth=0');
  check('pointing at a rune shows its player-language text', ((await text(page, '[data-testid=rune-info]')).length > 40));
  await shot(page, 'desktop-runes-editor');
  // URL round trip
  const rp = param(page, 'rp');
  const summary = await page.getAttribute('[data-testid=rune-editor] [data-testid=rune-summary]', 'aria-label');
  await go(page, `/?champ=Ahri&items=6655,3020,4645&rp=${encodeURIComponent(rp)}`);
  await page.waitForSelector('[data-testid=rune-editor]');
  check('URL round trip: the page comes back from rp= alone', (await page.getAttribute('[data-testid=rune-editor] [data-testid=rune-summary]', 'aria-label')) === summary && /Your page/.test(await text(page, '[data-testid=rune-source]')), rp);
  check('efficiency stays items ÷ item cost (runes are free) — the hero still reads a percentage', /%/.test(effBefore));
  await page.click('[data-testid=rune-none]');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('rp') === 'none');
  check('“No runes” → rp=none, nothing counted', /No runes/.test(await text(page, '[data-testid=rune-source]')) && (await page.locator('[data-testid=rune-row]').count()) === 0);
  await page.click('[data-testid=rune-default]');
  await page.waitForFunction(() => !new URL(location.href).searchParams.has('rp'));
  check('“Default page” → back to the recommended page (rp dropped)', /Default page/.test(await text(page, '[data-testid=rune-source]')));
  // an illegal page from a link is counted as it is and explained
  await go(page, '/?champ=Ahri&items=6655&rp=D0000S1011-000');
  await page.waitForSelector('[data-testid=rune-problems]');
  check('an illegal page from a link is explained in player language', /different rows/.test(await text(page, '[data-testid=rune-problems]')), await text(page, '[data-testid=rune-problems]'));
  await go(page, '/?items=6655');
  check('generic mode: no runes, said in one line', /No runes without a champion/.test(await text(page, '[data-testid=runes-generic]')) && (await page.locator('[data-testid=rune-results]').count()) === 0);
  // champion page
  await go(page, '/champions/Ahri');
  check('champion page shows the default rune page', (await page.locator('[data-testid=default-runes] [data-testid=rune-summary]').count()) === 1 && /Electrocute/.test(await text(page, '[data-testid=default-runes]')));
  // damage view
  await go(page, `/champions/Ahri/damage?lvl=11&combo=AQAAWE&rp=${encodeURIComponent(rp)}`);
  check('the rune page is in the loadout (once) and follows rp= on the Damage tab', /Your page/.test(await text(page, '[data-testid=loadout] [data-testid=rune-source]')) && (await page.locator('[data-testid=rune-editor]').count()) === 1);
  await go(page, '/champions/Ahri/damage?lvl=11&combo=AQAAWE');
  const card = page.locator('[data-testid=card-rune][data-rune="8112"]');
  check('damage view: Electrocute (default page) has its own rune proc card', (await card.count()) === 1 && /Electrocute/.test(await card.textContent()), `${await page.locator('[data-testid=card-rune]').count()} rune cards`);
  await page.click('[data-testid=dv-combo]');
  await page.waitForSelector('[data-testid=combo-chip]');
  const chips = await page.$$eval('[data-testid=combo-chip]', (cs) => cs.map((c) => !!c.querySelector('[data-testid=combo-rune-proc][data-rune="8112"]')));
  check('the combo shows Electrocute on the step that lands the third hit (A Q A → third chip)', chips.indexOf(true) === 2 && chips.filter(Boolean).length === 1, chips.map((x) => (x ? 'E' : '.')).join(''));
  await shot(page, 'desktop-runes-damage');
  await ctx.close();

  const { ctx: m, page: mp } = await open(browser, PHONE, '/?champ=Ahri&items=6655,3020');
  await mp.tap('[data-testid=loadout-strip]');
  await mp.waitForSelector('[data-testid=loadout-sheet] [data-testid=rune-edit]');
  await mp.click('[data-testid=loadout-sheet] [data-testid=rune-edit]');
  await mp.waitForSelector('[data-testid=rune-sheet]');
  await mp.waitForTimeout(400);
  const o = await overflow(mp);
  check('phone: the rune editor opens as a bottom sheet and fits 360 px', o.sw <= o.iw, `${o.sw}/${o.iw} ${o.bad}`);
  await shot(mp, 'mobile-runes-sheet');
  await mp.tap('[data-testid=rune-p0] [aria-checked=false] >> nth=0');
  await mp.waitForFunction(() => !!new URL(location.href).searchParams.get('rp'));
  await mp.click('[data-testid=rune-sheet] .sheet__head .btn');
  check('phone: a tap picks a rune, Done closes the sheet', (await mp.locator('[data-testid=rune-sheet]').count()) === 0 && /Your page/.test(await text(mp, '[data-testid=rune-source]')));
  await m.close();
}

async function dummy(browser) {
  section('Workbench Damage tab: DPS simulation (was the Target dummy page)');
  const { ctx, page } = await open(browser, DESKTOP, '/?champ=Jinx&items=3031,3046');
  await page.keyboard.press('2');
  await page.waitForSelector('[data-testid=dps-panel]');
  check('the Damage tab (key 2) opens on “Over a fight”: the DPS simulation', param(page, 'tab') === 'damage' && (await page.getAttribute('[data-testid=dv-fight]', 'aria-selected')) === 'true');
  const dps = async () => ({ dps: num(await text(page, '[data-testid=dps-value]')), total: num(await text(page, '[data-testid=dps-total]')) });
  const setQ = async (q) => { await go(page, `/?tab=damage&${q}`); await page.waitForSelector('[data-testid=dps-value]'); await page.waitForTimeout(150); };
  await setQ('champ=Ahri&lvl=11&dt=practice&d.hp=30000');
  const at10 = await dps();
  await page.locator('[data-testid=dps-duration]').focus();
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('dur') === '20');
  // the simulation recomputes on a deferred value: wait until the shown result is for 20 s (not stale)
  await page.waitForFunction(() => /20 s/.test(document.querySelector('[data-testid=dps-duration-value]').textContent) && !document.querySelector('[data-testid=dps-panel] .dps__out[aria-busy=true]'));
  await page.waitForTimeout(150);
  const at20 = await dps();
  check('changing the fight length (10 → 20 s, keyboard) updates total damage and DPS', at20.total > at10.total * 1.4 && at20.dps > 0 && /20 s/.test(await text(page, '[data-testid=dps-duration-value]')), `10 s: ${at10.total} (${at10.dps}/s) · 20 s: ${at20.total} (${at20.dps}/s)`);
  await shot(page, 'desktop-wb-fight-dps');
  await page.click('[data-testid=dps-panel] [role=radio]:has-text("Autos only")');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('fm') === 'autos');
  await page.waitForTimeout(200);
  const autos = await dps();
  check('autos only and the auto rotation give different DPS (Ahri)', autos.dps !== at20.dps && autos.dps > 0, `auto ${at20.dps} vs autos only ${autos.dps}`);
  const src = await page.$$eval('[data-testid=dps-source]', (els) => els.map((e) => e.dataset.source));
  check('autos only: every source is the attack (and its on-hit procs), no ability', src.length >= 1 && !src.some((x) => ['Q', 'W', 'E', 'R'].includes(x)), src.join(','));
  // time to kill
  await setQ('champ=Jinx&lvl=11&dt=practice&d.hp=500');
  check('a low-health dummy: the model’s time to kill appears', (await page.locator('[data-testid=dps-ttk]').count()) === 1, await text(page, '[data-testid=dps-model-line]'));
  await shot(page, 'desktop-wb-fight-kill');
  await setQ('champ=Jinx&lvl=11&dt=practice&d.hp=30000');
  check('a huge dummy: no time to kill, the health left is shown instead', (await page.locator('[data-testid=dps-ttk]').count()) === 0 && /survives 10 s/.test(await text(page, '[data-testid=dps-no-kill]')));
  // custom priority by keyboard
  await setQ('champ=Ahri&lvl=11&dt=practice&d.hp=30000&fm=custom');
  const order0 = await page.$$eval('[data-prio]', (els) => els.map((e) => e.dataset.prio).join(''));
  await page.locator('[data-prio="A"]').focus();
  await page.keyboard.press('Shift+ArrowLeft');
  await page.waitForFunction(() => !!new URL(location.href).searchParams.get('prio'));
  await page.waitForFunction(() => document.activeElement?.getAttribute('data-prio') === 'A');
  await page.keyboard.press('Shift+ArrowLeft');
  await page.waitForFunction(() => (new URL(location.href).searchParams.get('prio') || '').indexOf('A') === 2);
  const order1 = await page.$$eval('[data-prio]', (els) => els.map((e) => e.dataset.prio).join(''));
  check('custom priority: Shift+← moves a token earlier (focus stays on it) and the order goes to the URL', order1 !== order0 && order1.indexOf('A') === 2 && param(page, 'prio') === order1, `${order0} → ${order1}`);
  await shot(page, 'desktop-wb-fight-priority');
  // URL round trip
  const url = page.url();
  const before = await dps();
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid=dps-value]');
  const after = await dps();
  check('URL round trip: champion, dummy, mode and priority come back from the link alone', after.total === before.total && (await page.$$eval('[data-prio]', (els) => els.map((e) => e.dataset.prio).join(''))) === order1, `${before.total} vs ${after.total}`);
  await page.click('[data-testid=dps-log] summary');
  check('the event log opens with timed events', (await page.locator('[data-testid=dps-log] tbody tr').count()) > 3);
  await page.click('[data-testid=dv-cast]');
  check('One cast each: the per-cast cards', param(page, 'dv') === 'cast' && (await page.locator('[data-testid=ability-cards] .acard').count()) >= 5);
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('dv') === 'combo');
  check('Combo (keyboard between the views): the combo strip', (await page.locator('[data-testid=combo]').count()) === 1);
  // the old places
  await go(page, '/champions/Zed/damage?d.hp=900&lvl=13');
  await page.waitForSelector('[data-testid=wb-damage]');
  check('the old champion damage link opens the same state on the workbench', new URL(page.url()).pathname === '/' && param(page, 'champ') === 'Zed' && param(page, 'tab') === 'damage' && param(page, 'd.hp') === '900' && param(page, 'lvl') === '13');
  await go(page, '/dummy?champ=Ahri&dt=practice&d.hp=3000');
  await page.waitForSelector('[data-testid=dps-value]');
  check('the old /dummy link opens the workbench’s DPS view with the same state', new URL(page.url()).pathname === '/' && param(page, 'tab') === 'damage' && param(page, 'champ') === 'Ahri' && param(page, 'd.hp') === '3000');
  await ctx.close();

  const { ctx: m, page: mp } = await open(browser, PHONE, '/?tab=damage&champ=Jinx&dt=practice&d.hp=800');
  await mp.waitForSelector('[data-testid=dps-value]');
  const o = await overflow(mp);
  check('phone: the DPS view fits 360 px', o.sw <= o.iw, `${o.sw}/${o.iw} ${o.bad}`);
  await shot(mp, 'mobile-wb-fight', { fullPage: true });
  await m.close();
}

async function play(browser) {
  section('Workbench Damage tab: the played pixel dummy (SPEC-dummy-play §2)');
  const S = (id) => `[data-testid="${id}"]`;
  const eshot = async (page, name, sel = '[data-testid=dps-panel]') => { await page.locator(sel).screenshot({ path: path.join(OUT, `${name}.png`) }); console.log(`  shot ${name}.png`); };
  const hp = async (page) => num((await text(page, S('px-hp'))).split('/')[0]);
  const width = (page) => page.$eval(S('px-health-now'), (e) => parseFloat(e.style.width));
  const ready = (page, k) => page.getAttribute(S(`px-key-${k}`), 'data-ready');
  const waitAttack = (page) => page.waitForFunction(() => document.querySelector('[data-testid=px-key-A]')?.dataset.ready === 'true');
  const { ctx, page } = await open(browser, DESKTOP, '/?tab=damage&champ=Ahri&lvl=11&items=6655,3020,4645&dt=practice&d.hp=3000');
  await page.waitForSelector(S('px-stage'));
  await page.waitForTimeout(300);
  check('the stage, the HUD (Q W E R + attack) and the pixel dummy panel replace the chart', await page.locator(S('px-stage')).isVisible() && await page.locator(S('px-hud')).isVisible() && await page.locator(S('px-panel')).isVisible() && (await page.locator('[data-testid=dps-chart]').count()) === 0 && (await page.locator('[data-testid^=px-key-]').count()) === 5);
  check('idle: full health, every ability ready, the fight timer waits for the first input; Model DPS still shown', (await text(page, S('px-hp'))) === '3,000 / 3,000' && /ready/.test(await text(page, S('px-timer'))) && (await ready(page, 'Q')) === 'true' && (await text(page, S('px-dps'))) === '—' && num(await text(page, S('dps-value'))) > 0);
  check('the dummy sprite is self-hosted and drawn pixelated at an integer scale', await page.$eval(`${S('px-dummy')} img`, (i) => i.getAttribute('src').endsWith('/img/dummy/dummy-idle.png') && i.complete && i.naturalWidth === 64 && getComputedStyle(i).imageRendering === 'pixelated' && i.getBoundingClientRect().width % 64 === 0));
  await eshot(page, 'desktop-wb-play-idle');
  // Q while typing in an input does nothing
  await page.locator(S('dps-duration')).focus();
  await page.keyboard.press('q');
  await page.waitForTimeout(80);
  check('Q while focus is in an input (the fight-length slider) does not cast', (await ready(page, 'Q')) === 'true' && (await hp(page)) === 3000);
  await page.locator(S('px-stage')).click({ position: { x: 8, y: 8 } });
  // Q W E R
  const w0 = await width(page);
  await page.keyboard.press('q');
  await page.waitForTimeout(60);
  const floats = await page.locator(S('px-float')).count();
  const hp1 = await hp(page);
  const w1 = await width(page);
  check('Q casts: damage numbers float up and the health bar drops', floats >= 1 && hp1 < 3000 && w1 < w0, `${floats} numbers, ${hp1} HP, bar ${w0}% → ${w1}%`);
  check('Q goes on cooldown: radial sweep + seconds remaining, key not ready', (await ready(page, 'Q')) === 'false' && await page.locator(S('px-sweep-Q')).isVisible() && num(await text(page, S('px-cd-Q'))) > 0, await text(page, S('px-cd-Q')));
  await eshot(page, 'desktop-wb-play-mid');
  for (const k of ['w', 'e', 'r']) { await page.waitForTimeout(560); await page.keyboard.press(k); }
  await page.waitForTimeout(80);
  const sweeps = await page.locator('[data-testid^=px-sweep-]').count();
  check('W, E and R cast too: four cooldown sweeps on the HUD', sweeps === 4, `${sweeps} sweeps`);
  await page.waitForTimeout(400);
  const cd1 = num(await text(page, S('px-cd-Q')));
  await page.keyboard.press('q');
  await page.waitForTimeout(40);
  check('Q again on cooldown is rejected (“not ready” shake), the cooldown keeps counting', /is-shake/.test(await page.getAttribute(S('px-key-Q'), 'class')) && cd1 > 0, `${cd1}s left`);
  check('the fight timer runs from the first input; Your DPS and damage update', /^\d+(\.\d)?s$/i.test((await text(page, S('px-timer'))).replace(/\s/g, '')) && num(await text(page, S('px-dps'))) > 0 && num(await text(page, S('px-total'))) > 0, await text(page, S('px-timer')));
  check('the HUD shows the mana bar', /\d+ \/ \d+/.test((await text(page, S('px-resource'))).replace(/,/g, '')));
  // watch the model play (Expert): the replay deals exactly the model's damage
  await page.click(S('px-watch'));
  check('“Watch the model play” restarts the dummy and replays the model rotation', await page.locator(S('px-replaying')).isVisible());
  await page.waitForFunction(() => !document.querySelector('[data-testid=px-replaying]'), null, { timeout: 15000 });
  await page.waitForTimeout(200);
  check('the replay ends with the model’s total damage', num(await text(page, S('px-total'))) === num(await text(page, S('dps-total'))), `${await text(page, S('px-total'))} vs model ${await text(page, S('dps-total'))}`);
  // dummy change resets the fight
  await page.click(S('px-inc-d.hp'));
  await page.waitForFunction(() => /3,100 \/ 3,100/.test(document.querySelector('[data-testid=px-hp]').textContent));
  check('a dummy change (Max HP +) resets the fight: full health, timer waiting, cooldowns ready', /ready/.test(await text(page, S('px-timer'))) && (await ready(page, 'Q')) === 'true' && param(page, 'd.hp') === '3100');
  await ctx.close();

  // basic attacks: capped by attack speed
  const { ctx: c2, page: p2 } = await open(browser, DESKTOP, '/?tab=damage&champ=Garen&lvl=11&dt=practice&d.hp=30000');
  await p2.waitForSelector(S('px-stage'));
  await p2.click(S('px-dummy'));
  await p2.waitForTimeout(120);
  const a1 = await hp(p2);
  const t1 = num(await text(p2, S('px-total')));
  await p2.click(S('px-dummy'));
  await p2.waitForTimeout(120);
  check('a click on the dummy is a basic attack (health drops)', a1 < 30000 && t1 > 0, `${a1} HP`);
  check('clicking faster than the attack speed is rejected: no damage, the attack key shakes', (await hp(p2)) === a1 && /is-shake/.test(await p2.getAttribute(S('px-key-A'), 'class')) && (await ready(p2, 'A')) === 'false');
  await waitAttack(p2);
  await p2.click(S('px-dummy'));
  await p2.waitForTimeout(120);
  check('once the attack timer is up the next click lands', (await hp(p2)) < a1);
  // more armor → lower physical hits
  const mit0 = await text(p2, S('px-mitigation'));
  for (let i = 0; i < 6; i++) await p2.click(S('px-inc-d.ar'));
  await p2.waitForFunction(() => new URL(location.href).searchParams.get('d.ar') === '30');
  check('the armor stepper changes the value and the mitigation line, and resets the fight', (await text(p2, S('px-val-d.ar'))) === '30' && (await text(p2, S('px-mitigation'))) !== mit0 && (await hp(p2)) === 30000);
  await p2.click(S('px-dummy'));
  await p2.waitForTimeout(120);
  const t2 = num(await text(p2, S('px-total')));
  check('more armor → a lower physical hit (same first attack)', t2 > 0 && t2 < t1, `armor 0: ${t1} · armor 30: ${t2}`);
  await c2.close();

  // a kill: destroyed state, time to kill, Reset
  const { ctx: c3, page: p3 } = await open(browser, DESKTOP, '/?tab=damage&champ=Jinx&lvl=11&items=3031&dt=practice&d.hp=500');
  await p3.waitForSelector(S('px-stage'));
  for (let i = 0; i < 40 && !(await p3.locator(S('px-destroyed')).count()); i++) { await waitAttack(p3).catch(() => {}); await p3.click(S('px-dummy')).catch(() => {}); await p3.waitForTimeout(60); }
  await p3.waitForTimeout(200);
  const ttk = await text(p3, S('px-ttk'));
  check('killing a low-health dummy: destroyed sprite, “Destroyed in” with the time to kill (also on the card)', (await p3.getAttribute(S('px-dummy'), 'data-frame')) === 'destroyed' && /^\d+(\.\d)?s$/i.test(ttk) && Math.abs(num(await text(p3, S('px-ttk-card'))) - num(ttk)) < 0.051 && (await hp(p3)) === 0, `${ttk} · card ${await text(p3, S('px-ttk-card'))}`);
  check('the live region announces the kill (not every hit)', /destroyed in/i.test(await text(p3, S('px-live'))));
  await eshot(p3, 'desktop-wb-play-destroyed');
  await p3.waitForTimeout(500); // “Reset dummy” ignores presses in the first 450 ms (the killing tap)
  await p3.click(S('px-reset'));
  await p3.waitForTimeout(80);
  check('Reset dummy: full health, the destroyed state gone, the timer waits again', (await hp(p3)) === 500 && (await p3.locator(S('px-destroyed')).count()) === 0 && /ready/.test(await text(p3, S('px-timer'))));
  await c3.close();

  // reduced motion
  const { ctx: c4, page: p4 } = await open(browser, { ...DESKTOP, reducedMotion: 'reduce' }, '/?tab=damage&champ=Ahri&lvl=11&dt=practice&d.hp=3000');
  await p4.waitForSelector(S('px-stage'));
  await p4.locator(S('px-stage')).click({ position: { x: 8, y: 8 } });
  await p4.keyboard.press('q');
  await p4.waitForTimeout(40);
  check('reduced motion: no floating numbers or hit flash; the hits appear in a static list', (await p4.locator(S('px-float')).count()) === 0 && !/hit-/.test(await p4.getAttribute(S('px-dummy'), 'data-frame')) && (await p4.locator(`${S('px-hit-list')} li`).count()) >= 1 && (await hp(p4)) < 3000);
  await c4.close();

  // engine rules on the HUD: health costs, attack modifiers, toggles
  const { ctx: c5, page: p5 } = await open(browser, DESKTOP, '/?tab=damage&champ=Vladimir&lvl=11&dt=practice&d.hp=3000');
  await p5.waitForSelector(S('px-stage'));
  await p5.locator(S('px-stage')).click({ position: { x: 8, y: 8 } });
  await p5.keyboard.press('w');
  await p5.waitForTimeout(150);
  check('an ability that costs health (Vladimir W): the HUD shows your health and it drops', /HP [\d,]+ \/ [\d,]+/.test(await text(p5, S('px-self-health'))) && num((await text(p5, S('px-self-health'))).split('/')[0]) < num((await text(p5, S('px-self-health'))).split('/')[1]));
  await go(p5, '/?tab=damage&champ=Darius&lvl=11&dt=practice&d.hp=3000');
  await p5.waitForSelector(S('px-stage'));
  await p5.locator(S('px-stage')).click({ position: { x: 8, y: 8 } });
  await p5.keyboard.press('w');
  await p5.waitForTimeout(60);
  const emp = await p5.locator(S('px-empowered')).count();
  await waitAttack(p5);
  await p5.click(S('px-dummy'));
  await p5.waitForTimeout(80);
  check('an attack modifier (Darius W) marks the next attack as empowered until it lands', emp === 1 && (await p5.locator(S('px-empowered')).count()) === 0 && (await hp(p5)) < 3000);
  await go(p5, '/?tab=damage&champ=Singed&lvl=11&dt=practice&d.hp=3000');
  await p5.waitForSelector(S('px-stage'));
  await p5.locator(S('px-stage')).click({ position: { x: 8, y: 8 } });
  await p5.keyboard.press('q');
  await p5.waitForTimeout(700);
  const onCls = /is-on/.test(await p5.getAttribute(S('px-key-Q'), 'class'));
  const hpOn = await hp(p5);
  await p5.keyboard.press('q');
  await p5.waitForTimeout(60);
  check('a toggle (Singed Q): one press on (glow, damage over time), the next off (its cooldown starts)', onCls && hpOn < 3000 && !/is-on/.test(await p5.getAttribute(S('px-key-Q'), 'class')) && (await ready(p5, 'Q')) === 'false');
  await c5.close();

  // phone
  const { ctx: m, page: mp } = await open(browser, PHONE, '/?tab=damage&champ=Ahri&lvl=11&items=6655,3020,4645&dt=practice&d.hp=3000');
  await mp.waitForSelector(S('px-stage'));
  const keys = await mp.$$eval('[data-testid^=px-key-]', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); }));
  const stage = await mp.locator(S('px-stage')).boundingBox();
  const panel = await mp.locator(S('px-panel')).boundingBox();
  check('phone: HUD buttons ≥ 44 px, the panel under the stage', keys.length === 5 && keys.every((k) => k >= 44) && panel.y > stage.y + stage.height, keys.join(','));
  await eshot(mp, 'mobile-wb-play-idle', '[data-testid=pixel-fight]');
  await mp.tap(S('px-key-Q'));
  await mp.waitForTimeout(60);
  check('phone: tapping Q casts (sweep, damage numbers)', await mp.locator(S('px-sweep-Q')).isVisible() && (await mp.locator(S('px-float')).count()) >= 1 && (await hp(mp)) < 3000);
  await eshot(mp, 'mobile-wb-play-mid', '[data-testid=pixel-fight]');
  await mp.waitForTimeout(400);
  const h0 = await hp(mp);
  await mp.tap(S('px-dummy'));
  await mp.waitForTimeout(120);
  check('phone: tapping the dummy attacks', (await hp(mp)) < h0);
  for (const k of ['W', 'E', 'R']) { await mp.waitForTimeout(560); await mp.tap(S(`px-key-${k}`)); }
  for (let i = 0; i < 60 && !(await mp.locator(S('px-destroyed')).count()); i++) { await waitAttack(mp).catch(() => {}); await mp.tap(S('px-dummy')).catch(() => {}); await mp.waitForTimeout(60); }
  await mp.waitForTimeout(600);
  check('phone: the fight can be played to the kill by tapping, and the killing tap does not press “Reset dummy” under the finger', (await mp.locator(S('px-destroyed')).count()) === 1, `${await text(mp, S('px-hp'))} · ${await text(mp, S('px-timer'))}`);
  await eshot(mp, 'mobile-wb-play-destroyed', '[data-testid=pixel-fight]');
  const o = await overflow(mp);
  check('phone: the played dummy fits 360 px', o.sw <= o.iw, `${o.sw}/${o.iw} ${o.bad}`);
  await m.close();
}

async function procs(browser) {
  section('Dummy: items and runes — every proc its own number, rune strip, effects, inventory bar (SPEC-dummy-runes-items-smite §4)');
  const S = (id) => `[data-testid="${id}"]`;
  const hp = async (page) => num((await text(page, S('px-hp'))).split('/')[0]);
  const waitAttack = (page) => page.waitForFunction(() => document.querySelector('[data-testid=px-key-A]')?.dataset.ready === 'true', null, { timeout: 10000 });
  const focusStage = (page) => page.click('[data-testid=px-stage] .px__title');
  const floats = (page, proc) => page.$$eval(`[data-testid=px-float]${proc ? `[data-proc^="${proc}"]` : ''}`, (els) => els.map((e) => ({ proc: e.dataset.proc, kind: e.dataset.kind, v: Number(e.textContent.replace(/[^\d]/g, '')), icon: e.querySelector('img')?.getAttribute('src') || '' })));
  const fx = (page) => page.$$eval('[data-testid=px-fx]', (els) => els.map((e) => e.dataset.fx));
  const sources = (page) => page.$$eval('[data-testid=px-src-row]', (els) => els.map((e) => ({ source: e.dataset.source, text: e.textContent })));
  const attack = async (page) => { await waitAttack(page); await page.click(S('px-dummy')); await page.waitForTimeout(60); };

  // Lich Bane: Q charges the Spellblade, the next attack shows a separate Lich Bane number
  const { ctx, page } = await open(browser, DESKTOP, '/?tab=damage&champ=Ahri&lvl=11&items=3100,3020&dt=practice&d.hp=6000');
  await page.waitForSelector(S('px-stage'));
  await page.waitForTimeout(300);
  check('the rune strip shows the page: keystone larger, minor runes, shards small', (await page.locator('[data-testid=px-runes] .px__rune.is-key').count()) === 1 && (await page.locator('[data-testid=px-runes] .px__rune.is-minor').count()) === 5 && (await page.locator('[data-testid=px-runes] .px__rune.is-shard').count()) === 3 && (await page.locator('[data-testid=px-runes] .px__rune.is-key').boundingBox()).width > (await page.locator('[data-testid=px-runes] .px__rune.is-minor').first().boundingBox()).width);
  check('the inventory bar shows the 6 slots: the loadout’s items, then empty slots', (await page.locator('[data-testid^=px-item-]:not([data-testid*=-cd]):not([data-testid*=-pcd]):not([data-testid*=-stacks]):not([data-testid*=-used])').count()) === 6 && (await page.getAttribute(S('px-item-1'), 'data-item')) === '3100' && (await page.getAttribute(S('px-item-3'), 'data-empty')) === '1');
  await focusStage(page);
  await page.keyboard.press('q');
  await page.waitForTimeout(80);
  check('Electrocute counts the hit: 1/3 on the rune strip after Q', (await page.getAttribute(S('px-rune-stacks-8112'), 'data-current')) === '1');
  check('after Q the Lich Bane slot glows (Spellblade charged)', (await page.getAttribute(S('px-item-1'), 'data-charged')) === 'true' && (await page.locator(`${S('px-item-1')} [data-sprite="item.spellblade-ring"]`).count()) === 1);
  await page.waitForTimeout(260);
  await attack(page);
  const lb = await floats(page, 'item:3100');
  const atk = (await floats(page)).filter((f) => f.kind === 'hit' && !f.proc);
  check('Q then a click: Lich Bane is its own floating number with the Lich Bane icon, next to the attack’s', lb.length === 1 && lb[0].v > 0 && lb[0].icon.endsWith('/img/item/3100.png') && atk.length >= 1 && !atk.some((a) => a.v === lb[0].v), `Lich Bane ${lb.map((f) => f.v)} · attack ${atk.map((f) => f.v)}`);
  check('the Spellblade is spent: the glow goes', (await page.getAttribute(S('px-item-1'), 'data-charged')) === 'false');
  await page.waitForTimeout(260);
  await page.keyboard.press('w');
  await page.waitForTimeout(40);
  const fx1 = await fx(page);
  check('the third separate hit procs Electrocute: its own number, the burst on the dummy, the keystone on cooldown', (await floats(page, 'rune:8112')).length === 1 && fx1.includes('rune.electrocute') && await page.locator(S('px-rune-cd-8112')).isVisible() && (await page.getAttribute(S('px-rune-8112'), 'data-state')) === 'cooldown', fx1.join(','));
  const src = await sources(page);
  check('“Your damage by source” lists Lich Bane and Electrocute on their own rows, apart from the attacks and Q', ['item:3100', 'rune:8112', 'A', 'Q'].every((k) => src.some((r) => r.source === k)) && /Lich Bane/.test(src.find((r) => r.source === 'item:3100').text) && /Electrocute/.test(src.find((r) => r.source === 'rune:8112').text), src.map((r) => r.source).join(','));
  await shot(page, 'desktop-wb-procs-lichbane');
  await page.locator(S('pixel-fight')).screenshot({ path: path.join(OUT, 'desktop-wb-procs-mid.png') });
  console.log('  shot desktop-wb-procs-mid.png');

  // BotRK shrinks with the dummy's health; Kraken every third attack; Lethal Tempo stacks per auto; Hydra active on 3
  await go(page, '/?tab=damage&champ=Vayne&lvl=11&items=3153,6672,3074&dt=practice&d.hp=3000');
  await page.waitForSelector(S('px-stage'));
  await focusStage(page);
  const botrk = [], kraken = [], kst = [], lt = [], ltFx = [];
  for (let i = 0; i < 3; i++) {
    await attack(page);
    const b = await floats(page, 'item:3153');
    botrk.push(b.length ? b[b.length - 1].v : 0);
    kraken.push((await floats(page, 'item:6672')).length);
    kst.push(await page.getAttribute(S('px-item-stacks-2'), 'data-current'));
    lt.push(Number(await page.getAttribute(S('px-rune-stacks-8008'), 'data-current')));
    ltFx.push((await fx(page)).includes('rune.lethal-tempo-pip'));
  }
  check('BotRK: every click shows its own BotRK number, and it shrinks as the dummy’s health falls', botrk.every((v) => v > 0) && botrk[0] > botrk[1] && botrk[1] > botrk[2], botrk.join(' → '));
  check('Kraken Slayer: the slot counts 1, 2 and its number shows on the 3rd attack only (count back to 0)', kraken[0] === 0 && kraken[1] === 0 && kraken[2] === 1 && kst.join() === '1,2,0', `procs ${kraken} · count ${kst}`);
  check('Lethal Tempo: one stack per auto on the rune strip, with a pip pop on the dummy', lt.join() === '1,2,3' && ltFx.every(Boolean), `${lt} ${ltFx}`);
  const vs = await sources(page);
  check('by source: Blade of the Ruined King and Kraken Slayer on their own rows (by item name)', /Blade of The Ruined King/i.test(vs.find((r) => r.source === 'item:3153')?.text || '') && /Kraken Slayer/.test(vs.find((r) => r.source === 'item:6672')?.text || ''), vs.map((r) => r.text).join(' | '));
  const h0 = await hp(page);
  await page.keyboard.press('3');
  await page.waitForTimeout(80);
  check('key 3 while the stage has focus fires Ravenous Hydra: its own number, a cooldown sweep, and the workbench tab stays', param(page, 'tab') === 'damage' && (await floats(page, 'item:3074')).some((f) => f.kind === 'active') && await page.locator(S('px-item-cd-3')).isVisible() && (await page.getAttribute(S('px-item-3'), 'data-ready')) === 'false' && (await hp(page)) < h0);
  await page.keyboard.press('3');
  await page.waitForTimeout(40);
  check('the active again on cooldown is rejected (shake)', /is-shake/.test(await page.getAttribute(S('px-item-3'), 'class')));
  await page.click(S('px-item-3'));
  check('clicking an active works too (on cooldown: rejected, no damage)', /is-shake/.test(await page.getAttribute(S('px-item-3'), 'class')));
  await ctx.close();

  // a non-damaging active; keys 1-6 are scoped to the stage
  const { ctx: c2, page: p2 } = await open(browser, DESKTOP, '/?tab=damage&champ=Ahri&lvl=11&items=3157,3020&dt=practice&d.hp=3000');
  await p2.waitForSelector(S('px-stage'));
  await focusStage(p2);
  await p2.keyboard.press('1');
  await p2.waitForTimeout(80);
  check('a non-damaging active (Zhonya’s, key 1): its cooldown starts and the slot shows “used”; no damage', await p2.locator(S('px-item-used-1')).isVisible() && await p2.locator(S('px-item-cd-1')).isVisible() && (await hp(p2)) === 3000 && param(p2, 'tab') === 'damage');
  await p2.locator('[data-testid=dps-model] h4').first().click();
  await p2.keyboard.press('1');
  await p2.waitForTimeout(150);
  check('outside the stage the number keys stay the workbench’s (1 → the first tab); the item does not fire', param(p2, 'tab') !== 'damage');
  await c2.close();

  // keystone effects
  const keystone = async (label, champ, rp, run, test, q = '') => {
    const { ctx: c, page: pg } = await open(browser, DESKTOP, `/?tab=damage&champ=${champ}&lvl=11&dt=practice&rp=${rp}&${q || 'd.hp=8000'}`);
    await pg.waitForSelector(S('px-stage'));
    await focusStage(pg);
    const seen = new Set();
    const states = [];
    const grab = async () => { for (const x of await fx(pg)) seen.add(x); states.push(await pg.getAttribute('[data-testid=px-runes] .px__rune.is-key', 'data-state')); };
    await run(pg, grab);
    const r = await test(pg, seen, states);
    check(label, r.ok, r.detail ?? [...seen].join(','));
    await c.close();
  };
  const autos = (n) => async (pg, grab) => { for (let i = 0; i < n; i++) { await attack(pg); await grab(); } };
  const castThenAutos = (k, n) => async (pg, grab) => { await pg.keyboard.press(k); await pg.waitForTimeout(40); await grab(); await pg.waitForTimeout(260); await autos(n)(pg, grab); };
  await keystone('Press the Attack: marks 1, 2 on the dummy, the 3-hit burst, then the target is exposed', 'Jinx', 'P0000D1020-000', async (pg, grab) => {
    const marks = [];
    for (let i = 0; i < 3; i++) { await attack(pg); await grab(); marks.push(await pg.$$eval('[data-testid=px-fx][data-fx="rune.press-the-attack"]', (els) => els.length)); }
  }, async (pg, seen, states) => ({ ok: seen.has('rune.press-the-attack') && states.includes('charging') && states[states.length - 1] === 'active', detail: states.join(',') }));
  await keystone('Conqueror: stacks build on the strip, full stacks light the flame on the dummy', 'Darius', 'P3000D1020-000', async (pg, grab) => {
    for (const k of ['q', 'w']) { await pg.keyboard.press(k); await pg.waitForTimeout(300); await grab(); }
    for (let i = 0; i < 14; i++) { await attack(pg); await grab(); if ((await pg.getAttribute(S('px-rune-stacks-8010'), 'data-current')) === (await pg.getAttribute(S('px-rune-stacks-8010'), 'data-max'))) { await grab(); break; } }
  }, async (pg, seen) => ({ ok: seen.has('rune.conqueror-flame') && seen.has('rune.conqueror-pip') && (await pg.getAttribute(S('px-rune-stacks-8010'), 'data-current')) === (await pg.getAttribute(S('px-rune-stacks-8010'), 'data-max')) }));
  await keystone('First Strike: the gold coin window opens on the first hit (seconds on the strip)', 'Ahri', 'I2000D1020-000', castThenAutos('q', 1), async (pg, seen) => ({ ok: seen.has('rune.first-strike-coin') && (await pg.locator(S('px-rune-win-8369')).count()) === 1 }));
  let ring = 0;
  await keystone('Grasp of the Undying: the charge ring fills in combat, then the proc ring', 'Sion', 'R0000D1020-000', async (pg, grab) => {
    await attack(pg); await grab();
    ring = await pg.locator('[data-testid=px-runes] [data-sprite="rune.grasp-ring"]').count();
    for (let i = 0; i < 8; i++) { await attack(pg); await grab(); if ((await pg.getAttribute('[data-testid=px-runes] .px__rune.is-key', 'data-state')) === 'cooldown') break; }
  }, async (pg, seen, states) => ({ ok: ring === 1 && states.includes('charging') && seen.has('rune.grasp-ring') && states.includes('cooldown'), detail: `ring ${ring} · ${states.join(',')}` }));
  await keystone('Dark Harvest: a soul rises from a low-health dummy', 'Ahri', 'D1000P1020-000', castThenAutos('q', 1), async (pg, seen) => ({ ok: seen.has('rune.dark-harvest-soul') }), 'd.hp=3000&d.cur=40');
  await keystone('Arcane Comet: the comet falls on an ability hit', 'Ahri', 'S1000D1020-000', async (pg, grab) => { await pg.keyboard.press('q'); for (let i = 0; i < 8; i++) { await pg.waitForTimeout(40); await grab(); } }, async (pg, seen) => ({ ok: seen.has('rune.arcane-comet') }));
  await keystone('Summon Aery: Aery flies in on a hit', 'Ahri', 'S0000D1020-000', castThenAutos('q', 1), async (pg, seen) => ({ ok: seen.has('rune.summon-aery') }));
  await keystone('Hail of Blades: the blade rain and the fast attacks left on the strip', 'Jinx', 'D2000P1020-000', autos(1), async (pg, seen) => ({ ok: seen.has('rune.hail-of-blades') && /×\d/.test(await text(pg, S('px-rune-win-9923'))) }));

  // reduced motion: text badges, no animated effects; the hit list names the item
  const { ctx: c4, page: p4 } = await open(browser, { ...DESKTOP, reducedMotion: 'reduce' }, '/?tab=damage&champ=Ahri&lvl=11&items=3100,3020&dt=practice&d.hp=6000');
  await p4.waitForSelector(S('px-stage'));
  await focusStage(p4);
  await p4.keyboard.press('q');
  await p4.waitForTimeout(300);
  await attack(p4);
  const badges = await p4.$$eval('[data-testid=px-badge]', (els) => els.map((e) => e.textContent));
  check('reduced motion: procs as text badges (no sprite effects), the hit list names Lich Bane on its own line', badges.some((b) => /Lich Bane/.test(b)) && (await p4.locator('[data-testid=px-fx]').count()) === 0 && (await p4.locator(`${S('px-hit-list')} li[data-proc^="item:3100"]`).count()) === 1 && /Lich Bane/.test(await text(p4, `${S('px-hit-list')} li[data-proc^="item:3100"]`)), badges.join(' | '));
  await c4.close();

  // phone
  const { ctx: m, page: mp } = await open(browser, PHONE, '/?tab=damage&champ=Vayne&lvl=11&items=3153,6672,3074&dt=practice&d.hp=3000');
  await mp.waitForSelector(S('px-stage'));
  const slots = await mp.$$eval('[data-testid=px-inv] .px__islot', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); }));
  check('phone: six item slots ≥ 44 px and the rune strip on the stage', slots.length === 6 && slots.every((v) => v >= 44) && await mp.locator(S('px-runes')).isVisible(), slots.join(','));
  for (let i = 0; i < 2; i++) { await waitAttack(mp); await mp.tap(S('px-dummy')); await mp.waitForTimeout(60); }
  await mp.tap(S('px-item-3'));
  await mp.waitForTimeout(60);
  check('phone: tapping the Hydra slot fires it (cooldown sweep), taps on the dummy show BotRK numbers', await mp.locator(S('px-item-cd-3')).isVisible() && (await floats(mp, 'item:3153')).length >= 1);
  await mp.locator(S('pixel-fight')).screenshot({ path: path.join(OUT, 'mobile-wb-procs-mid.png') });
  console.log('  shot mobile-wb-procs-mid.png');
  const o = await overflow(mp);
  check('phone: runes and items fit 360 px', o.sw <= o.iw, `${o.sw}/${o.iw} ${o.bad}`);
  await m.close();
}

async function smite(browser) {
  section('Smite trainer (/smite)');
  const S = (id) => `[data-testid="${id}"]`;
  const st = (page) => page.evaluate(() => window.__gvSmite.state());
  const adv = (page, ms) => page.evaluate((ms) => window.__gvSmite.advance(ms), ms);
  const until = async (page, pred, step = 20, max = 1500) => { for (let i = 0; i < max; i++) { const s = await st(page); if (!s || pred(s)) return s; await adv(page, step); } return st(page); };
  const outcome = (page) => page.getAttribute(S('smite-result'), 'data-outcome');
  const { ctx, page } = await open(browser, DESKTOP, '/smite?clock=manual&seed=7&diff=hard');
  await page.waitForSelector(S('smite-arena'));
  await page.waitForTimeout(300);
  check('/smite: idle arena, Baron by default, the Smite line at Unleashed Smite (1,000), not in the top nav', (await page.getAttribute(S('smite-arena'), 'data-phase')) === 'idle' && (await page.getAttribute(S('smite-threshold'), 'data-hp')) === '1000' && (await page.locator('[data-sprite="serpent"]').count()) === 1 && (await page.locator('.topnav a[href^="/smite"]').count()) === 0);
  await page.click('[data-testid=smite-help-open]');
  check('the how-to opens from the Help popover', /Too early/.test(await text(page, '[data-testid=smite-help-popover]')));
  await page.keyboard.press('Escape');
  await shot(page, 'desktop-smite-idle');
  // perfect timing
  await page.click(S('smite-start'));
  await until(page, (x) => x.t >= 1.5);
  await shot(page, 'desktop-smite-mid');
  const inRange = await until(page, (x) => x.hp <= x.threshold || !!x.result);
  await adv(page, 100);
  await page.keyboard.press('d');
  await page.waitForTimeout(60);
  const margin = num(await text(page, S('smite-r-margin')));
  check('perfect timing (100 ms after it comes in range, D): secured, with the reaction margin and the health at Smite', !inRange.result && (await outcome(page)) === 'secured' && margin >= 100 && margin <= 110 && num(await text(page, S('smite-r-hp'))) <= 1000, `margin ${margin} ms`);
  check('the score: streak 1, best reaction saved; the live region says “Secured”', (await text(page, S('smite-streak'))) === '1' && /\d+ ms/.test(await text(page, S('smite-best-ms'))) && /Secured/.test(await text(page, S('smite-live'))));
  await shot(page, 'desktop-smite-secured');
  // too early
  await page.click(S('smite-again'));
  await until(page, (x) => x.hp <= x.threshold * 2.2 || !!x.result);
  const before = (await st(page)).hp;
  await page.keyboard.press('d');
  await page.waitForTimeout(40);
  const after = await st(page);
  check('too early: Smite deals its damage, the charge is spent and the next cast is 15 s away', before > 1000 && Math.abs(before - after.hp - 1000) < 30 && after.charges === 1 && /Too early/.test(await text(page, S('smite-note'))) && await page.locator(S('smite-cd')).isVisible() && (await page.getAttribute(S('smite-charges'), 'data-left')) === '1', `${Math.round(before)} → ${Math.round(after.hp)}`);
  await page.keyboard.press('d');
  await page.waitForTimeout(40);
  check('a second Smite within 15 s is refused (“between casts”)', /between casts/.test(await text(page, S('smite-note'))) && (await st(page)).charges === 1);
  await until(page, (x) => !!x.result);
  check('…and the round is wasted (the monster is lost), the streak resets', (await outcome(page)) === 'wasted' && (await text(page, S('smite-streak'))) === '0');
  // stolen
  await page.click(S('smite-again'));
  const stolen = await until(page, (x) => !!x.result);
  await page.waitForTimeout(80);
  check('waiting too long on Hard: the enemy jungler steals it after a human reaction time (≥ 200 ms)', (await outcome(page)) === 'stolen' && stolen.result.enemyReactionMs >= 200 && /\d+ ms/.test(await text(page, S('smite-r-enemy'))), `${stolen.result.enemyReactionMs} ms`);
  await page.locator(S('smite-arena')).screenshot({ path: path.join(OUT, 'desktop-smite-stolen.png') });
  console.log('  shot desktop-smite-stolen.png');
  // tier and game time
  await page.click(S('smite-tier-primal'));
  const t1400 = await page.getAttribute(S('smite-threshold'), 'data-hp');
  const left1400 = parseFloat(await page.$eval(S('smite-threshold'), (e) => e.style.left));
  await page.click(S('smite-tier-smite'));
  const left600 = parseFloat(await page.$eval(S('smite-threshold'), (e) => e.style.left));
  check('the tier moves the Smite line: Primal 1,400 → Smite 600, and resets the round', t1400 === '1400' && (await page.getAttribute(S('smite-threshold'), 'data-hp')) === '600' && left600 < left1400 && (await page.getAttribute(S('smite-arena'), 'data-phase')) === 'idle' && param(page, 'tier') === 'smite');
  const hp20 = num((await text(page, S('smite-hp'))).split('/')[1]);
  await page.locator(S('smite-minute')).focus();
  for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(80);
  const hpLater = num((await text(page, S('smite-hp'))).split('/')[1]);
  check('a later game time (keyboard) raises the monster’s level and health', hpLater > hp20 && param(page, 'min') === '37' && /Level 1[6-8]/i.test(await text(page, S('smite-facts'))), `${hp20} → ${hpLater} (${await text(page, S('smite-facts'))})`);
  await page.click(S('smite-m-infernal-drake'));
  check('another monster: the Infernal Drake sprite, its own health, from 5:00', (await page.locator('[data-sprite="drake.infernal"]').count()) === 1 && param(page, 'm') === 'infernal-drake' && (await page.getAttribute(S('smite-minute'), 'min')) === '5');
  // key rebinding
  await page.click(S('smite-rebind'));
  await page.keyboard.press('c');
  check('rebinding refuses C (a site shortcut)', /site shortcuts/.test(await text(page, S('smite-bind-msg'))) && (await text(page, S('smite-key'))) === 'D');
  await page.keyboard.press('g');
  check('rebinding to G', (await text(page, S('smite-key'))) === 'G');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector(S('smite-arena'));
  check('the key is remembered (reload)', (await text(page, S('smite-key'))) === 'G');
  await page.keyboard.press('g');
  await page.waitForTimeout(40);
  check('the new key starts a round; D no longer smites', (await page.getAttribute(S('smite-arena'), 'data-phase')) === 'running');
  await until(page, (x) => x.hp <= x.threshold || !!x.result);
  await page.keyboard.press('d');
  await page.waitForTimeout(30);
  const noD = await st(page);
  await page.keyboard.press('g');
  await page.waitForTimeout(40);
  check('…G secures it', noD.charges === 2 && !noD.result && (await outcome(page)) === 'secured');
  await page.click(S('smite-key-d'));
  await ctx.close();

  // easy: no enemy; reduced motion: a text cue, no strike animation
  const { ctx: c2, page: p2 } = await open(browser, { ...DESKTOP, reducedMotion: 'reduce' }, '/smite?clock=manual&seed=3&diff=easy&m=ocean-drake&min=15');
  await p2.waitForSelector(S('smite-arena'));
  await p2.click(S('smite-start'));
  await until(p2, (x) => x.hp <= x.threshold || !!x.result);
  await adv(p2, 20);
  check('reduced motion: “In range — smite now” as text', await p2.locator(S('smite-cue')).isVisible());
  await p2.keyboard.press('d');
  await p2.waitForTimeout(40);
  check('reduced motion: no strike animation; the result in words', (await p2.locator(S('smite-strike')).count()) === 0 && (await outcome(p2)) === 'secured');
  await p2.click(S('smite-again'));
  await until(p2, (x) => !!x.result);
  check('Easy has no enemy jungler: waiting too long ends “too late” (your team finished it)', (await outcome(p2)) === 'late');
  await c2.close();

  // links in
  const { ctx: c3, page: p3 } = await open(browser, DESKTOP, '/?tab=damage&champ=Ahri&lvl=11&dt=practice');
  await p3.waitForSelector(S('px-smite-link'));
  await p3.click(S('px-smite-link'));
  await p3.waitForSelector(S('smite-arena'));
  check('the Damage tab links to the trainer (“Smite trainer →”)', new URL(p3.url()).pathname === '/smite');
  await go(p3, '/guide');
  check('the Guide links to the trainer', (await p3.locator('a[href="/smite"]').count()) >= 1);
  const sm = await (await p3.request.get(`${BASE}/sitemap.xml`)).text();
  const shell = await (await p3.request.get(`${BASE}/smite.html`)).text();
  check('a static shell (title) and a sitemap entry', /\/smite<\/loc>/.test(sm) && /<title>Smite trainer/.test(shell));
  await c3.close();

  // phone
  const { ctx: m, page: mp } = await open(browser, PHONE, '/smite?clock=manual&seed=11&diff=normal&m=infernal-drake&min=14');
  await mp.waitForSelector(S('smite-arena'));
  const btn = await mp.locator(S('smite-btn')).boundingBox();
  const hud = await mp.locator('.smite__hud').boundingBox();
  check('phone: a big SMITE button (the HUD’s full width, ≥ 64 px tall)', btn.height >= 64 && btn.width >= hud.width - 30, `${Math.round(btn.width)}×${Math.round(btn.height)} in ${Math.round(hud.width)}`);
  await mp.screenshot({ path: path.join(OUT, 'mobile-smite-idle.png') });
  console.log('  shot mobile-smite-idle.png');
  await mp.tap(S('smite-btn'));
  check('phone: a tap on SMITE starts the round', (await mp.getAttribute(S('smite-arena'), 'data-phase')) === 'running');
  await until(mp, (x) => x.t >= 1.2);
  await mp.locator(S('smite-arena')).screenshot({ path: path.join(OUT, 'mobile-smite-mid.png') });
  console.log('  shot mobile-smite-mid.png');
  await until(mp, (x) => x.hp <= x.threshold || !!x.result);
  await adv(mp, 60);
  await mp.tap(S('smite-btn'));
  await mp.waitForTimeout(60);
  check('phone: a tap in range secures it', (await outcome(mp)) === 'secured');
  await mp.locator(S('smite-arena')).screenshot({ path: path.join(OUT, 'mobile-smite-secured.png') });
  console.log('  shot mobile-smite-secured.png');
  const o = await overflow(mp);
  check('phone: the trainer fits 360 px', o.sw <= o.iw, `${o.sw}/${o.iw} ${o.bad}`);
  await m.close();
}

async function vocabulary(browser) {
  section('One badge vocabulary, beta once, explanations behind (?)');
  const { ctx, page } = await open(browser, DESKTOP, '/items/3118?champ=Karthus');
  const ORANGE = 'rgb(240, 138, 93)';
  const orangeEstimates = () => page.$$eval('.est, .tag--est, .grade--c, [data-testid=tag-estimate]', (els, o) => els.filter((e) => { const cs = getComputedStyle(e); return cs.color === o || cs.borderTopColor === o; }).length, ORANGE);
  const warnTexts = () => page.$$eval('.tag--warn', (els) => els.map((e) => e.textContent.trim()));
  const LOSES = /over cap|not ownable|cost|not usable|not counted|excluded|already in build|not modelled/i;
  const pages = ['/items/3118?champ=Karthus', '/?champ=Jinx&items=3031,3046,3094,3036,3072,6676', '/champions/Karthus/damage', '/items?champ=Jinx', '/match/NA1_5625991781?p=3'];
  const bad = [];
  for (const u of pages) {
    await go(page, u);
    if (u.startsWith('/match')) await page.waitForSelector('[data-testid=items-tab]');
    const n = await orangeEstimates();
    const w = (await warnTexts()).filter((t) => !LOSES.test(t));
    if (n || w.length) bad.push(`${u}: ${n} orange estimate marks; orange tags ${w.join(', ')}`);
  }
  check('no orange estimate marks anywhere; orange outlines only mean “loses value”', bad.length === 0, bad.join(' | '));
  await go(page, '/items/3157');
  check('grade C reads “C est.” and the estimate mark is a dotted “est.”', (await page.locator('.grade--c:has-text("C")').first().textContent()).replace(/\s+/g, '') === 'Cest.' && (await page.locator('.est').count()) >= 1 && /est\./.test(await page.locator('.est').first().textContent()));
  await go(page, '/?champ=Jinx&items=3031,3046');
  check('beta appears once, in the footer; not in the top bar or on the build page', (await page.locator('header [data-testid=beta], .topbar .beta').count()) === 0 && (await page.locator('footer [data-testid=beta]').count()) === 1 && (await page.locator('[data-testid=private-beta]').count()) === 0);
  await go(page, '/match');
  check('match pages say “private beta”', /private beta/.test(await text(page, '[data-testid=private-beta]')));
  await go(page, '/?champ=Jinx&items=3031,3046');
  check('the hero’s legend is behind a (?) and not printed', (await page.locator('.hero .legend').count()) === 0);
  await page.click('[data-testid=hero-help-open]');
  check('…which opens with the legend text', /gold spent/.test(await text(page, '[data-testid=hero-help-popover]')));
  await page.keyboard.press('Escape');
  check('Escape closes it and returns focus to the (?)', (await page.locator('[data-testid=hero-help-popover]').count()) === 0 && (await page.evaluate(() => document.activeElement?.getAttribute('data-testid'))) === 'hero-help-open');
  await go(page, '/champions/Karthus/damage');
  await page.click('[data-testid=ranks-help-open]');
  check('rules move into Help verbatim (ability ranks)', /R unlocks at 6, 11 and 16/.test(await text(page, '[data-testid=ranks-help-popover]')));
  await ctx.close();
}

async function expert(browser) {
  section('Simple by default, Expert switch');
  const { ctx, page } = await open(browser, DESKTOP, '/?champ=Jinx&items=3031,3046,3094', { expert: false });
  const vis = (sel) => page.locator(sel).first().isVisible().catch(() => false);
  check('Simple is the default: the switch is off', (await page.getAttribute('[data-testid=expert-switch]', 'role')) === 'switch' && (await page.getAttribute('[data-testid=expert-switch]', 'aria-checked')) === 'false');
  check('Simple: one headline number and one bar — the 5-term equation is hidden', await vis('[data-testid=hero-value]') && !(await vis('[data-testid=hero-sum]')) && await vis('.hero__bar'));
  check('Simple: the per-item list without cost / stats / passive columns, runes and assumptions', await vis('.btable') && !(await vis('.btable .col-cost')) && !(await vis('.btable .col-passive')) && !(await vis('[data-testid=rune-results]')));
  check('Simple: playstyle and grades are not in the context bar', !(await vis('[data-testid=playstyle]')) && !(await vis('.ctx__grades')));
  await page.click('[data-testid=see-next]');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('tab') === 'next');
  check('“See best next item →” (the one primary action) opens Next item, with the next items and no own-value columns', (await page.locator('[data-testid=next-table] tbody tr').filter({ has: page.locator('td') }).evaluateAll((rs) => rs.filter((r) => getComputedStyle(r).display !== "none").length)) <= 5 && !(await vis('[data-testid=next-table] .col-own')) && !(await vis('.next-head__controls')));
  await go(page, '/?tab=damage&champ=Ahri&dt=practice&d.hp=3000');
  check('Simple damage: Model DPS and the played dummy (stage, HUD, pixel panel); no model replay button, no combo, rotation modes, sources, log or dummy fields', await vis('[data-testid=dps-value]') && await vis('[data-testid=px-stage]') && await vis('[data-testid=px-hud]') && await vis('[data-testid=px-panel]') && !(await vis('[data-testid=px-watch]')) && !(await vis('[data-testid=dv-combo]')) && !(await vis('.dps__controls [role=radiogroup]')) && !(await vis('[data-testid=dps-sources]')) && !(await vis('[data-testid=dps-log]')) && !(await vis('[data-testid="dummy-d.hp"]')));
  await page.keyboard.press('x');
  await page.waitForFunction(() => document.querySelector('[data-testid=expert-switch]')?.getAttribute('aria-checked') === 'true');
  check('X switches Expert on: every detail appears', await vis('[data-testid=dv-combo]') && await vis('[data-testid=dps-sources]') && await vis('[data-testid=px-watch]'));
  const other = await ctx.newPage();
  await other.goto(BASE + '/?champ=Jinx&items=3031,3046,3094', { waitUntil: 'networkidle' });
  check('the choice survives a reload / a new page (gv.expert)', (await other.getAttribute('[data-testid=expert-switch]', 'aria-checked')) === 'true' && await other.locator('[data-testid=hero-sum]').isVisible());
  await page.click('[data-testid=expert-switch]');
  await other.waitForFunction(() => document.querySelector('[data-testid=expert-switch]')?.getAttribute('aria-checked') === 'false', null, { timeout: 5000 });
  check('…and syncs across tabs', !(await other.locator('[data-testid=hero-sum]').isVisible()));
  await other.close();
  // shared links with Expert-only parameters
  await go(page, '/?champ=Jinx&items=3031,3046,3094&play=40&g=ab');
  check('Simple + a link with Expert-only parameters: “Custom assumptions (2) · Show · Reset”', /Custom assumptions \(2\)/.test(await text(page, '[data-testid=custom-assumptions]')) && await vis('[data-testid=custom-show]') && await vis('[data-testid=custom-reset]'));
  const valWith = num(await text(page, '[data-testid=hero-value]'));
  await page.click('[data-testid=custom-show]');
  await page.waitForFunction(() => document.querySelector('[data-testid=expert-switch]')?.getAttribute('aria-checked') === 'true');
  check('“Show” switches to Expert and the chip goes', (await page.locator('[data-testid=custom-assumptions]').count()) === 0 && param(page, 'play') === '40');
  await page.click('[data-testid=expert-switch]');
  await page.click('[data-testid=custom-reset]');
  await page.waitForFunction(() => !new URL(location.href).searchParams.has('play'));
  check('“Reset” removes them (and the value changes back)', (await page.locator('[data-testid=custom-assumptions]').count()) === 0 && !param(page, 'g') && num(await text(page, '[data-testid=hero-value]')) !== valWith);
  await ctx.close();
}

async function workbench(browser) {
  section('Workbench (preview at /workbench)');
  const { ctx, page } = await open(browser, DESKTOP, '/', { expert: false });
  await page.waitForSelector('[data-testid=first-visit]');
  check('first visit: one question, a search field, one yellow button, “Continue without a champion”; no context bar', /Who are you playing\?/.test(await text(page, '#fv-title')) && (await page.locator('[data-testid=first-visit] .btn--primary').count()) === 1 && (await page.locator('[data-testid=fv-skip]').count()) === 1 && (await page.locator('.ctxbar').count()) === 0 && (await page.locator('[data-testid=fv-search]').evaluate((e) => e === document.activeElement)));
  await shot(page, 'desktop-workbench-first-visit');
  await page.keyboard.type('ahri');
  await page.keyboard.press('Enter');
  await page.waitForSelector('[data-testid=workbench]');
  const example = param(page, 'items');
  check('picking fills an example build once, with the inline hint', param(page, 'champ') === 'Ahri' && (example || '').split(',').length >= 2 && /Example build — replace any slot/.test(await text(page, '[data-testid=example-hint]')));
  check('Value is the default tab: one headline number and one bar (Simple)', (await page.getAttribute('[data-testid=wbtab-value]', 'aria-selected')) === 'true' && await page.locator('[data-testid=hero-value]').isVisible() && !(await page.locator('[data-testid=hero-sum]').isVisible()));
  check('the loadout: champion, level, target, the stage as one read-only line in Simple, six slots, runes, pin', await page.locator('[data-testid=lo-champion]').isVisible() && await page.locator('[data-testid=lo-level]').isVisible() && await page.locator('[data-testid=lo-stage-line]').isVisible() && (await page.locator('[data-testid=lo-stage]').count()) === 0 && (await page.locator('[data-testid=loadout] .slot').count()) === 6 && (await page.locator('[data-testid=loadout] [data-testid=rune-editor]').count()) === 1 && (await page.locator('[data-testid=lo-pin]').count()) === 1);
  // the picker, docked over the results
  await page.click('[data-testid=loadout] [data-slot="0"] .slot__main');
  await page.waitForSelector('[data-testid=item-picker]');
  check('a slot opens the item picker docked over the results (tabs out of the way)', (await page.locator('.wb__results [data-testid=item-picker]').count()) === 1 && (await page.locator('[data-testid=wbtab-value]').count()) === 0);
  await shot(page, 'desktop-workbench-picker');
  await page.keyboard.type('void staff');
  await page.keyboard.press('Enter');
  await page.waitForFunction((ex) => new URL(location.href).searchParams.get('items') !== ex, example);
  await page.keyboard.press('Escape');
  check('replacing a slot ends the example hint', (await page.locator('[data-testid=example-hint]').count()) === 0);
  // tabs and lazy damage
  check('the damage tab is not mounted while hidden', (await page.locator('[data-testid=wb-damage]').count()) === 0);
  await page.keyboard.press('2');
  await page.waitForSelector('[data-testid=wb-damage] [data-testid=dps-value]');
  check('2 → Damage, “Over a fight” first: Model DPS, the played dummy, fight length', param(page, 'tab') === 'damage' && (await page.getAttribute('[data-testid=dv-fight]', 'aria-selected')) === 'true' && await page.locator('[data-testid=px-stage]').isVisible() && await page.locator('[data-testid=dps-duration]').isVisible());
  check('level, items and runes are not repeated inside the damage views', (await page.locator('[data-testid=wb-damage] [data-testid=dmg-level]').count()) === 0 && (await page.locator('[data-testid=wb-damage] .slot').count()) === 0 && (await page.locator('[data-testid=wb-damage] [data-testid=rune-editor]').count()) === 0);
  await shot(page, 'desktop-workbench-damage-simple');
  await page.click('[data-testid=dv-cast]');
  check('“One cast each”: the ability cards', (await page.locator('[data-testid=wb-damage] [data-testid=ability-cards] .acard').count()) >= 5);
  check('Simple: no combo view and no dummy / caster panels', (await page.locator('[data-testid=dv-combo]').count()) === 0 && (await page.locator('[data-testid=wb-damage] [data-testid=dummy]').count()) === 0);
  await page.keyboard.press('3');
  await page.waitForSelector('[data-testid=wb-stats]');
  check('3 → Stats (the damage tab unmounts)', (await page.locator('[data-testid=wb-damage]').count()) === 0 && (await page.locator('[data-testid=wb-stats] [data-testid=stat-table]').count()) === 1 && (await page.locator('[data-testid=champion-sheet]').count()) === 0);
  await shot(page, 'desktop-workbench-stats-simple');
  await page.keyboard.press('4');
  await page.waitForSelector('[data-testid=wb-next]');
  check('4 → Next item', (await page.locator('[data-testid=wb-next] [data-testid=next-table], [data-testid=wb-next] [data-testid=swap-table], [data-testid=wb-next] .swap-loading').count()) >= 1);
  await shot(page, 'desktop-workbench-next-simple');
  // Expert
  await page.keyboard.press('x');
  await page.waitForFunction(() => document.querySelector('[data-testid=expert-switch]')?.getAttribute('aria-checked') === 'true');
  check('Expert: the stage control, playstyle and grades join the loadout', (await page.locator('[data-testid=lo-stage]').count()) === 1 && (await page.locator('[data-testid=lo-expert] [data-testid=playstyle]').count()) === 1 && (await page.locator('[data-testid=lo-expert] .ctx__grades').count()) === 1);
  await shot(page, 'desktop-workbench-next-expert');
  await page.keyboard.press('3');
  await page.waitForSelector('[data-testid=champion-sheet]');
  check('Expert Stats: the champion sheet (from the champion page)', await page.locator('[data-testid=champion-sheet] [data-testid=fit-table]').isVisible());
  await shot(page, 'desktop-workbench-stats-expert', { fullPage: true });
  await page.keyboard.press('2');
  await page.waitForSelector('[data-testid=wb-damage]');
  check('Expert Damage: combo view, dummy and caster panels (without level / runes)', (await page.locator('[data-testid=dv-combo]').count()) === 1 && (await page.locator('[data-testid=wb-damage] [data-testid=dummy]').count()) === 1 && (await page.locator('[data-testid=wb-damage] [data-testid=ranks]').count()) === 1 && (await page.locator('[data-testid=wb-damage] [data-testid=dmg-level]').count()) === 0);
  await page.click('[data-testid=dv-fight]');
  await page.waitForSelector('[data-testid=wb-damage] [data-testid=dps-value]');
  await shot(page, 'desktop-workbench-damage-expert', { fullPage: true });
  await page.keyboard.press('1');
  await page.waitForSelector('[data-testid=wb-value]');
  check('Expert Value: the 5-term equation and the cost / stats / passive columns', await page.locator('[data-testid=hero-sum]').isVisible() && await page.locator('.btable .col-passive').first().isVisible());
  await shot(page, 'desktop-workbench-value-expert', { fullPage: true });
  // the drawer over the results, the loadout stays visible
  await page.click('.btable tbody tr >> nth=0');
  await page.waitForSelector('[data-testid=item-drawer]');
  const lo = await page.locator('[data-testid=loadout]').boundingBox();
  const dr = await page.locator('[data-testid=item-drawer]').boundingBox();
  check('an item opens the drawer over the results; the loadout stays visible', !!lo && !!dr && lo.x + lo.width <= dr.x && await page.locator('[data-testid=loadout]').isVisible());
  await shot(page, 'desktop-workbench-drawer');
  await page.keyboard.press('Escape');
  await page.keyboard.press('x');
  await page.waitForFunction(() => document.querySelector('[data-testid=expert-switch]')?.getAttribute('aria-checked') === 'false');
  await page.keyboard.press('1');
  await shot(page, 'desktop-workbench-value-simple', { fullPage: true });
  // restore, shared link wins, Items untouched
  const stored = page.url();
  const p2 = await ctx.newPage();
  await p2.goto(BASE + '/', { waitUntil: 'networkidle' });
  await p2.waitForSelector('[data-testid=workbench]');
  check('opening /workbench with no loadout in the link restores the last loadout of this device', new URL(p2.url()).searchParams.get('champ') === 'Ahri' && new URL(p2.url()).searchParams.get('items') === new URL(stored).searchParams.get('items'));
  await p2.goto(BASE + '/?champ=Jinx&items=3031', { waitUntil: 'networkidle' });
  check('a shared link always wins over the saved loadout', new URL(p2.url()).searchParams.get('champ') === 'Jinx' && new URL(p2.url()).searchParams.get('items') === '3031');
  await p2.goto(BASE + '/items', { waitUntil: 'networkidle' });
  await p2.waitForSelector('[data-testid=item-table]');
  check('visiting the workbench never re-weights Items: / stays generic', !new URL(p2.url()).searchParams.get('champ') && /Any champion/.test(await text(p2, '[data-testid=champion-button]')));
  await p2.close();
  // timing
  await go(page, '/?champ=Jinx&items=3031,3046,3094,3036,3072,6676');
  await page.waitForSelector('[data-testid=workbench]');
  await timed(page, 'workbench: picker opens on a full build', () => page.click('[data-testid=loadout] [data-slot="2"] .slot__main'), { budget: 150 });
  await page.keyboard.press('Escape');
  await page.waitForSelector('[data-testid=wbtab-value]');
  await page.keyboard.press('c');
  await page.waitForSelector('.champ-picker input');
  await page.keyboard.type('Karthus');
  await timed(page, 'workbench: champion switch re-values the loadout', () => page.keyboard.press('Enter'), { budget: 400 });
  check('the champion switch landed', param(page, 'champ') === 'Karthus' && /Karthus/.test(await text(page, '[data-testid=lo-champion-name]')));
  await ctx.close();

  // phone
  const { ctx: m, page: mp } = await open(browser, PHONE, '/?champ=Jinx&items=3031,3046,3094', { expert: false });
  await mp.waitForSelector('[data-testid=loadout-strip]');
  let o = await overflow(mp);
  check('phone: a loadout strip on top, the Value tab below, no horizontal scroll', (await mp.locator('[data-testid=loadout]').count()) === 0 && o.sw <= o.iw, `${o.sw}/${o.iw} ${o.bad}`);
  await shot(mp, 'mobile-workbench-value', { fullPage: true });
  await mp.click('[data-testid=wbtab-damage]');
  await mp.waitForSelector('[data-testid=dps-value]');
  o = await overflow(mp);
  check('phone: Damage fits 360 px', o.sw <= o.iw, `${o.sw}/${o.iw} ${o.bad}`);
  await shot(mp, 'mobile-workbench-damage', { fullPage: true });
  await mp.click('[data-testid=loadout-strip]');
  await mp.waitForSelector('[data-testid=loadout-sheet] [data-testid=loadout]');
  check('phone: the strip opens the loadout in a sheet', (await mp.locator('[data-testid=loadout-sheet] .slot').count()) === 6);
  await shot(mp, 'mobile-workbench-loadout-sheet');
  await mp.click('[data-testid=loadout-sheet] [data-slot="3"] .slot__main');
  await mp.waitForSelector('[data-testid=item-picker]');
  check('phone: a slot in the sheet opens the picker sheet', (await mp.locator('[data-testid=loadout-sheet]').count()) === 0 && await mp.locator('[data-testid=item-picker]').isVisible());
  await m.close();
}

async function redirects(browser) {
  section('Old addresses → the new ones, with the same headline numbers');
  // e2e/redirect-baseline.json was recorded from the old pages (/build, /dummy, /champions/:id/damage, the table at /)
  // before they were deleted (Phase 3b).
  const base = JSON.parse(fs.readFileSync(path.join(__dirname, 'redirect-baseline.json'), 'utf8'));
  const { ctx, page } = await open(browser, DESKTOP, '/items');
  const WANT = { build: '/', dummy: '/', champdmg: '/', table: '/items' };
  for (const c of base) {
    await page.goto(BASE + c.url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    const got = {};
    for (const [k, sel] of Object.entries(c.sel)) {
      if (sel.startsWith('COUNT:')) got[k] = await page.locator(sel.slice(6)).count();
      else { await page.waitForSelector(sel.split(' >> ')[0], { timeout: 15000 }).catch(() => {}); got[k] = ((await page.locator(sel).first().textContent().catch(() => '')) || '').replace(/\s+/g, ' ').trim().slice(0, 80); }
    }
    const same = Object.keys(c.got).every((k) => got[k] === c.got[k]);
    check(`${c.url} → ${new URL(page.url()).pathname}: same numbers (${Object.entries(c.got).map(([k, v]) => `${k} ${String(v).slice(0, 18)}`).join(', ')})`, same && new URL(page.url()).pathname === WANT[c.kind], same ? '' : `was ${JSON.stringify(c.got)}, now ${JSON.stringify(got)}`);
  }
  await page.goto(BASE + '/build?champ=Jinx&items=3031&tab=stats', { waitUntil: 'networkidle' });
  check('/build keeps every parameter (tab=stats → the Stats tab)', new URL(page.url()).pathname === '/' && param(page, 'tab') === 'stats' && param(page, 'items') === '3031');
  await page.goto(BASE + '/dummy?champ=Zed&sec=abilities', { waitUntil: 'networkidle' });
  check('/dummy?sec=abilities → the Damage tab’s “One cast each”, with the old default stage pinned', param(page, 'tab') === 'damage' && param(page, 'dv') === 'cast' && param(page, 'scn') === 'mid-bruiser');
  await page.goto(BASE + '/workbench?champ=Jinx&items=3031', { waitUntil: 'networkidle' });
  check('/workbench (the preview address) → /', new URL(page.url()).pathname === '/' && param(page, 'champ') === 'Jinx');
  await ctx.close();
}

async function match(browser) {
  section('Match analysis (dev mock: anonymised fixtures, no Riot calls)');
  const { ctx, page } = await open(browser, DESKTOP, '/match');
  check('nav has “Matches”, it is active, and the context bar is hidden there', /Matches/.test(await text(page, '.topnav__link.is-active')) && (await page.locator('.ctxbar').count()) === 0);
  await page.click('[data-testid=measured-open]');
  check('measured vs estimated is explained on the search page (behind “Measured vs estimate (?)”)', (await page.locator('[data-testid=measured-legend] [data-testid=tag-measured]').count()) === 1 && (await page.locator('[data-testid=measured-legend] [data-testid=tag-estimate]').count()) === 1);
  await page.keyboard.press('Escape');
  check('region defaults to EUW', (await page.inputValue('[data-testid=platform]')) === 'euw1');
  await page.fill('[data-testid=riot-id]', 'Tester');
  await page.click('[data-testid=search-go]');
  check('a Riot ID without a tag is explained, not sent', /Add the tag after a #/.test(await text(page, '[data-testid=riot-id-help]')) && (await page.getAttribute('[data-testid=riot-id]', 'aria-invalid')) === 'true' && !param(page, 'id'));
  await page.selectOption('[data-testid=platform]', 'na1');
  await go(page, '/match');
  check('the region is remembered on this device', (await page.inputValue('[data-testid=platform]')) === 'na1');
  check('no key notice while the Riot key is fine', (await page.locator('[data-testid=key-notice]').count()) === 0);
  const apiCalls = [];
  page.on('request', (r) => { const u = new URL(r.url()); if (u.pathname.startsWith('/api/match/')) apiCalls.push(u.pathname); });
  await page.selectOption('[data-testid=platform]', 'euw1');
  await page.fill('[data-testid=riot-id]', 'Tester#DEV');
  await page.keyboard.press('Enter');
  await page.waitForSelector('[data-testid=game-row]');
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=game-row]').length === 10, null, { timeout: 15000 });
  const row0 = await text(page, '[data-testid=game-row]');
  check('search → 10 recent games with champion, result, queue, KDA and final items (URL holds the search)', param(page, 'id') === 'Tester#DEV' && param(page, 'pf') === 'euw1' && /Akali\s*Victory/.test(row0) && /Ranked Solo\/Duo/.test(row0) && /18 \/ 5 \/ 14/.test(row0) && (await page.locator('[data-testid=game-row] >> nth=0 >> .mitem img').count()) >= 6, row0.slice(0, 120));
  await shot(page, 'desktop-match-list');
  await page.click('[data-testid=load-more]');
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=game-row]').length === 20, null, { timeout: 15000 });
  await page.click('[data-testid=load-more]');
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=game-row]').length === 23, null, { timeout: 15000 });
  check('“Load more” loads the next pages until Riot lists no more', (await page.locator('[data-testid=list-end]').count()) === 1 && (await page.locator('[data-testid=load-more]').count()) === 0);
  const fullBefore = apiCalls.filter((u) => !u.endsWith('/summary')).length;
  check('the list loads one small summary per game, never the full match + timeline', apiCalls.filter((u) => u.endsWith('/summary')).length === 23 && fullBefore === 0, `${apiCalls.length} calls, ${fullBefore} full`);

  // one game
  await page.click('[data-testid=game-open] >> nth=0');
  await page.waitForSelector('[data-testid=items-tab]');
  check('opening a game fetches the full match (with timeline) once', apiCalls.filter((u) => !u.endsWith('/summary')).length === 1 && apiCalls.includes('/api/match/NA1_5625991781'), apiCalls.filter((u) => !u.endsWith('/summary')).join(' '));
  const akali = fixture('NA1_5625991781').info.participants.find((p) => p.participantId === 3);
  check('opening a game → /match/<id>?p=<participant> with all 10 players (measured) and the player selected', /\/match\/NA1_5625991781$/.test(new URL(page.url()).pathname) && param(page, 'p') === '3' && (await page.locator('[data-testid=player-row]').count()) === 10 && (await page.getAttribute('[data-testid=select-3]', 'aria-current')) === 'true');
  check('anonymised: no real Riot ID from the fixture is shown', !(await page.textContent('main')).includes(akali.riotIdGameName) && /Tester#DEV/.test(await text(page, '[data-testid=player-panel] h2')));
  check('old-patch banner (16.16 vs the site’s data)', /Played on patch 16\.16/.test(await text(page, '[data-testid=old-patch]')) && (await page.locator('[data-testid=measured-help]').count()) === 1);
  check('back link returns to the player’s games', /Tester#DEV/.test(await text(page, '[data-testid=back-to-list]')));
  const total = num(await text(page, '[data-testid=measured-total]'));
  const rowVals = await page.$$eval('[data-testid=item-row] [data-testid=row-value]', (els) => els.map((e) => Number(e.textContent.split(' ')[0].replace(/[^\d]/g, ''))));
  const baseVal = num((await text(page, '[data-testid=row-base] .mrow2__val')).split(' ')[0]);
  const runesRow = (await page.locator('[data-testid=row-runes]').count()) ? num((await text(page, '[data-testid=row-runes] .mrow2__val')).split(' ')[0]) : 0;
  const sum = rowVals.reduce((a, b) => a + b, 0) + runesRow + baseVal;
  check('Items tab: the measured total is Riot’s, and items + runes + base & kit add up to it', total === akali.totalDamageDealtToChampions && Math.abs(sum - total) <= rowVals.length + 2, `measured ${total} (Riot ${akali.totalDamageDealtToChampions}), rows ${rowVals.length} + runes ${runesRow} + base ${baseVal} = ${sum}`);
  const runeRows = await page.locator('[data-testid=match-rune-row]').count();
  const eRow = page.locator('[data-testid=match-rune-row][data-rune="8112"]');
  check('match view: the player’s real rune page with one row per rune and shard; Riot-reported values carry the solid “measured” tag', runeRows === 9 && (await page.locator('[data-testid=match-runes] [data-testid=rune-summary]').count()) === 1 && (await eRow.locator('[data-testid=tag-measured]').count()) >= 1 && /Total Damage Dealt/.test(await eRow.textContent()), `${runeRows} rows; ${(await eRow.textContent()).replace(/\s+/g, ' ').slice(0, 100)}`);
  const owned = await page.$$eval('[data-testid=item-row]', (rs) => rs.map((r) => r.querySelector('[data-testid=row-owned]')?.textContent || ''));
  check('every item row shows how long it was owned (and when)', owned.length > 5 && owned.every((t) => /\d+(\.\d)? min/.test(t) && /\d+:\d\d–/.test(t)), owned.slice(0, 3).join(' | '));
  const rab = page.locator('[data-testid=item-row][data-item="3089"]');
  check('a briefly owned item (Rabadon’s, 2.5 min) is flagged short and its model value sits next to its cost', /2\.5 min/.test(await text(page, '[data-testid=item-row][data-item="3089"] [data-testid=row-owned]')) && (await rab.locator('.mrow2__owned.is-short').count()) === 1 && /\/ 3,500/.test(await text(page, '[data-testid=item-row][data-item="3089"] [data-testid=row-gold]')), await text(page, '[data-testid=item-row][data-item="3089"]'));
  check('column labels: estimates are labelled “estimate”, the value column “model value in this build”', (await page.locator('.mrows__head [data-testid=tag-estimate]').count()) >= 4 && /Model value in this build/i.test(await text(page, '.mrows__head')));
  check('Hextech Rocketbelt shows its measured active damage (lower bound)', /≥\s*\d/.test(await text(page, '[data-testid=item-row][data-item="3152"] [data-testid=row-active]')));
  await page.click('[data-testid=method-open]');
  check('the method is one click away (popover)', /Pieces/.test(await text(page, '[data-testid=method-popover]')) && /not gold you earned/.test(await text(page, '[data-testid=method-popover]')));
  await page.keyboard.press('Escape');
  check('Escape closes the method popover and returns focus to its button', (await page.locator('[data-testid=method-popover]').count()) === 0 && (await page.evaluate(() => document.activeElement?.getAttribute('data-testid'))) === 'method-open');
  await shot(page, 'desktop-match-items', { fullPage: true });
  await page.click('.mitems__bar [role=radio]:has-text("Damage mitigated")');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('m') === 'mitigated');
  const mModel = num(await text(page, '[data-testid=mit-model]')), mRiot = num(await text(page, '[data-testid=mit-riot]'));
  check('mitigation: our modelled figure and Riot’s damageSelfMitigated side by side, with why they differ', mRiot === akali.damageSelfMitigated && mModel > 0 && mModel !== mRiot && /does not document/.test(await text(page, '[data-testid=mit-why]')), `model ${mModel} vs Riot ${mRiot}`);
  await shot(page, 'desktop-match-mitigation');
  check('the engine’s notes are a collapsed list on the player view', (await page.locator('[data-testid=analysis-notes]:not([open])').count()) === 1);
  await page.click('[data-testid=analysis-notes] summary');
  const notes = await page.$$eval('[data-testid=analysis-note]', (els) => els.map((e) => e.textContent));
  check('…which opens to the warnings (patch mismatch among them)', notes.length >= 1 && notes.some((n) => /patch 16\.16/.test(n)), notes.slice(0, 2).join(' | '));

  // Matches ↔ Workbench (Phase 6)
  const href = await page.getAttribute('[data-testid=open-in-workbench]', 'href');
  const hq = new URL(BASE + href).searchParams;
  check('“Open in workbench” carries the player’s champion, level, final items and rune page', hq.get('champ') === 'Akali' && hq.get('lvl') === String(akali.champLevel) && (hq.get('items') || '').split(',').length >= 5 && /^[A-Z]\d{4}[A-Z]\d{4}-\d{3}$/.test(hq.get('rp') || '') && hq.get('from') === 'match:NA1_5625991781:3', href);
  await page.click('[data-testid=open-in-workbench]');
  await page.waitForSelector('[data-testid=workbench]');
  check('…the workbench opens that loadout with a line back to the game', /Akali/.test(await text(page, '[data-testid=lo-champion-name]')) && (await page.locator('[data-testid=loadout] .slot--filled').count()) >= 5 && /Your page/.test(await text(page, '[data-testid=rune-source]')) && (await page.locator('[data-testid=from-match]').count()) === 1);
  await page.click('[data-testid=back-to-match]');
  await page.waitForSelector('[data-testid=items-tab]');
  check('“Back to the game” returns to the match and the player', /\/match\/NA1_5625991781$/.test(new URL(page.url()).pathname) && param(page, 'p') === '3');
  await page.click('[data-testid=player-panel] .mplayer__items [data-testid=match-item] >> nth=0');
  await page.waitForSelector('[data-testid=item-drawer]');
  check('a match item icon opens the item drawer (the player stays selected)', !!param(page, 'item') && param(page, 'p') === '3');
  await page.keyboard.press('Escape');

  await page.click('[data-testid=select-1]');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('p') === '1');
  check('selecting another player re-analyses for them (URL p=1)', /Shen/.test(await text(page, '[data-testid=player-panel] h2')) && (await page.getAttribute('[data-testid=select-1]', 'aria-current')) === 'true');
  await page.click('[data-testid=select-3]');
  await page.locator('[data-testid=mtab-items]').focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForSelector('[data-testid=timeline-tab]');
  const cols = await page.locator('[data-testid=dmg-chart] .mchart__col').count();
  check('Timeline tab (keyboard): per-minute bars, purchase markers and actual stats over time', param(page, 'tab') === 'timeline' && cols >= 35 && (await page.locator('[data-testid=buy-marker]').count()) >= 5 && (await page.locator('[data-testid=stat-charts] .mstat').count()) >= 6, `${cols} minutes`);
  await page.click('.mitems__bar [role=radio]:has-text("Item (estimate)")');
  check('the chart can colour the measured bars by item (estimate)', (await page.locator('[data-testid=dmg-chart] .mchart__seg.is-base').count()) > 10);
  await shot(page, 'desktop-match-timeline', { fullPage: true });
  await page.keyboard.press('3');
  await page.waitForSelector('[data-testid=totals-tab]');
  const recon = await page.$$eval('[data-testid=recon-line] .mrecon__text', (els) => els.map((e) => e.textContent));
  const balanced = recon.filter((t) => /^measured (physical|magic|true) damage/.test(t)).every((t) => { const n = (t.match(/\d[\d,]*/g) || []).map((x) => Number(x.replace(/,/g, ''))); return Math.abs(n[0] - n.slice(1).reduce((a, b) => a + b, 0)) <= 1; });
  check('Totals tab: Riot’s numbers and a reconciliation that balances (measured = items + runes + base & kit)', num(await text(page, '[data-testid=m-dealt] td')) === akali.totalDamageDealtToChampions && num(await text(page, '[data-testid=m-mitigated] td')) === akali.damageSelfMitigated && recon.length >= 3 && balanced, recon.slice(0, 3).join(' | '));
  await shot(page, 'desktop-match-totals', { fullPage: true });

  await go(page, '/match/NA1_5327776887?p=1');
  await page.waitForSelector('[data-testid=items-tab]');
  check('a game a season old (15.14) gets the old-patch banner too', /Played on patch 15\.14/.test(await text(page, '[data-testid=old-patch]')));

  // states
  expectApiErrors = true;
  const state = async (riotId, testid) => {
    await go(page, '/match');
    await page.fill('[data-testid=riot-id]', riotId);
    await page.click('[data-testid=search-go]');
    await page.waitForSelector(`[data-testid=${testid}]`, { timeout: 10000 });
    return text(page, `[data-testid=${testid}]`);
  };
  const priv = await state('Private#BETA', 'state-private');
  check('401 → “private testing” explained (production key pending, browser’s own login prompt)', /private testing/.test(priv) && /production API key/.test(priv) && /browser asks/.test(priv), priv.slice(0, 120));
  await shot(page, 'desktop-match-private');
  check('503 → key expired/unavailable', /unavailable right now/.test(await state('Expired#DEV', 'state-key')));
  check('404 → unknown Riot ID, with the region', /No player called Nobody#EUW on EUW/.test(await state('Nobody#EUW', 'state-notFound')));
  check('no Summoner’s Rift games → explained', /No Summoner’s Rift games/.test(await state('Aram#DEV', 'state-no-games')));
  const busy = await state('Busy#DEV', 'state-busy');
  check('429 → “Riot is busy” with a countdown', /Riot is busy/.test(busy) && (await page.locator('[data-testid=retry-countdown]').count()) === 1);
  await shot(page, 'desktop-match-busy');
  await page.waitForSelector('[data-testid=game-row]', { timeout: 10000 });
  check('…and it retries by itself after Retry-After', (await page.locator('[data-testid=game-row]').count()) >= 1);
  await go(page, '/match/NA1_1');
  await page.waitForSelector('[data-testid=state-notFound]');
  check('unknown match id → “This game was not found”', /This game was not found/.test(await text(page, '[data-testid=state-notFound]')));
  // private beta with the owner sign-in (X-Basic on data endpoints; /api/login signs in)
  apiMode = 'gate';
  const gctx = await browser.newContext(DESKTOP);
  await mockApi(gctx);
  const gp = await gctx.newPage();
  gp.on('pageerror', (e) => consoleErrors.push(`${gp.url()} :: pageerror ${String(e).slice(0, 300)}`));
  await gp.goto(BASE + '/match?id=Tester%23DEV&pf=euw1', { waitUntil: 'networkidle' });
  await gp.waitForSelector('[data-testid=state-private]');
  check('private beta: a clear “Sign in (owner only)” link to /api/login', /Sign in \(owner only\)/.test(await text(gp, '[data-testid=signin]')) && (await gp.getAttribute('[data-testid=signin]', 'href')) === '/api/login' && (await gp.getAttribute('[data-testid=signin]', 'target')) === '_blank');
  await shot(gp, 'desktop-match-private-signin');
  const [login] = await Promise.all([gctx.waitForEvent('page'), gp.click('[data-testid=signin]')]);
  await login.waitForLoadState();
  check('…which opens the sign-in in a new tab', new URL(login.url()).pathname === '/api/login');
  await login.close();
  await gp.bringToFront();
  await gp.evaluate(() => window.dispatchEvent(new Event('focus')));
  await gp.waitForSelector('[data-testid=game-row]', { timeout: 10000 });
  check('…and coming back to the tab retries by itself: the games load', (await gp.locator('[data-testid=game-row]').count()) >= 1 && (await gp.locator('[data-testid=state-private]').count()) === 0);
  await gctx.close();

  // key rejected: said up front by /api/health, before any search
  apiMode = 'expired';
  await go(page, '/match');
  await page.waitForSelector('[data-testid=key-notice]');
  check('health says the key is rejected → “Match data unavailable: Riot key expired” before searching', /Match data unavailable: Riot key expired/.test(await text(page, '[data-testid=key-notice]')));
  await shot(page, 'desktop-match-key-notice');

  apiMode = 'private';
  await go(page, '/match/NA1_5625991781?p=3');
  await page.waitForSelector('[data-testid=state-private]');
  check('a match link while the API is private shows the private-beta state', /private testing/.test(await text(page, '[data-testid=state-private]')));
  apiMode = null;
  expectApiErrors = false;
  await ctx.close();

  // phone
  const { ctx: m, page: mp } = await open(browser, PHONE, '/match?id=Tester%23DEV&pf=euw1');
  await mp.waitForSelector('[data-testid=game-row]');
  await mp.waitForTimeout(400);
  let o = await overflow(mp);
  check('phone: game list fits 360 px', o.sw <= o.iw, `${o.sw}/${o.iw} ${o.bad}`);
  await shot(mp, 'mobile-match-list', { fullPage: true });
  await go(mp, '/match/NA1_5625991781?p=3');
  await mp.waitForSelector('[data-testid=items-tab]');
  o = await overflow(mp);
  check('phone: the match page fits 360 px (overview as cards, item rows stacked)', o.sw <= o.iw, `${o.sw}/${o.iw} ${o.bad}`);
  await shot(mp, 'mobile-match-overview');
  await mp.evaluate(() => document.querySelector('[data-testid=player-panel]').scrollIntoView({ block: 'start' }));
  await shot(mp, 'mobile-match-items');
  for (const t of ['timeline', 'totals']) {
    await mp.click(`[data-testid=mtab-${t}]`);
    await mp.waitForSelector(`[data-testid=${t}-tab]`);
    o = await overflow(mp);
    check(`phone: ${t} tab fits 360 px`, o.sw <= o.iw, `${o.sw}/${o.iw} ${o.bad}`);
    await mp.evaluate(() => document.querySelector('[data-testid=player-panel]').scrollIntoView({ block: 'start' }));
    await shot(mp, `mobile-match-${t}`);
  }
  await m.close();
}

async function states(browser) {
  section('Loading, error and not-found states');
  // (no console/network listeners here: this flow fails requests on purpose)
  const ctx = await browser.newContext(DESKTOP);
  const page = await ctx.newPage();
  let block = true;
  await page.route('**/data/items.json', (r) => (block ? r.abort() : r.continue()));
  await page.goto(BASE + '/items');
  await page.waitForSelector('.empty--error');
  check('data failure shows an error state with a retry', (await page.locator('.empty--error button:has-text("Try again")').count()) === 1, await text(page, '.empty--error .empty__body'));
  await shot(page, 'desktop-error-state');
  block = false;
  await page.click('.empty--error button:has-text("Try again")');
  await page.waitForSelector('[data-testid=item-table]');
  check('retry recovers without a reload', (await page.locator('[data-testid=ranked-rows] tr[data-item]').count()) === 107);
  await ctx.close();

  const slow = await browser.newContext(DESKTOP);
  const sp = await slow.newPage();
  await sp.route('**/data/*.json', async (r) => { await new Promise((res) => setTimeout(res, 900)); r.continue(); });
  await sp.goto(BASE + '/?champ=Jinx&items=3031,3046', { waitUntil: 'commit' });
  await sp.waitForSelector('.skel');
  check('slow data shows a skeleton inside the real chrome', (await sp.locator('.skel').count()) > 10 && (await sp.locator('.topbar').count()) === 1);
  await sp.screenshot({ path: path.join(OUT, 'desktop-loading-skeleton.png') });
  await sp.waitForSelector('[data-testid=hero-value]');
  await slow.close();

  const { ctx: c2, page: p2 } = await open(browser, DESKTOP, '/items/999999');
  check('unknown item id → “Item not found” with a way back', /Item not found/.test(await text(p2, '.empty__title')));
  await go(p2, '/champions/Nobody');
  check('unknown champion → “Champion not found”', /Champion not found/.test(await text(p2, '.empty__title')));
  await go(p2, '/definitely/not/a/page');
  check('unknown path → the styled 404 route', /nothing at this address/i.test(await text(p2, '.page--404 h1')));
  await c2.close();
}

async function mobile(browser) {
  section('Phone (360×740): cards, sheets, picker, touch reorder, swap');
  const { ctx, page } = await open(browser, PHONE, '/items');
  let o;
  check('table becomes cards on mobile: 107 ranked legendaries, the not-ranked group behind its toggle', (await page.locator('[data-testid=item-cards] .card').count()) === 107 && (await page.locator('[data-testid=item-table]').count()) === 0 && (await page.locator('[data-testid=unranked-cards]').count()) === 0 && (await page.locator('[data-testid=unranked-head]').count()) === 1);
  await page.tap('[data-testid=cchip-open]');
  await page.waitForSelector('.sheet');
  await shot(page, 'mobile-context-sheet');
  await page.tap('.sheet .sheet__head .btn');
  await page.tap('[data-testid=champion-button]');
  await page.waitForSelector('.champ-picker');
  await page.fill('.champ-picker input', 'gar');
  await shot(page, 'mobile-champion-picker');
  await page.tap('.champ-tile:has-text("Garen")');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('champ') === 'Garen');
  await page.waitForSelector('.champ-picker', { state: 'detached' });
  await page.tap('[data-testid=cchip-open]');
  await page.waitForSelector('.sheet [data-testid=playstyle]');
  o = await overflow(page);
  check('mobile: champion picked from the context chip; the playstyle control is in its sheet', o.sw <= o.iw && /scaled down/.test(await text(page, '.sheet [data-testid=playstyle-note]')), `${o.sw} vs ${o.iw} ${o.bad}`);
  await shot(page, 'mobile-context-playstyle');
  await page.tap('.sheet__head .btn');
  await shot(page, 'mobile-table-garen');
  await page.tap('.card >> nth=0');
  await page.waitForSelector('[data-testid=item-drawer]');
  await shot(page, 'mobile-item-sheet');
  o = await overflow(page);
  check('mobile item sheet: no horizontal scroll', o.sw <= o.iw, `${o.sw} vs ${o.iw} ${o.bad}`);
  await page.tap('.detail__close');
  await page.evaluate(() => document.querySelector('[data-testid=toggle-unranked]').scrollIntoView({ block: 'center' }));
  await page.tap('[data-testid=toggle-unranked]');
  await page.waitForSelector('[data-testid=unranked-cards] .card');
  o = await overflow(page);
  check('mobile not-ranked cards carry the cost note, no horizontal scroll', (await page.locator('[data-testid=unranked-cards] [data-testid=costnote]').count()) === 4 && o.sw <= o.iw, `${o.sw} vs ${o.iw} ${o.bad}`);
  await shot(page, 'mobile-table-unranked');

  await go(page, '/?champ=Garen&items=3078,3047,3053,3742');
  await page.tap('[data-testid=loadout-strip]');
  await page.waitForSelector('[data-testid=loadout-sheet]');
  check('mobile workbench: the loadout sheet holds the stage, auto-selected', (await page.getAttribute('[data-testid=loadout-sheet] [data-testid=stage]', 'data-auto')) === 'true', await text(page, '[data-testid=stage-note]'));
  await page.tap('[data-testid=loadout-sheet] [data-slot="4"] .slot__main');
  await page.waitForSelector('[data-testid=item-picker]');
  await shot(page, 'mobile-wb-picker');
  await page.fill('[data-testid=picker-search]', 'thornmail');
  await page.waitForTimeout(150);
  await page.tap('.prow >> nth=0');
  await page.waitForFunction(() => (new URL(location.href).searchParams.get('items') || '').split(',').length === 5);
  check('mobile: tap adds an item and the sheet stays open for the next slot', (await page.locator('[data-testid=item-picker]').count()) === 1 && /Slot 6/.test(await text(page, '.picker__head h2')));
  await page.tap('.picker__head .btn');

  // touch reordering: tap "Reorder", tap an item, move it
  const order0 = param(page, 'items');
  await page.tap('[data-testid=loadout-strip]');
  await page.waitForSelector('[data-testid=loadout-sheet] [data-testid=reorder]');
  await page.tap('[data-testid=loadout-sheet] [data-testid=reorder]');
  await page.waitForSelector('[data-testid=arrange]');
  await page.tap('[data-testid=loadout-sheet] [data-slot="0"] .slot__main');
  await page.tap('[data-testid=move-right]');
  await page.tap('[data-testid=move-right]');
  await shot(page, 'mobile-wb-reorder');
  await page.tap('[data-testid=arrange] .btn--primary');
  const a = order0.split(','); const moved = [a[1], a[2], a[0], ...a.slice(3)].join(',');
  await page.tap('[data-testid=loadout-sheet] .sheet__head .btn');
  check('mobile: touch reordering with move-left / move-right controls', param(page, 'items') === moved && (await page.locator('[data-testid=arrange]').count()) === 0, `${order0} → ${param(page, 'items')}`);
  o = await overflow(page);
  check('mobile build: no horizontal scroll', o.sw <= o.iw, `${o.sw} vs ${o.iw} ${o.bad}`);
  await page.evaluate(() => window.scrollTo(0, 600));
  await shot(page, 'mobile-wb-scrolled');
  await page.tap('#wbtab-stats');
  await page.waitForSelector('.stable');
  o = await overflow(page);
  check('mobile per-stat tab: no horizontal scroll', o.sw <= o.iw, `${o.sw} vs ${o.iw} ${o.bad}`);
  await shot(page, 'mobile-wb-per-stat', { fullPage: true });
  await page.tap('#wbtab-next');
  await page.waitForSelector('[data-testid=next-table]');
  o = await overflow(page);
  check('mobile next-item tab: no horizontal scroll', o.sw <= o.iw, `${o.sw} vs ${o.iw} ${o.bad}`);
  await page.locator('[data-testid=next-add]').first().tap();
  await page.waitForSelector('[data-testid=swap-table]');
  o = await overflow(page);
  check('mobile: a full build shows the swap table, no horizontal scroll', (await page.locator('[data-testid=swap-row]').count()) >= 1 && o.sw <= o.iw, `${o.sw} vs ${o.iw} ${o.bad}`);
  await page.evaluate(() => document.querySelector('[data-testid=swap-table]').scrollIntoView({ block: 'start' }));
  await page.evaluate(() => window.scrollBy(0, -160));
  await shot(page, 'mobile-wb-best-swap');
  await go(page, '/champions/Garen?champ=Garen');
  await shot(page, 'mobile-champion-full', { fullPage: true });
  await go(page, '/items/3118?champ=Karthus');
  await shot(page, 'mobile-item-full', { fullPage: true });
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  const all = { routes, table, story, consistency, build, damage, caps, runes, dummy, play, procs, smite, match, pages, states, mobile, vocabulary, expert, workbench, redirects };
  try {
    for (const [name, fn] of Object.entries(all)) {
      if (only && only !== name) continue;
      currentFlow = name;
      try { await fn(browser); } catch (e) {
        const where = (String(e.stack).split('\n').find((l) => l.includes('flows.cjs')) || '').trim();
        const active = lastPage ? await lastPage.evaluate(() => `${document.activeElement && document.activeElement.tagName}.${document.activeElement && document.activeElement.className} @ ${location.pathname}${location.search}`).catch(() => '') : '';
        if (lastPage) await lastPage.screenshot({ path: path.join(OUT, `FAILED-${name}.png`) }).catch(() => {});
        check(`${name}: flow completed`, false, `${String(e).split('\n')[0]} | ${where} | focus: ${active}`);
      }
    }
  } finally { await browser.close(); }

  currentFlow = 'global';
  section('Global assertions');
  check('(f) no console errors, page errors, CSP violations or failed requests anywhere', consoleErrors.length === 0, consoleErrors.slice(0, 5).join(' || '));
  check('(f) no requests to any origin other than the page’s own', foreign.size === 0, [...foreign].slice(0, 5).join(' '));
  if (pairs.length) { section('Item page vs one-item build'); for (const p of pairs) console.log(`  ${p}`); }
  if (heroSix.length) { section('Jinx: six-item build page as rendered'); for (const p of heroSix) console.log(`  ${p}`); }
  if (timings.length) {
    section('Timings (input event → last DOM update, in the page)');
    for (const t of timings) console.log(`  ${String(t.ms === null ? 'n/a' : t.ms.toFixed(0) + ' ms').padStart(8)}  ${t.label}${t.note ? ` (${t.note})` : ''}`);
  }
  const perFlow = {};
  for (const r of results) { const f = (perFlow[r.flow] ??= { n: 0, ok: 0 }); f.n++; if (r.ok) f.ok++; }
  console.log(`\nChecks per section: ${Object.entries(perFlow).map(([k, v]) => `${k} ${v.ok}/${v.n}`).join(' · ')}`);
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed${failed.length ? `, ${failed.length} FAILED:` : ''}`);
  for (const f of failed) console.log(`  ✗ ${f.name} — ${f.detail}`);
  process.exit(failed.length ? 1 : 0);
})();
