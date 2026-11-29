const heading = '#main .article-head h1[data-article-slug]';
const typeProperties = ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight',
  'letterSpacing', 'wordSpacing', 'textAlign', 'direction', 'color', 'overflowWrap', 'wordBreak'];

function textBox(node) {
  const range = document.createRange();
  range.selectNodeContents(node);
  return range.getBoundingClientRect();
}

function visible(box) {
  const headerEdge = document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0;
  return box.width && box.height && box.right > 0 && box.left < innerWidth &&
    box.bottom > Math.max(0, headerEdge) && box.top < innerHeight;
}

// Match the ink bounds even when a list label and an h1 have different line boxes.
function titleFrame(node, ink) {
  const leaf = node.querySelector('[data-entry-title]') ?? node;
  const box = textBox(leaf);
  if (!visible(box)) return;
  const style = getComputedStyle(leaf);
  const frame = Object.fromEntries(typeProperties.map(key => [key, style[key]]));
  frame.width = (box.width + 1) + 'px';
  Object.assign(ink.style, frame, { left: '0px', top: '0px' });
  const atOrigin = textBox(ink);
  frame.left = (box.left - atOrigin.left) + 'px';
  frame.top = (box.top - atOrigin.top) + 'px';
  return frame;
}

function timeToken(style, name) {
  const value = style.getPropertyValue(name).trim();
  return parseFloat(value) * (value.endsWith('ms') ? 1 : 1000);
}

export function prepareArticleTitle(incoming, signal) {
  const previous = document.querySelector(heading);
  const next = incoming.querySelector(heading);
  if (Boolean(previous) === Boolean(next)) return;
  const selector = '[data-article-slug="' + CSS.escape((next ?? previous).dataset.articleSlug) + '"]';
  const source = previous ?? document.querySelector('#main ' + selector);
  const destination = next ?? incoming.querySelector('#main ' + selector);
  if (!source || !destination || source.textContent.trim() !== destination.textContent.trim()) return;

  // Only this shared word travels above the paper. Both pages retain their
  // semantic headings and the destination continues to own focus and scrolling.
  const ink = document.createElement('span');
  ink.dataset.fusionArticleTitle = '';
  ink.setAttribute('aria-hidden', 'true');
  ink.inert = true;
  ink.textContent = destination.textContent.trim();
  document.querySelector('.site-viewport').append(ink);
  const start = titleFrame(source, ink);
  if (!start) { ink.remove(); return; }
  Object.assign(ink.style, start);
  source.dataset.fusionTitleHeld = '';
  destination.dataset.fusionTitleHeld = '';
  const row = destination.closest('li[data-enter-group]');
  if (row) row.dataset.fusionTitleRow = '';
  let animation;
  let firstFrame;
  let released = false;
  function release() {
    if (released) return;
    released = true;
    cancelAnimationFrame(firstFrame);
    animation?.cancel();
    animation = undefined;
    ink.remove();
    delete source.dataset.fusionTitleHeld;
    delete destination.dataset.fusionTitleHeld;
    if (row) delete row.dataset.fusionTitleRow;
    window.removeEventListener('scroll', release);
    signal.removeEventListener('abort', release);
  }
  signal.addEventListener('abort', release, { once: true });
  return {
    release,
    update(elapsed) {
      if (animation) animation.currentTime = elapsed;
    },
    play(speed) {
      if (released) return;
      const restored = document.querySelector('[data-reading-return]');
      if (!destination.isConnected || (!next && restored && !restored.contains(destination))) return release();
      document.querySelector('.site-viewport').append(ink);
      // Read after Astro has restored the scroll position and installed route styles.
      firstFrame = requestAnimationFrame(() => {
        const end = titleFrame(destination, ink);
        if (!end) return release();
        Object.assign(ink.style, end);
        const style = getComputedStyle(document.documentElement);
        const prefix = next ? '--route-title-open-' : '--route-title-close-';
        animation = ink.animate([start, end], {
          duration: timeToken(style, prefix + 'duration') * speed,
          delay: timeToken(style, prefix + 'delay') * speed,
          easing: style.getPropertyValue('--route-title-ease').trim(), fill: 'backwards',
        });
        animation.pause();
        animation.currentTime = 0;
        window.addEventListener('scroll', release, { passive: true });
      });
    },
  };
}
