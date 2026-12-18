// Step 13: mobile (iPhone 14 emulation) - landing, tabs, pickers, popovers.
const { open, shot, outline, text } = require('./lib');
(async () => {
  const { browser, page } = await open('mobile');
  console.log('viewport', page.viewportSize(), 'UA mobile', await page.evaluate(() => navigator.userAgent.slice(0, 60)));
  await shot(page, 'mobile-01-landing-with-tour-hint');
  await page.locator('.in-hint-x').tap({ timeout: 2000 }).catch(() => console.log('no hint'));
  await page.waitForTimeout(300);
  await shot(page, 'mobile-01-landing');
  await shot(page, 'mobile-01-landing-fullpage', { fullPage: true });
  const m = await page.evaluate(() => ({ html: getComputedStyle(document.documentElement).fontSize, body: getComputedStyle(document.body).fontSize, scrollH: document.documentElement.scrollHeight, scrollW: document.documentElement.scrollWidth, innerW: innerWidth,
    sticky: [...document.querySelectorAll('*')].filter(e => ['sticky', 'fixed'].includes(getComputedStyle(e).position) && e.getBoundingClientRect().width > 0).map(e => e.tagName + '.' + (typeof e.className === 'string' ? e.className : '') + '#' + e.id + ' ' + getComputedStyle(e).position + ' top:' + getComputedStyle(e).top + ' bottom:' + getComputedStyle(e).bottom + ' ' + JSON.stringify(Object.values(e.getBoundingClientRect().toJSON()).slice(0, 4).map(Math.round))) }));
  console.log(JSON.stringify(m, null, 1));
  await outline(page, '.app', 3, 60);
  // scroll down and screenshot sticky behaviour
  await page.evaluate(() => window.scrollTo(0, 500)); await page.waitForTimeout(400);
  await shot(page, 'mobile-02-scrolled-sticky');
  await page.evaluate(() => window.scrollTo(0, 0));
  // tabs
  const tabs = page.locator('nav.tabs button.tab');
  for (let i = 0; i < 4; i++) {
    await tabs.nth(i).tap(); await page.waitForTimeout(600);
    const name = ['build', 'target', 'breakdown', 'morestats'][i];
    await shot(page, `mobile-1${i}-tab-${name}`);
    await shot(page, `mobile-1${i}-tab-${name}-fullpage`, { fullPage: true });
    console.log(name, 'scrollY', await page.evaluate(() => scrollY), 'scrollH', await page.evaluate(() => document.documentElement.scrollHeight), 'scrollW', await page.evaluate(() => document.documentElement.scrollWidth));
  }
  await tabs.nth(0).tap(); await page.waitForTimeout(400);
  await browser.close();
})();
