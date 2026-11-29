import { createWorkField } from './work-field.js';

const captureTimeout = 2800;
const papers = new Map();

function viewSize() {
  const width = innerWidth;
  const height = innerHeight;
  const maxScale = Math.sqrt(8_000_000 / (width * height));
  const dpr = Math.max(1, Math.floor(Math.min(devicePixelRatio, maxScale, 2) * 100) / 100);
  return { width, height, dpr };
}

function paper(href, size, layer, x = 0, y = 0) {
  const path = new URL('/__fusion/paper.png', location.origin);
  path.search = new URLSearchParams({
    href: href.pathname,
    w: size.width,
    h: size.height,
    dpr: size.dpr,
    layer,
    x: Math.max(0, Math.round(x)),
    y: Math.max(0, Math.round(y)),
  }).toString();
  const key = path.href;
  const saved = papers.get(key);
  if (saved && saved.expires > performance.now()) return saved.body;
  const image = new Image();
  image.decoding = 'async';
  image.src = key;
  const body = image.decode().then(() => image);
  papers.set(key, { body, expires: performance.now() + 30000 });
  body.catch(() => { if (papers.get(key)?.body === body) papers.delete(key); });
  if (papers.size > 12) papers.delete(papers.keys().next().value);
  return body;
}

export async function prepareWorkTransition(event, playRetreat) {
  if (event.signal.aborted || event.defaultPrevented || event.to.hash) return null;
  const from = document.body.dataset.pageTemplate;
  const to = event.newDocument?.body.dataset.pageTemplate;
  if (!from || !to) return null;

  const original = viewSize();
  const scroll = event.navigationType === 'traverse' ? history.state : null;
  const stopped = AbortSignal.any([event.signal, AbortSignal.timeout(captureTimeout)]);
  let cancel;
  const deadline = new Promise(resolve => {
    cancel = () => resolve(null);
    stopped.addEventListener('abort', cancel, { once: true });
  });
  try {
    const destination = paper(event.to, original, 'paper-art', scroll?.scrollX, scroll?.scrollY);
    const plates = playRetreat ? Promise.all([
      paper(event.from, original, 'full', scrollX, scrollY),
      paper(event.from, original, 'outgoing-art', scrollX, scrollY),
      destination,
    ]) : destination;
    const result = await Promise.race([plates, deadline]);
    const current = viewSize();
    if (!result || event.signal.aborted || original.width !== current.width || original.height !== current.height) return null;
    const common = { template: to, sameTemplate: from === to };
    if (!playRetreat) return { ...common, mode: 'center', incomingPaper: result };
    const [before, outgoingArt, incomingPaper] = result;
    return { ...common, mode: 'retreat', before, outgoingArt, incomingPaper };
  } catch {
    return null;
  } finally {
    stopped.removeEventListener('abort', cancel);
  }
}

export function warmWorkTransitions(retreatEnabled) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const warm = () => {
    if (!retreatEnabled() || reduce.matches || document.readyState !== 'complete' || document.documentElement.hasAttribute('data-fusion-work')) return;
    const url = new URL(location.href), size = viewSize();
    for (const layer of ['full', 'outgoing-art']) {
      void paper(url, size, layer, scrollX, scrollY).catch(() => {});
    }
  };
  const warmLink = event => {
    if (reduce.matches) return;
    const target = event.target instanceof Element && event.target.closest('a[href]');
    if (!target || target.hasAttribute('data-astro-reload') || target.origin !== location.origin || target.hash ||
        target.target || target.download || target.pathname === location.pathname) return;
    const size = viewSize();
    const href = new URL(target.href);
    if (href.pathname.startsWith('/__fusion/') || href.searchParams.has('study')) return;
    warm();
    void paper(href, size, 'paper-art').catch(() => {});
  };
  document.addEventListener('pointerover', warmLink);
  document.addEventListener('focusin', warmLink);
  document.addEventListener('astro:page-load', warm);
  document.addEventListener('fusion:after-playback', warm);
  if (document.readyState === 'complete') warm();
  else window.addEventListener('load', warm, { once: true });
}

export function paletteInk() {
  const sample = document.createElement('canvas');
  sample.width = sample.height = 1;
  const pixel = sample.getContext('2d', {willReadFrequently:true});
  const tokens = getComputedStyle(document.body);
  // Bring the site palette into the paper while both scenes are visible.
  pixel.fillStyle = tokens.getPropertyValue('--strong-blue').trim() || tokens.color;
  pixel.fillRect(0, 0, 1, 1);
  return [...pixel.getImageData(0, 0, 1, 1).data.slice(0, 3)].map(channel => channel / 255);
}

