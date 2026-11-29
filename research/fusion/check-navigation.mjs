import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const origin = process.argv[2] || 'http://127.0.0.1:4328';
const response = await fetch(new URL('/__fusion/routes.json', origin));
assert(response.ok, 'Start the fusion preview before running the browser checks.');
const routes = await response.json();
const browser = await chromium.launch({ executablePath: chromium.executablePath() });
const failures = [];
const studyUrl = '/about?study=work';

function watchErrors(page) {
  page.on('pageerror', error => failures.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource:')) {
      failures.push(message.text());
    }
  });
}

async function open(lang, pageOptions = {}, beforeLoad, configure, entry = 'home') {
  const page = await browser.newPage(pageOptions);
  page.setDefaultTimeout(10000);
  watchErrors(page);
  await page.addInitScript(() => {
    const trace = {
      frames: [], stages: 0, entryGroups: [], headerFrames: [], headerHandoffs: [],
      centerFrames: [], centerSample: null,
      traceHeader: false,
    };
    window.fusionQa = trace;
    document.addEventListener('animationstart', event => {
      const target = event.target;
      if (event.animationName === 'group-arrive' && target.matches('#main [data-enter-group]')) {
        trace.entryGroups.push({ href: location.pathname, classes: [...target.classList] });
      }
    });
    new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        if (node instanceof Element && node.matches('.fusion-work-stage')) trace.stages++;
      }
    }).observe(document, { childList: true, subtree: true });

    function coverPixels(cover) {
      return cover.getContext('2d').getImageData(0, 0, cover.width, cover.height).data;
    }

    function uniformAlpha(pixels, alpha) {
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i] !== alpha) return false;
      return true;
    }

    // The visual selection can change and the canvas can be removed in one
    // callback. Sample the actual cover at the handoff, before it is removed.
    const removeAttribute = Element.prototype.removeAttribute;
    Element.prototype.removeAttribute = function (name) {
      if (trace.traceHeader && name === 'data-fusion-selection-held') {
        const cover = document.querySelector('canvas.fusion-header-cover:not([hidden])');
        trace.headerHandoffs.push(!!cover && uniformAlpha(coverPixels(cover), 255));
      }
      return removeAttribute.call(this, name);
    };

    // Read after the rendering callback, when the mask and selected link are
    // both in the state the browser will use to paint this frame.
    new MutationObserver(() => {
      if (!trace.traceHeader) return;
      const stage = document.querySelector('.fusion-work-stage[data-phase="reveal"]');
      const cover = document.querySelector('canvas.fusion-header-cover');
      const progress = Number(stage?.dataset.progress);
      const header = document.querySelector('.site-header');
      if (!stage || !header || !cover || cover.hidden) return;
      const bounds = cover.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const points = [...header.querySelectorAll('.leading-current > *, .main-nav .nav-label, [data-drawer-toggle]')]
        .map(node => node.getBoundingClientRect())
        .filter(box => box.width && box.height);
      const pixels = coverPixels(cover);
      const alphas = points.map(box => {
        const x = Math.floor((box.left + box.width / 2 - bounds.left) * cover.width / bounds.width);
        const y = Math.floor((box.top + box.height / 2 - bounds.top) * cover.height / bounds.height);
        return pixels[(y * cover.width + x) * 4 + 3];
      });
      const markers = [...header.querySelectorAll('.main-nav .nav-marker')].filter(marker => {
        const style = getComputedStyle(marker);
        const box = marker.getBoundingClientRect();
        return style.visibility === 'visible' && Number(style.opacity) > 0 && box.width && box.height;
      }).map(marker => marker.closest('a')?.pathname);
      const coverStyle = getComputedStyle(cover);
      trace.headerFrames.push({
        progress, retreat: Number(stage.dataset.retreat) || 0, alphas, markers,
        fullyCovered: uniformAlpha(pixels, 255),
        layerAbove: Number(coverStyle.zIndex) > Number(getComputedStyle(header).zIndex),
        opacity: Number(coverStyle.opacity), visible: coverStyle.visibility === 'visible',
        interactive: coverStyle.pointerEvents !== 'none',
      });
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-progress', 'data-retreat'] });

    function scanSwirl(gl, width, height) {
      const row = new Uint8Array(width * 4);
      let split = false;
      let softened = false;
      // Separate meaningful openings from single-pixel AA along the rim.
      for (const y of [.15, .23, .31, .39, .47, .55, .63, .71, .79, .87]) {
        gl.readPixels(0, Math.floor(y * height), width, 1, gl.RGBA, gl.UNSIGNED_BYTE, row);
        let region;
        let size = 0;
        const distinct = [];
        for (let i = 3; i < row.length; i += 4) {
          const alpha = row[i];
          if (alpha > 8 && alpha < 247) {
            softened = true;
            continue;
          }
          const next = alpha >= 247;
          if (next !== region) {
            if (size >= width * .012 && distinct.at(-1) !== region) distinct.push(region);
            region = next;
            size = 0;
          }
          size++;
        }
        if (size >= width * .012 && distinct.at(-1) !== region) distinct.push(region);
        if (distinct.filter(opaque => !opaque).length > 1) split = true;
      }
      return { split, softened };
    }

    function measureBlog(gl, width, height, rgba) {
      const title = document.querySelector('#main .post-list li:first-child [data-entry-title]');
      const box = title?.getBoundingClientRect();
      if (!box?.width || !box.height) return;
      const clear = [.25, .5, .75].every(x => rgba(box.x + x * box.width, box.y + box.height / 2)[3] <= 8);
      let opacity = 1;
      for (let element = title; element && element.id !== 'main'; element = element.parentElement) {
        opacity *= Number(getComputedStyle(element).opacity);
      }
      const main = document.querySelector('#main');
      return {
        clear,
        opacity: opacity * Number(getComputedStyle(main).opacity),
        color: getComputedStyle(title).color,
        ...scanSwirl(gl, width, height),
      };
    }

    function textBounds(element) {
      const range = document.createRange();
      range.selectNodeContents(element);
      const { x, y, width, height } = range.getBoundingClientRect();
      return { x, y, width, height };
    }

    function measureChoreography(header, stage, rgba) {
      const leading = header.querySelector('.site-leading');
      const current = leading.querySelector('.leading-current');
      const outgoing = leading.querySelector('.leading-art');
      const mainNav = header.querySelector('.main-nav .nav-label');
      const nav = mainNav?.getClientRects().length ? mainNav : header.querySelector('[data-drawer-toggle]');
      const projection = document.querySelector('[data-fusion-article-title]');
      const stageDepth = Number(getComputedStyle(stage).zIndex);
      const sample = node => {
        const style = getComputedStyle(node);
        const box = (node.firstElementChild ?? node).getBoundingClientRect();
        const clip = leading.getBoundingClientRect();
        const top = Math.max(clip.top, box.top);
        const bottom = Math.min(clip.bottom, box.bottom);
        const translate = parseFloat(style.translate.split(' ')[1]) || 0;
        return {
          opacity: style.visibility === 'visible' && bottom > top ? Number(style.opacity) : 0,
          translate,
          paper: rgba(box.x + box.width / 2, (top + bottom) / 2)[3],
        };
      };
      let title;
      if (projection) {
        const bounds = textBounds(projection);
        const style = getComputedStyle(projection);
        const depth = Number(style.zIndex);
        const afterStage = !!(stage.compareDocumentPosition(projection) & Node.DOCUMENT_POSITION_FOLLOWING);
        title = {
          ...bounds,
          text: projection.textContent.trim(),
          opacity: style.visibility === 'visible' ? Number(style.opacity) : 0,
          foreground: depth > stageDepth || (depth === stageDepth && afterStage),
          paper: rgba(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)[3],
        };
      }
      const navStyle = getComputedStyle(nav);
      const navBox = nav.getBoundingClientRect();
      return {
        current: sample(current),
        outgoing: sample(outgoing),
        nav: {
          x: navBox.x,
          y: navBox.y,
          width: navBox.width,
          opacity: Number(navStyle.opacity) * Number(getComputedStyle(header).opacity),
        },
        title,
      };
    }

    function captureCenterFrame(gl, stage, progress) {
      const { width, height } = stage.getBoundingClientRect();
      const widthPx = gl.drawingBufferWidth, heightPx = gl.drawingBufferHeight;
      const pixel = new Uint8Array(4);
      function rgba(x, y) {
        const px = Math.min(widthPx - 1, Math.max(0, Math.floor(x * widthPx / width)));
        const py = Math.min(heightPx - 1, Math.max(0, Math.floor(y * heightPx / height)));
        gl.readPixels(px, heightPx - 1 - py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        return Array.from(pixel);
      }
      const header = document.querySelector('.site-header');
      const markers = [...header.querySelectorAll('.main-nav .nav-marker')].flatMap(marker => {
        const style = getComputedStyle(marker);
        const box = marker.getBoundingClientRect();
        return box.width > 0 && style.visibility === 'visible' && Number(style.opacity) > .05
          ? [{ href: marker.closest('a')?.pathname, x: box.left + box.width / 2,
            paper: rgba(box.left + box.width / 2, box.top + box.height / 2)[3] }]
          : [];
      });
      const positions = Object.fromEntries([...header.querySelectorAll('.main-nav a[href]')].map(link => {
        const box = link.getBoundingClientRect();
        return [link.pathname, box.left + box.width / 2];
      }));
      const title = document.querySelector('#main h1');
      const titleText = document.createRange();
      if (title) titleText.selectNodeContents(title);
      const headline = titleText.getBoundingClientRect();
      const titleStyle = title && getComputedStyle(title);
      const titleGroup = title?.closest('[data-enter-group]');
      const blog = trace.centerSample.sampleCards && progress > 0 && progress < 1
        ? measureBlog(gl, widthPx, heightPx, rgba)
        : undefined;
      const headerBottom = header.getBoundingClientRect().bottom;
      const headerY = headerBottom / 2;
      const topRow = new Uint8Array(widthPx * 4);
      gl.readPixels(0, heightPx - 1 - Math.floor(headerY * heightPx / height), widthPx, 1,
        gl.RGBA, gl.UNSIGNED_BYTE, topRow);
      const topAlpha = topRow.filter((_, index) => index % 4 === 3);
      const seam = new Uint8Array(widthPx * 8);
      const below = Math.min(heightPx - 1, Math.max(1, Math.floor(headerBottom * heightPx / height)));
      gl.readPixels(0, heightPx - 1 - below, widthPx, 2, gl.RGBA, gl.UNSIGNED_BYTE, seam);
      let jumps = 0;
      for (let i = 3; i < widthPx * 4; i += 4) {
        if (Math.abs(seam[i] - seam[i + widthPx * 4]) > 127) jumps++;
      }
      trace.centerFrames.push({
        progress, retreat: Number(stage.dataset.retreat) || 0,
        probes: trace.centerSample.inkPoints?.map(({ x, y }) => rgba(x, y)),
        hasBlogList: !!document.querySelector('#main .post-list'),
        markers,
        positions,
        topClear: topAlpha.every(alpha => alpha === 0),
        topPartial: topAlpha.some(alpha => alpha > 16) && topAlpha.some(alpha => alpha < 16),
        topCovered: topAlpha.every(alpha => alpha === 255),
        seamFraction: jumps / widthPx,
        middleAlpha: rgba(width / 2, height / 2)[3],
        cornerAlphas: [[0, 0], [width, 0], [0, height], [width, height]].map(([x, y]) => rgba(x, y)[3]),
        exposedTitle: headline?.width > 0 && titleStyle.visibility === 'visible' && Number(titleStyle.opacity) > 0
          && (!titleGroup || Number(getComputedStyle(titleGroup).opacity) > 0)
          && rgba(headline.x + headline.width / 2, headline.y + headline.height / 2)[3] === 0,
        paperAboveHeader: Number(getComputedStyle(stage).zIndex) > Number(getComputedStyle(header).zIndex),
        separateHeaderCover: !!document.querySelector('.fusion-header-cover, .fusion-header-crest'),
        interactive: getComputedStyle(stage).pointerEvents !== 'none',
        blog,
        choreography: trace.centerSample.choreography ? measureChoreography(header, stage, rgba) : undefined,
      });
    }

    // Read the WebGL buffer during the draw, before the compositor clears it.
    const sampled = new WeakSet();
    const draw = WebGLRenderingContext.prototype.drawArrays;
    WebGLRenderingContext.prototype.drawArrays = function (...args) {
      draw.apply(this, args);
      const canvas = this.canvas;
      const stage = canvas.closest('.fusion-work-stage');
      const progress = Number(stage?.dataset.progress);
      if (stage?.isConnected && stage.dataset.mode === 'center' && trace.centerSample) {
        captureCenterFrame(this, stage, progress);
      }
      if (!(progress > .08 && progress < .96) || sampled.has(canvas)) return;
      const width = this.drawingBufferWidth;
      const height = this.drawingBufferHeight;
      const row = new Uint8Array(width * 4);
      for (const y of [.5, .25, .75]) {
        this.readPixels(0, Math.floor(y * height), width, 1, this.RGBA, this.UNSIGNED_BYTE, row);
        let transparent = 0, opaque = 0, partial = 0;
        for (let i = 3; i < row.length; i += 4) {
          if (!row[i]) transparent++;
          else if (row[i] === 255) opaque++;
          else partial++;
        }
        if (!transparent || !opaque) continue;
        sampled.add(canvas);
        trace.frames.push({ transparent, opaque, partial, href: location.pathname, mode: stage.dataset.mode });
        break;
      }
    };
  });
  if (beforeLoad) await page.addInitScript(beforeLoad);
  if (configure) await configure(page);
  await page.goto(new URL(routes[lang][entry].href, origin).href, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => window.fusionQa.opened = true);
  await page.locator('.fusion-controls').waitFor();
  return page;
}

