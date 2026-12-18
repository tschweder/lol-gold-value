// Step 9: auto-build panel, receipt layout, champion landing URLs, share link, 404, tour.
const { open, shot, outline, text } = require('./lib');
(async () => {
  let { browser, page } = await open('desktop');
  await page.locator('.in-hint-x').click({ timeout: 2000 }).catch(() => {});
  await page.locator('.build.a .act.auto').click(); await page.waitForTimeout(900);
  await shot(page, 'desktop-92-auto-build-open');
  const ab = await page.evaluate(() => { const m = document.querySelector('#ab'); const r = m.getBoundingClientRect(); return { r: r.toJSON(), txt: m.innerText, html: m.outerHTML.replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>').replace(/style="[^"]*"/g, '').slice(0, 5000) }; });
  console.log('AB rect', JSON.stringify(ab.r)); console.log('AB TEXT', ab.txt.replace(/\n+/g, ' | ')); console.log(ab.html);
  await browser.close();
})();