// The sticky header must stay above scrolled content. Copy only the portion
// of the freshly drawn wave that crosses it, including its transparent holes.
function headerCover(source) {
  const header = document.querySelector('.site-header');
  if (!header) return;
  const strip = document.createElement('canvas');
  strip.className = 'fusion-header-cover';
  strip.setAttribute('aria-hidden', 'true');
  const paint = strip.getContext('2d', { alpha: true });
  if (!paint) return;
  header.after(strip);
  return {
    draw() {
      const box = header.getBoundingClientRect();
      const top = Math.max(0, box.top), bottom = Math.min(innerHeight, box.bottom);
      const left = Math.max(0, box.left), right = Math.min(innerWidth, box.right);
      const width = right - left, height = bottom - top;
      strip.hidden = height <= 0 || width <= 0;
      if (strip.hidden) return;
      const sx = source.width / innerWidth, sy = source.height / innerHeight;
      const w = Math.max(1, Math.round(width * sx)), h = Math.max(1, Math.round(height * sy));
      if (strip.width !== w) strip.width = w;
      if (strip.height !== h) strip.height = h;
      strip.style.left = left + 'px';
      strip.style.top = top + 'px';
      strip.style.width = width + 'px';
      strip.style.height = height + 'px';
      paint.globalCompositeOperation = 'copy';
      paint.drawImage(source, left * sx, top * sy, width * sx, height * sy, 0, 0, w, h);
    },
    remove() { strip.remove(); },
  };
}

export function playWorkTransition(prepared, durationScale, finish, revealContent, switchHeader) {
  const {before, outgoingArt, incomingPaper, template, sameTemplate} = prepared;
  const stage = document.createElement('div');
  stage.className = 'fusion-work-stage';
  stage.dataset.phase = 'hold';
  stage.dataset.progress = '0';
  stage.dataset.retreat = '0';
  stage.dataset.template = template;
  stage.setAttribute('aria-hidden', 'true');
  const previous = before.cloneNode();
  previous.alt = '';
  const oldArt = outgoingArt.cloneNode();
  oldArt.alt = '';
  const canvas = document.createElement('canvas');
  canvas.className = 'fusion-work-reveal';
  canvas.width = incomingPaper.naturalWidth;
  canvas.height = incomingPaper.naturalHeight;
  stage.append(oldArt, previous, canvas);

  const ink = paletteInk();
  const renderer = createWorkField(canvas, incomingPaper);
  const exitAt = sameTemplate ? 85 : 160;
  const revealLength = sameTemplate ? 720 : 1100;
  const coveredAt = exitAt + revealLength * .47;
  const retreatAt = exitAt + revealLength * .54;
  const total = exitAt + revealLength;
  const contentAt = exitAt + revealLength * .09;
  stage.dataset.duration = String(total * durationScale);
  let frame;
  let cover;
  const cleanup = () => {
    cancelAnimationFrame(frame);
    cover?.remove();
    renderer.dispose();
    stage.remove();
  };
  try {
    renderer.draw(0);
    document.getElementById('main').before(stage);
    cover = headerCover(canvas);
    cover?.draw();
  } catch (error) {
    cleanup();
    throw error;
  }
  let time = 0;
  let lastFrame;
  let contentStarted = false;
  let fullFramePainted = false;
  let selectionCommitted = false;
  const render = now => {
    // Limit advancement around the first visible brush shape, so a delayed
    // GPU paint still renders the first part of the reveal.
    const frameDelta = lastFrame == null ? 0 : now - lastFrame;
    const delta = (frameDelta > 500 ? 33 : frameDelta) / durationScale;
    const next = time + delta;
    if (time < exitAt && next > exitAt + 32) time = exitAt + 16;
    else time += time >= exitAt && time < exitAt + 160 ? Math.min(48, delta) : delta;
    // Even after a late RAF there must be a presented opaque frame between
    // the old selection and the first pixel that exposes the new selection.
    if (!fullFramePainted) time = Math.min(time, coveredAt);
    lastFrame = now;
    if (previous.isConnected) {
      previous.style.opacity = String(Math.max(0, 1 - time / exitAt));
      if (time >= exitAt) previous.remove();
    }
    if (time >= exitAt) {
      stage.dataset.phase = 'reveal';
      const entry = Math.min(1, (time - exitAt) / (coveredAt - exitAt));
      const progress = (1 - 2 ** (-5 * entry)) / (1 - 2 ** -5);
      if (fullFramePainted && !selectionCommitted) {
        switchHeader();
        selectionCommitted = true;
      }
      const out = Math.max(0, Math.min(1, (time - retreatAt) / (total - retreatAt)));
      const retreat = out * out * (3 - 2 * out);
      stage.dataset.progress = String(progress);
      stage.dataset.retreat = String(retreat);
      renderer.draw(progress, 0, 0, {
        ink,
        wash: (sameTemplate ? .14 : .25) * (1 - .35 * progress),
      }, retreat);
      cover?.draw();
      if (!fullFramePainted && progress === 1) {
        fullFramePainted = true;
        // The back edge must uncover the destination's paper everywhere.
        oldArt.replaceWith(incomingPaper.cloneNode());
      }
      if (!contentStarted && time >= contentAt) {
        contentStarted = true;
        revealContent();
      }
    }
    if (time < total || !selectionCommitted) frame = requestAnimationFrame(render);
    else finish();
  };
  frame = requestAnimationFrame(render);
  return cleanup;
}