async function arrived(page, lang, key, href = routes[lang][key].href) {
  await page.waitForURL(new URL(href, origin).href);
  await page.waitForFunction(({ lang, key }) =>
    document.documentElement.lang === lang && document.body.dataset.pageTemplate === key, { lang, key });
}

async function settles(page) {
  await page.waitForFunction(() => {
    const root = document.documentElement;
    return !root.hasAttribute('data-fusion-running')
      && !root.hasAttribute('data-fusion-work')
      && !document.querySelector('.fusion-work-stage, .fusion-header-cover, .fusion-header-crest, [data-fusion-article-title]')
      && !root.style.getPropertyValue('--fusion-warp')
      && !document.querySelector('filter[id^="fusion-warp-"]')
      && !document.querySelector('#main')?.getAnimations().length;
  });
  assert.equal(await page.locator('.fusion-controls').count(), 1);
  assert.equal(await page.locator('#main').evaluate(main => getComputedStyle(main).filter), 'none');
  assert(await page.evaluate(() => window.fusionQa.opened), 'Expected an Astro client swap.');
}

function choose(page, lang, key) {
  return page.locator('.fusion-controls select').selectOption(routes[lang][key].href);
}

const stage = page => page.locator('.fusion-work-stage');
const stageCount = page => page.evaluate(() => window.fusionQa.stages);
const mainNav = (page, lang, key) => page.locator(`.main-nav a[href="${routes[lang][key].href}"]`);

