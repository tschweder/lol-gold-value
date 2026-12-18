// Step 4a: inspect the build pane's item area structure.
const { open, shot, outline, text } = require('./lib');
(async () => {
  const { browser, page } = await open('desktop');
  await page.locator('.in-hint-x').click({ timeout: 2000 }).catch(() => {});
  const html = await page.evaluate(() => {
    const pane = document.querySelector('section.pane-build');
    const kids = [...pane.children].map(c => c.tagName + '.' + c.className + '#' + c.id);
    const items = pane.children[pane.children.length - 1];
    return { kids, html: items.outerHTML.replace(/style="[^"]*"/g, '').replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>').slice(0, 5000) };
  });
  console.log(html.kids); console.log(html.html);
  await browser.close();
})();
