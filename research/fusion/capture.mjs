import { chromium } from 'playwright-core';

const timeout = 8_000;
const lifetime = 30_000;
const maxEntries = 24;
const maxBytes = 32 * 1024 * 1024;
const maxPixels = 8_000_000;
const concurrency = 2;
const cache = new Map();
const pending = new Map();
const waiting = [];
let cachedBytes = 0;
let running = 0;
let browser;

const hiddenChrome = `
  .site-header, .fusion-controls, .route-progress, #site-drawer, .skip {
    visibility: hidden !important;
  }
  html { scroll-behavior: auto !important; }
`;
// Preserve layout and its background even on long, scrolled articles. Destination
// text and media belong to the live DOM, including the Home portrait animation.
const paperOnly = `
  body main, body main *, body main *::before, body main *::after { visibility: hidden !important; }
  body main .stage-field { visibility: visible !important; }
`;
const outgoingArt = paperOnly + `
  body main :is(img, picture, video, canvas, .portrait-crop, .portrait-crop *) {
    visibility: visible !important;
  }
`;
const layerStyles = new Map([['full', ''], ['paper-art', paperOnly], ['outgoing-art', outgoingArt]]);

function integer(name, value, max) {
  if (!Number.isSafeInteger(value) || value < 1 || value > max) {
    throw new RangeError(`Capture ${name} is out of range.`);
  }
  return value;
}

function scrollPosition(value) {
  if (!Number.isFinite(value) || value < 0 || value > 10_000_000) {
    throw new RangeError('Capture scroll position is out of range.');
  }
  return Math.round(value);
}

function localPage(origin, href) {
  const base = new URL(origin);
  const url = new URL(href, base);
  if (base.protocol !== 'http:' || base.hostname !== '127.0.0.1' ||
      url.origin !== base.origin || url.username || url.password ||
      !['', '/'].includes(base.pathname) || base.search || base.hash ||
      base.username || base.password || url.pathname.startsWith('/__fusion/')) {
    throw new TypeError('Capture requires a same-origin preview page on 127.0.0.1.');
  }
  url.hash = '';
  url.searchParams.set('__fusion_capture', '1');
  return url;
}

function acquireBrowser() {
  if (browser) return browser;
  const launching = chromium.launch({ executablePath: chromium.executablePath(), timeout });
  browser = launching;
  launching.then(
    instance => instance.once('disconnected', () => { if (browser === launching) browser = undefined; }),
    () => { if (browser === launching) browser = undefined; },
  );
  return launching;
}

export async function closeCaptureBrowser() {
  const instance = browser;
  browser = undefined;
  await (await instance?.catch(() => null))?.close();
}

async function withCaptureSlot(callback) {
  if (running < concurrency) running++;
  else await new Promise(resolve => waiting.push(resolve));
  try { return await callback(); }
  finally {
    const next = waiting.shift();
    if (next) next();
    else running--;
  }
}

async function render(url, { width, height, dpr, scrollX, scrollY, layer }) {
  const instance = await acquireBrowser();
  const context = await instance.newContext({
    viewport: { width, height },
    deviceScaleFactor: dpr,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  });
  try {
    // Only this evaluation origin and its local assets are visible to Chromium.
    await context.route('**/*', route => {
      const target = new URL(route.request().url());
      return target.origin === url.origin ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    await page.goto(url.href, { waitUntil: 'load', timeout });
    await page.locator('body[data-page-template]').waitFor({ timeout, state: 'attached' });
    await page.addStyleTag({ content: hiddenChrome + layerStyles.get(layer) });
    await page.evaluate(async ({ scrollX, scrollY }) => {
      window.scrollTo(scrollX, scrollY);
      const visible = [...document.images].filter(img => {
        const bounds = img.getBoundingClientRect();
        return bounds.width && bounds.height && bounds.bottom > 0 && bounds.top < innerHeight;
      });
      await Promise.race([
        Promise.allSettled([document.fonts.ready, ...visible.map(img => img.decode())]),
        new Promise(resolve => setTimeout(resolve, 1_200)),
      ]);
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }, { scrollX, scrollY });
    return await page.screenshot({ animations: 'disabled', caret: 'hide', timeout, type: 'png' });
  } finally {
    await context.close();
  }
}

function drop(key) {
  cachedBytes -= cache.get(key).png.length;
  cache.delete(key);
}

function remember(key, png) {
  if (png.length >= maxBytes) return;
  cache.set(key, { png, expires: Date.now() + lifetime });
  cachedBytes += png.length;
  while (cache.size > maxEntries || cachedBytes > maxBytes) drop(cache.keys().next().value);
}

export async function capturePaper({
  origin, href, width, height, dpr = 1, scrollY = 0, scrollX = 0, layer = 'full', revision = '',
}) {
  const url = localPage(origin, href);
  width = integer('width', width, 3_840);
  height = integer('height', height, 3_840);
  if (!Number.isFinite(dpr) || dpr < 1 || dpr > 3 || width * height * dpr ** 2 > maxPixels) {
    throw new RangeError('Capture pixel count is out of range.');
  }
  scrollX = scrollPosition(scrollX);
  scrollY = scrollPosition(scrollY);
  if (!layerStyles.has(layer)) throw new RangeError('Unknown capture layer.');
  const key = JSON.stringify([url.href, width, height, dpr, scrollX, scrollY, layer, revision]);
  const saved = cache.get(key);
  if (saved) {
    drop(key);
    if (saved.expires > Date.now()) {
      cache.set(key, saved);
      cachedBytes += saved.png.length;
      return saved.png;
    }
  }
  if (pending.has(key)) return pending.get(key);
  if (pending.size >= maxEntries) throw new Error('Too many queued captures.');
  const options = { width, height, dpr, scrollX, scrollY, layer };
  const capture = withCaptureSlot(async () => {
    try {
      const png = await render(url, options);
      remember(key, png);
      return png;
    } finally {
      pending.delete(key);
    }
  });
  pending.set(key, capture);
  return capture;
}