async function revealsPage(page, lang, key, trigger, href = routes[lang][key].href) {
  const framesBefore = await page.evaluate(() => window.fusionQa.frames.length);
  await trigger();
  await arrived(page, lang, key, href);
  const target = stage(page).locator('canvas.fusion-work-reveal');
  await target.waitFor({ state:'visible' });
  const duration = Number(await stage(page).getAttribute('data-duration'));
  assert(duration > 0, 'The stage should expose its configured duration.');
  await page.waitForFunction(before => window.fusionQa.frames.length > before, framesBefore);
  const frame = await page.evaluate(() => window.fusionQa.frames.at(-1));
  assert.equal(frame.href, new URL(href, origin).pathname);
  assert(frame.transparent > 0 && frame.opaque > 0, 'One frame should show both scenes through the mask.');
  if (frame.mode !== 'center') {
    assert.equal(frame.partial, 0, 'The optional retreat shader should keep its hard boundary.');
  }
  assert.equal(await page.locator('filter[id^="fusion-warp-"]').count(), 0);
  assert.equal(await page.locator('html').evaluate(root => root.style.getPropertyValue('--fusion-color')), '');
  return duration;
}

async function checkDirectEntry(lang) {
  const page = await open(lang, { viewport:{width:1250,height:810} }, undefined, undefined, 'links');
  try {
    await originalLinksGroups(page,lang);
    assert.equal(await stageCount(page), 0, 'A direct visit should use the original entry animation.');
  } finally {
    await page.close();
  }
}

