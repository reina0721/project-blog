import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

// Run against a built blog served by preview.mjs, including the isolated Gallery fixture.
const origin = process.argv[2] || 'http://127.0.0.1:4326';
const scene = await (await fetch(new URL('/__backdrop/scene.json', origin))).json();
const routes = scene.urls[scene.defaultLocale];
const cycle = scene.layout.faces.map(face => face.key);
const settled = key => `.study-field[data-settled="${key}"][data-face="${key}"]`;
const browser = await chromium.launch({ executablePath: chromium.executablePath() });
const errors = [];

async function ready(page, key) {
  await page.locator(settled(key)).waitFor({ timeout: 15000 });
  assert.equal(await page.locator('body').getAttribute('data-page-template'),key);
}

try {
  for (const mobile of [false,true]) {
    const page = await browser.newPage({
      viewport: mobile ? {width: 390, height: 844} : {width: 1280, height: 800},
      isMobile: mobile, hasTouch: mobile, reducedMotion: mobile ? 'reduce' : 'no-preference',
    });
    page.on('pageerror', error => errors.push(error.message));
    if (mobile) await page.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(kind, ...args) {
        return kind.includes('webgl') ? null : getContext.call(this,kind,...args);
      };
    });
    await page.goto(new URL(routes[cycle[0]] + '?view=drawing',origin).href);
    for (const key of cycle) {
      await ready(page,key);
      assert.equal(await page.locator('.study-field').getAttribute('data-faces'),String(cycle.length));
      if (key === 'gallery') assert.equal(await page.locator('.study-field').getAttribute('data-theme'),'gallery');
      if (mobile) {
        assert(await page.locator('[data-action=replay]').isDisabled());
        assert(await page.locator('.study-field canvas').first().evaluate(el => !!el.getContext('2d')));
      }
      await page.locator('[data-action=next]').click();
    }
    await ready(page,cycle[0]);
    console.log(`${mobile ? 'Mobile, reduced motion, Canvas 2D' : 'Desktop'}: visited ${cycle.length} faces and returned to the first.`);
    if (mobile) { await page.close(); continue; }

    await page.locator('[data-action=proof]').click();
    await page.locator('.main-nav a[href="' + routes.blog + '"]').click();
    await page.waitForSelector('.study-field[data-face=blog]');
    await page.locator('.main-nav a[href="' + routes.archive + '"]').dispatchEvent('click');
    await page.waitForSelector('.study-field[data-face=archive]');
    await page.locator('.main-nav a[href="' + routes.about + '"]').dispatchEvent('click');
    await ready(page,'about');
    await page.evaluate(() => history.back());
    await ready(page,'archive');
    await page.locator('main [data-reading-entry][href]').first().click();
    await ready(page,'article');
    const firstArticle = page.url();
    // Detect a spurious restart even if an animation could finish before the assertion.
    await page.evaluate(() => {
      window.backdropCameraStarts = 0;
      const field = document.querySelector('.study-field');
      window.observedBackdrop = field;
      new MutationObserver(records => {
        if (records.some(r => r.attributeName === 'data-settled')) window.backdropCameraStarts++;
      }).observe(field,{attributes:true});
    });
    const sibling = page.locator('main [data-reading-entry][href]').first();
    const articleHref = await sibling.getAttribute('href');
    assert(articleHref && articleHref !== new URL(firstArticle).pathname,'Expected a link to another article.');
    await sibling.click();
    await page.waitForURL(url => url.pathname === new URL(articleHref,origin).pathname);
    await ready(page,'article');
    assert.deepEqual(await page.evaluate(() => [
      window.observedBackdrop === document.querySelector('.study-field'),window.backdropCameraStarts,
    ]),[true,0]);
    await page.evaluate(() => history.back());
    await page.waitForURL(firstArticle);
    await ready(page,'article');
    await page.close();
    console.log('Rapid redirects, browser back and article-to-article camera continuity passed.');
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