async function originalLinksGroups(page, lang) {
  await page.waitForFunction(href => {
    const groups = window.fusionQa.entryGroups.filter(entry => entry.href === href);
    return groups.some(entry => entry.classes.includes('view-head'))
      && groups.some(entry => entry.classes.includes('directory-group'));
  }, routes[lang].links.href);
}

async function liveEntry(page, template, selectors) {
  const result = await page.waitForFunction(({template,selectors}) => {
    if (document.body.dataset.pageTemplate !== template) return;
    const stage = document.querySelector('.fusion-work-stage[data-phase="reveal"]');
    const main = document.getElementById('main');
    if (!stage || !main) return;
    const mainStyle = getComputedStyle(main);
    if (mainStyle.visibility !== 'visible' || Number(mainStyle.opacity) <= 0) return;
    const nodes = selectors.map(selector => main.querySelector(selector));
    if (nodes.some(node => !node)) return;
    const moving = nodes.map(node => {
      const style = getComputedStyle(node);
      const rect = node.getBoundingClientRect();
      const offset = style.translate !== 'none' || style.transform !== 'none';
      const animations = node.getAnimations().some(animation => {
        const progress = animation.effect.getComputedTiming().progress;
        return progress > 0 && progress < 1;
      });
      return { x:rect.left, active: animations && (offset || Number(style.opacity) < .99), transform: style.transform };
    });
    if (moving.some(node => !node.active)) return;
    const mainDepth = Number.parseInt(mainStyle.zIndex, 10) || 0;
    const stageDepth = Number.parseInt(getComputedStyle(stage).zIndex, 10) || 0;
    const expectsForeground = stage.dataset.mode !== 'center';
    return { correctOrder: expectsForeground ? mainDepth > stageDepth : stageDepth > mainDepth, moving };
  }, {template, selectors});
  const { correctOrder, moving } = await result.jsonValue();
  assert(correctOrder, 'Live content should animate in the destination layer.');
  return moving;
}

async function checkLinksEntry(page, lang) {
  assert.equal(await retreat(page).getAttribute('aria-pressed'), 'false');
  const finishCenterTrace = await startCenterTrace(page, {}, false);
  const selectors = ['.view-head', '.directory-group'];
  const [during, duration] = await Promise.all([
    liveEntry(page, 'links', selectors),
    revealsPage(page, lang, 'links', () => mainNav(page,lang,'links').click()),
  ]);
  await settles(page);
  const frames = await finishCenterTrace();
  verifyCenterOpening(frames, routes[lang].about.href, routes[lang].links.href);
  const selected = mainNav(page, lang, 'links');
  assert.equal(await selected.getAttribute('aria-current'), 'page');
  assert(await selected.evaluate(link => {
    const box = link.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return link.contains(hit);
  }), 'The visible, selected navigation link should receive pointer input after playback.');
  for (const [index, selector] of selectors.entries()) {
    const left = await page.locator('#main ' + selector).first().evaluate(node => node.getBoundingClientRect().left);
    assert(Math.abs(left - during[index].x) <= 1, `The spiral displaced ${selector} horizontally.`);
  }
  return duration;
}

async function checkBlogOpening(page, lang, trigger) {
  const finishCenterTrace = await startCenterTrace(page, { sampleCards: true });
  await revealsPage(page, lang, 'blog', trigger);
  await settles(page);
  const frames = await finishCenterTrace();
  verifyCenterOpening(frames, routes[lang].home.href, routes[lang].blog.href);
  const blogFrames = frames.flatMap(frame => frame.blog ? [frame.blog] : []);
  assert(blogFrames.some(frame => frame.split && frame.softened),
    'The softened edge should create multiple separated openings along the same screen row.');
  const firstClearCard = blogFrames.find(frame => frame.clear);
  assert(firstClearCard && firstClearCard.opacity >= .8,
    `The first revealed post title should have readable opacity. Got ${firstClearCard?.opacity}.`);
  const settledColor = await page.locator('#main .post-list li:first-child [data-entry-title]')
    .evaluate(title => getComputedStyle(title).color);
  assert.equal(firstClearCard.color, settledColor, 'The revealed post title should keep its original text color.');
}

async function sampleBlogInk(page) {
  const screenshot = await page.screenshot({ animations: 'disabled' });
  return page.evaluate(async screenshot => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + screenshot;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    const selectors = ['#main h1', '#main .post-list li:first-child [data-entry-title]'];
    return selectors.map(selector => {
      const range = document.createRange();
      range.selectNodeContents(document.querySelector(selector));
      const box = range.getBoundingClientRect();
      const x = Math.floor(box.left), y = Math.floor(box.top);
      const width = Math.floor(box.width), height = Math.floor(box.height);
      const pixels = ctx.getImageData(x, y, width, height).data;
      const darkest = Array.from({ length: width * height }, (_, i) => ({
        x: x + i % width, y: y + Math.floor(i / width),
        ink: (pixels[i * 4] + pixels[i * 4 + 1] + pixels[i * 4 + 2]) / 3,
      })).filter(pixel => pixel.ink < 130).sort((a, b) => a.ink - b.ink);
      const points = [];
      for (const pixel of darkest) {
        if (points.every(point => Math.hypot(point.x - pixel.x, point.y - pixel.y) >= 8)) points.push(pixel);
        if (points.length === 4) break;
      }
      return points;
    });
  }, screenshot.toString('base64'));
}

async function readPaperPixels(page, response, points) {
  const png = (await response.body()).toString('base64');
  return page.evaluate(async ({ png, points }) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + png;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    return points.map(({ x, y }) => [...ctx.getImageData(x, y, 1, 1).data]);
  }, { png, points });
}

function titleBounds(locator) {
  return locator.evaluate(element => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const { x, y } = range.getBoundingClientRect();
    return { x, y };
  });
}

function assertArticleChoreography(frames, title, source, destination, direction) {
  const moving = frames.flatMap(frame => frame.choreography ? [frame.choreography] : []);
  const flight = frames.flatMap(frame => frame.progress < 1 && frame.choreography?.title ? [frame.choreography.title] : []);
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  assert(flight.length > 2, 'The shared article title should travel across several rendered frames.');
  assert(flight.every(frame => frame.text === title && frame.foreground),
    'The selected title should travel in front of the paper.');
  assert(flight.some(frame => distance(frame, source) < 20), 'The title should start at the selected article.');
  assert(flight.some(frame => distance(frame, destination) < 20), 'The title should land at the matching article.');
  assert(flight.some(frame => frame.opacity > .65 && frame.paper > 180
    && distance(frame, source) > 12 && distance(frame, destination) > 12),
    'The moving title should remain legible over an otherwise opaque part of the curl.');

  function visibleMovement(part, sign) {
    const offsets = moving.map(frame => frame[part])
      .filter(({ opacity, translate, paper }) => opacity > .2 && opacity < .95 && sign * translate > 2 && paper < 160)
      .map(({ translate }) => Math.round(translate));
    return new Set(offsets).size >= 2;
  }
  assert(visibleMovement('outgoing', -direction) && visibleMovement('current', direction),
    'Both the brand and back button should move visibly in opposite directions as the curl exposes them.');
  const navigation = moving.map(frame => frame.nav).filter(nav => nav.width > 0);
  assert(navigation.length > 0 && navigation.every(nav => nav.opacity > .95 && distance(nav, navigation[0]) < 1),
    'Common navigation should stay in place while the reading control changes.');
}

async function checkArticleReturn(page, lang, article, title, halfSpeed) {
  const heading = page.locator('#main .article-head h1');
  const source = await titleBounds(heading);
  const endTrace = await startCenterTrace(page, { choreography: true }, halfSpeed);
  await revealsPage(page, lang, 'blog', () => page.locator('[data-reading-back]').click());
  await settles(page);
  assertArticleChoreography(await endTrace(), title, source, await titleBounds(article), -1);
  assert(await page.locator('.site-leading[data-leading="brand"] > .leading-current').isVisible());
}

async function checkBlogDeparture(lang, template, destination, pageOptions, halfSpeed = true) {
  const captures = [];
  const page = await open(lang, pageOptions, undefined, page => {
    page.on('request', request => {
      const { pathname, searchParams } = new URL(request.url());
      if (pathname === '/__fusion/paper.png') captures.push([searchParams.get('href'), searchParams.get('layer')]);
    });
  }, 'blog');
  try {
    const groups = await sampleBlogInk(page);
    assert(groups.every(points => points.length === 4), 'The screenshot should contain real dark glyphs from both old Blog titles.');
    const inkPoints = groups.flat();
    const entry = page.locator(`#main .post-list [data-reading-entry][href="${destination}"]`);
    const article = entry.locator('[data-entry-title]');
    const articlePosition = template === 'article' ? await titleBounds(article) : undefined;
    const finishCenterTrace = await startCenterTrace(page, { inkPoints, choreography: !!articlePosition }, halfSpeed);
    const trigger = template === 'home'
      ? mainNav(page, lang, 'home')
      : entry;
    const articleTitle = template === 'article' ? await article.textContent() : null;
    if (template === 'article') assert(articleTitle, 'The clicked article should have a readable label.');
    const [paper] = await Promise.all([
      page.waitForResponse(response => {
        const { pathname, searchParams } = new URL(response.url());
        return pathname === '/__fusion/paper.png' && searchParams.get('href') === destination
          && searchParams.get('layer') === 'paper-art' && response.ok();
      }),
      revealsPage(page, lang, template, () => trigger.click(), destination),
    ]);
    await settles(page);
    const frames = await finishCenterTrace();
    const blogHref = routes[lang].blog.href;
    verifyCenterOpening(frames, blogHref, template === 'article' ? blogHref : destination, { projectedTitle: !!articlePosition });
    assert(captures.some(([href]) => href === destination)
      && captures.every(([href, layer]) => href !== blogHref && layer === 'paper-art'),
      `Blog to ${destination} should capture the destination paper without capturing the outgoing page. Got ${JSON.stringify(captures)}.`);
    const expected = await readPaperPixels(page, paper, inkPoints);
    const firstPaper = frames[0].probes;
    assert(firstPaper.every((pixel, index) => pixel[3] === 255
      && pixel.slice(0, 3).every((value, channel) => Math.abs(value - expected[index][channel]) <= 4)),
      'The first overlay should draw the destination paper at the exact coordinates of the old Blog title and post text.');
    assert(frames.every(frame => frame.probes.every(([r, g, b, a], index) => a < 33
      || (r + g + b) / 3 >= inkPoints[index].ink + 45)),
      'The moving overlay should never carry the dark ink from the old Blog page.');
    assert(frames.every(frame => !frame.hasBlogList), 'The old Blog cards should leave the live DOM before the curl begins.');
    assert.equal(await page.locator('#main .post-list').count(), 0);
    const heading = page.locator(template === 'home' ? '#main #owner-name' : '#main .article-head h1');
    assert(await heading.isVisible());
    if (articleTitle !== null) {
      const title = articleTitle.trim();
      assert.equal((await heading.textContent()).trim(), title);
      assertArticleChoreography(frames, title, articlePosition, await titleBounds(heading), 1);
      await checkArticleReturn(page, lang, article, title, halfSpeed);
    }
  } finally {
    await page.close();
  }
}

async function startCenterTrace(page, options = {}, halfSpeed = true) {
  if (halfSpeed) await speed(page).click();
  await page.evaluate(options => { window.fusionQa.centerSample = options; }, options);
  return async () => {
    const frames = await page.evaluate(() => {
      const trace = window.fusionQa;
      trace.centerSample = null;
      return trace.centerFrames.splice(0);
    });
    if (halfSpeed) await speed(page).click();
    return frames;
  };
}

async function checkRetreatOptIn(page, lang, defaultDuration) {
  await retreat(page).click();
  assert.equal(await retreat(page).getAttribute('aria-pressed'), 'true');
  const finishHeaderTrace = await startHeaderTrace(page);
  const duration = await revealsPage(page, lang, 'about', () => page.evaluate(() => history.back()));
  await settles(page);
  const { frames, handoffs } = await finishHeaderTrace();
  verifyHeaderWave(frames);
  verifyHeaderHandoff(frames, handoffs, routes[lang].links.href, routes[lang].about.href);
  assert(duration / 2 > defaultDuration, 'The default transition should omit the time allotted to the retreat.');
  assert.equal(await retreat(page).getAttribute('aria-pressed'), 'true', 'Opt-in should persist across back navigation.');
}

function verifyCenterOpening(frames, oldHref, newHref, { projectedTitle = false } = {}) {
  assert(frames.length > 2, 'The center aperture should render across several frames.');
  const first = frames[0], final = frames.at(-1);
  assert(first.topCovered && first.middleAlpha === 255 && first.cornerAlphas.every(alpha => alpha === 255),
    'The destination paper should start out covering the viewport.');
  const opening = frames.findIndex(frame => frame.middleAlpha <= 8);
  assert(opening > 0 && frames[opening].progress < .7 && frames[opening].cornerAlphas.some(alpha => alpha >= 247),
    'The destination should open near the center while the paper still covers a corner.');
  if (!projectedTitle) {
    assert(frames.some(frame => frame.progress < 1 && frame.exposedTitle),
      'The live destination heading should appear through the opening before playback finishes.');
  }
  if (first.markers.length > 0) {
    assert(frames.every(frame => frame.markers.length === 1), 'Exactly one marker should be painted throughout the move.');
    const { [oldHref]: oldX, [newHref]: newX } = first.positions;
    assert(Math.abs(first.markers[0].x - oldX) < 3, 'The marker should start at the outgoing section.');
    assert(Math.abs(final.markers[0].x - newX) < 3 && final.markers[0].href === newHref,
      'The marker should land at the selected destination section.');
    if (oldHref === newHref) {
      assert(frames.every(frame => Math.abs(frame.markers[0].x - oldX) < 2),
        'The Blog marker should stay in place when entering or leaving one of its articles.');
    } else {
      const travel = Math.abs(newX - oldX);
      const exposed = frames.map(({ markers: [mark] }) => mark).filter(mark => mark.paper < 160
        && mark.x > Math.min(oldX, newX) + travel * .12 && mark.x < Math.max(oldX, newX) - travel * .12);
      assert(new Set(exposed.map(({ x }) => Math.round(x / 2))).size >= 3,
        'The curl should expose several intermediate positions of the sliding marker.');
    }
  } else {
    assert(frames.every(frame => frame.markers.length === 0), 'Mobile should keep its compact header.');
  }
  assert(frames.some(frame => frame.topPartial) && frames.every(frame => frame.seamFraction < .35),
    'The same curved mask should cross the header boundary continuously.');
  assert(final.topClear && final.cornerAlphas.every(alpha => alpha === 0),
    'The destination paper and rim should clear completely before cleanup.');
  assert(frames.every(frame => !frame.retreat && frame.paperAboveHeader && !frame.separateHeaderCover && !frame.interactive),
    'One noninteractive, fullscreen paper surface should cover the header and the page.');
}

async function startHeaderTrace(page) {
  await speed(page).click();
  await page.evaluate(() => { window.fusionQa.traceHeader = true; });
  return async () => {
    const result = await page.evaluate(() => {
      window.fusionQa.traceHeader = false;
      return {
        frames: window.fusionQa.headerFrames.splice(0),
        handoffs: window.fusionQa.headerHandoffs.splice(0),
      };
    });
    await speed(page).click();
    return result;
  };
}

function verifyHeaderHandoff(frames, handoffs, oldHref, newHref) {
  assert.deepEqual(handoffs, [true], 'The selected link should change exactly once while the entire cover is opaque.');
  const firstCover = frames.findIndex(frame => frame.fullyCovered);
  assert(firstCover > 0, 'The first fully covered frame should be observed with the old selection.');
  for (const frame of frames.slice(0, firstCover + 1)) assert.deepEqual(frame.markers, [oldHref]);
  const firstReveal = frames.findIndex(frame => frame.retreat > 0);
  if (firstReveal >= 0) {
    for (const frame of frames.slice(firstReveal)) assert.deepEqual(frame.markers, [newHref]);
  }
}

function verifyHeaderWave(frames) {
  const split = frame => frame.alphas.includes(0) && frame.alphas.includes(255);
  assert(frames.some(frame => frame.progress < .35 && frame.alphas.every(alpha => alpha === 0)),
    'The top navigation should remain visible while the spiral is still below it.');
  assert(frames.some(frame => !frame.retreat && split(frame)),
    'The advancing edge should cover only the links it has reached.');
  assert(frames.some(frame => frame.fullyCovered),
    'The spiral should cover the whole visible navigation before it clears.');
  assert(frames.some(frame => frame.retreat > 0 && split(frame)),
    'The opt-in retreating edge should uncover links at different times.');
  assert(frames.every(frame => frame.layerAbove && frame.visible && !frame.interactive && frame.opacity === 1),
    'The cover should clear spatially without fading the entire navigation or intercepting input.');
}

async function checkMobileHeader(page, lang) {
  await retreat(page).click();
  const finishHeaderTrace = await startHeaderTrace(page);
  const menu = page.locator('[data-drawer-toggle]');
  const drawer = page.locator('#site-drawer');
  const links = drawer.locator(`a[href="${routes[lang].links.href}"]`);
  await menu.tap();
  await revealsPage(page, lang, 'links', () => links.tap());
  await settles(page);
  const { frames } = await finishHeaderTrace();
  verifyHeaderWave(frames);
  await menu.tap();
  await links.waitFor({ state:'visible' });
  assert.equal(await links.getAttribute('aria-current'), 'page');
}

async function checkNoColorBand(page) {
  const sample = await page.evaluate(async () => {
    const { createWorkField } = await import('/__fusion/work-field.js');
    const paper = Object.assign(document.createElement('canvas'), { width: 40, height: 25 });
    const paint = paper.getContext('2d');
    paint.fillStyle = '#fafafa';
    paint.fillRect(0, 0, paper.width, paper.height);
    const output = Object.assign(document.createElement('canvas'), { width: 160, height: 100 });
    const renderer = createWorkField(output, paper);
    try {
      renderer.draw(.45, 0, 0, { ink: [.19, .31, .42], wash: .36 });
      const gl = output.getContext('webgl');
      const pixels = new Uint8Array(output.width * output.height * 4);
      gl.readPixels(0, 0, output.width, output.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      const low = [255, 255, 255], high = [0, 0, 0];
      let coverage = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 3] !== 255) continue;
        coverage++;
        for (let channel = 0; channel < 3; channel++) {
          low[channel] = Math.min(low[channel], pixels[i + channel]);
          high[channel] = Math.max(high[channel], pixels[i + channel]);
        }
      }
      return { coverage, ranges: high.map((value, channel) => value - low[channel]) };
    } finally {
      renderer.dispose();
    }
  });
  assert(sample.coverage > 100, 'Expected a visible area in the mask.');
  assert(sample.ranges.every(range => range <= 1), `Flat source pixels gained a tinted boundary. RGB ranges ${sample.ranges}.`);
}

const primary = page => page.locator('[data-fusion-primary]');
const speed = page => page.locator('[data-fusion-speed]');
const retreat = page => page.locator('[data-fusion-retreat]');

async function studyReveals(page) {
  await page.waitForFunction(() => {
    const stage = document.querySelector('[data-study-stage]');
    const progress = Number(stage?.dataset.progress);
    return stage?.dataset.phase === 'reveal' && progress > 0
      && progress < 1 && !!stage.querySelector('canvas:not([hidden])');
  });
}

async function checkWorkStudy(width, height, reducedMotion) {
  const page = await browser.newPage({ viewport:{width,height}, reducedMotion });
  const stage = page.locator('[data-study-stage]');
  watchErrors(page);
  try {
    await page.goto(new URL('/work/m-lettre-infinie', origin).href);
    await page.waitForSelector('[data-study-stage][data-phase="work"]');
    assert.equal(await stage.getAttribute('data-capture'), `${width}x${height}`);
    const animate = reducedMotion === 'no-preference';
    if (animate) await page.locator('[data-study-speed]').click();
    await page.locator('.study-controls [data-study-target="about"]').click();
    await page.waitForURL(new URL(studyUrl, origin).href);
    if (animate) await studyReveals(page);
    await page.waitForSelector('[data-study-stage][data-phase="about"]');
    await page.goBack();
    await page.waitForSelector('[data-study-stage][data-phase="work"]');
    await page.goForward();
    await page.waitForSelector('[data-study-stage][data-phase="about"]');
    await page.locator('[data-study-replay]').click();
    if (animate) await studyReveals(page);
    await page.waitForSelector('[data-study-stage][data-phase="about"]');
    await page.goto(new URL(studyUrl, origin).href);
    if (animate) await studyReveals(page);
    await page.waitForSelector('[data-study-stage][data-phase="about"]');
    await page.reload();
    if (animate) await studyReveals(page);
    await page.waitForSelector('[data-study-stage][data-phase="about"]');
  } finally {
    await page.close();
  }
}

async function checkUnavailableCapture(lang, stall) {
  let unblock;
  let captures = 0;
  const held = new Promise(resolve => { unblock = resolve; });
  let page;
  try {
    page = await open(lang, { viewport:{width:930,height:640} }, undefined, tab =>
      tab.route('**/__fusion/paper.png?*', async route => {
        captures++;
        if (stall) await held;
        await route.abort('failed').catch(() => {});
      }));
    await choose(page, lang, 'links');
    // Leave captures stalled until the route has finished rendering its fallback.
    await arrived(page, lang, 'links');
    await originalLinksGroups(page, lang);
    await settles(page);
    assert(captures > 0, 'Expected the local capture service to be requested.');
    assert.equal(await stageCount(page), 0, 'A missing capture should not display a blank shader stage.');
    assert(await page.locator('#main h1').isVisible());
  } finally {
    unblock();
    await page?.close();
  }
}

try {
  const lang = 'zh-CN';
  await checkDirectEntry(lang);
  await checkBlogDeparture(lang, 'home', routes[lang].home.href, { viewport: { width: 1250, height: 810 } });
  await checkBlogDeparture(lang, 'article', '/blog/hello-world/', { viewport: { width: 830, height: 805 } }, false);
  await checkBlogDeparture(lang, 'article', '/blog/hello-world/', {
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  });
  const desktop = await open(lang, { viewport: {width: 1250, height: 810} });
  await checkNoColorBand(desktop);
  await revealsPage(desktop, lang, 'about', () => primary(desktop).click());
  await settles(desktop);
  const shortDuration = await checkLinksEntry(desktop, lang);
  await checkRetreatOptIn(desktop, lang, shortDuration);
  await retreat(desktop).click();
  assert.equal(await primary(desktop).getAttribute('href'),routes[lang].home.href);
  await Promise.all([
    liveEntry(desktop, 'home', ['.identity-title', '.portrait-crop']),
    revealsPage(desktop, lang, 'home', () => primary(desktop).click()),
  ]);
  await settles(desktop);

  const blogNav = mainNav(desktop, lang, 'blog');
  await blogNav.focus();
  assert(await blogNav.evaluate(link => link === document.activeElement), 'The top navigation should retain keyboard focus.');
  await checkBlogOpening(desktop, lang, () => blogNav.press('Enter'));
  await settles(desktop);
  const post = desktop.locator('#main [data-reading-entry][href]').first();
  const postHref = await post.getAttribute('href');
  await revealsPage(desktop, lang, 'article', () => post.click(), postHref);
  await settles(desktop);
  await revealsPage(desktop, lang, 'blog', () => mainNav(desktop,lang,'blog').click());
  // Start the next real navigation while the prior canvas is still animating.
  await revealsPage(desktop, lang, 'archive', () => mainNav(desktop,lang,'archive').click());
  await settles(desktop);

  const sectionDuration = await revealsPage(desktop, lang, 'article', () => choose(desktop,lang,'article'));
  await settles(desktop);
  const article = desktop.locator('#main [data-reading-entry][href]').first();
  const sibling = await article.getAttribute('href');
  assert(sibling && sibling !== routes[lang].article.href, 'The sample article needs a sibling.');
  const endChapterTrace = await startCenterTrace(desktop, { choreography: true });
  const chapterDuration = await revealsPage(desktop, lang, 'article', () => article.click(), sibling);
  await settles(desktop);
  const chapterFrames = await endChapterTrace();
  assert(chapterDuration < 2 * sectionDuration);
  assert(chapterFrames.length > 2 && chapterFrames.every(({ choreography }) =>
    !choreography.title && choreography.outgoing.opacity === 0
    && choreography.current.opacity > .95 && !choreography.current.translate),
    'Moving between different articles should keep the reading control steady and omit the shared title motion.');

  await revealsPage(desktop, lang, 'about', () => primary(desktop).click());
  await revealsPage(desktop, lang, 'article', () => desktop.evaluate(() => history.back()), sibling);
  await settles(desktop);

  const visited = new Set(['home','about','links','blog','archive','article']);
  for (const key of Object.keys(routes[lang]).filter(id => !visited.has(id))) {
    await revealsPage(desktop, lang, key, () => choose(desktop,lang,key));
    await settles(desktop);
  }
  await retreat(desktop).click();
  await desktop.reload();
  await retreat(desktop).waitFor();
  assert.equal(await retreat(desktop).getAttribute('aria-pressed'), 'false', 'A reload should restore the default setting.');
  await desktop.close();
  console.log('Desktop: center aperture, opt-in retreat, keyboard navigation, original page arrivals, all templates, rapid navigation and history passed.');

  const en = 'en-US';
  const mobile = await open(en, {
    viewport:{width: 360,height: 780}, isMobile:true, hasTouch:true, reducedMotion:'reduce',
  });
  assert(await speed(mobile).isDisabled());
  assert(await retreat(mobile).isDisabled());
  await primary(mobile).click();
  await arrived(mobile,en,'about');
  await settles(mobile);
  assert.equal(await primary(mobile).getAttribute('href'),routes[en].home.href);
  await choose(mobile,en,'missing');
  await arrived(mobile,en,'missing');
  await settles(mobile);
  await choose(mobile, en, 'blog');
  await arrived(mobile, en, 'blog');
  const mobilePostUrl = routes[en].article.href;
  await mobile.locator(`#main .post-list [data-reading-entry][href="${mobilePostUrl}"]`).click();
  await arrived(mobile, en, 'article', mobilePostUrl);
  await settles(mobile);
  assert(await mobile.locator('[data-reading-back]').isVisible());
  assert.equal(await stageCount(mobile), 0);
  await mobile.close();
  console.log('Mobile: reduced motion and English soft 404 passed.');

  const portrait = await open(en, {
    viewport:{width:390,height:844}, isMobile:true, hasTouch:true,
  });
  await revealsPage(portrait, en, 'article', () => choose(portrait,en,'article'));
  await settles(portrait);
  await revealsPage(portrait, en, 'about', () => primary(portrait).click());
  await settles(portrait);
  await checkMobileHeader(portrait, en);
  await portrait.close();

  const fallback = await open(lang, { viewport: {width: 1000,height: 730} }, () => {
    Object.defineProperty(Document.prototype, 'startViewTransition', {value:undefined});
  });
  await revealsPage(fallback, lang, 'links', () => choose(fallback,lang,'links'));
  await settles(fallback);
  await checkUnavailableCapture(lang, false);
  await checkUnavailableCapture(lang, true);
  console.log('Fallback: mobile shader, navigation without View Transitions, failed and stalled captures passed.');
  await checkWorkStudy(1000,680,'no-preference');
  await checkWorkStudy(390,844,'reduce');
  assert.deepEqual(failures,[]);
  console.log('Reference study: direct link playback, refresh, history, replay and reduced motion passed.');
} finally {
  await browser.close();
}
