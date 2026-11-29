import { sampleCenterField } from './work-field.js';

const links = 'a.nav-item:not(.language-switch)';
const current = links + '[aria-current="page"]';
const activeLink = '.site-header .main-nav ' + current;

function centerInViewport(element, view) {
  const bounds = element?.getBoundingClientRect();
  if (!bounds?.width || !bounds.height || bounds.bottom <= 0 || bounds.top >= view.innerHeight) return;
  return { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 };
}

function boxPoints(node) {
  const box = node?.getBoundingClientRect();
  if (!box?.width || !box.height) return [];
  return [.15, .5, .85].map(fraction => ({
    x: box.left + box.width * fraction,
    y: box.top + box.height / 2,
  }));
}

function openFraction(points, progress, view, followTrack) {
  const aspect = view.innerWidth / view.innerHeight;
  let visible = followTrack ? 1 : 0;
  let count = 0;
  for (const { x, y } of points) {
    if (x < 0 || y < 0 || x >= view.innerWidth || y >= view.innerHeight) continue;
    const { paper, crest } = sampleCenterField(x / view.innerWidth, 1 - y / view.innerHeight, { progress, aspect });
    const openness = (1 - crest) * (1 - paper);
    visible = followTrack ? Math.min(visible, openness) : visible + openness;
    count++;
  }
  if (!count) return 1;
  return followTrack ? visible : visible / count;
}

function prepareHeaderLeading(from, to, durationScale) {
  const header = from.querySelector('.site-header:not([data-scroll-hidden])');
  const leaving = header?.querySelector('.site-leading[data-leading]');
  const arriving = to.querySelector('.site-header .site-leading[data-leading]');
  if (!leaving || !arriving || leaving.dataset.leading === arriving.dataset.leading) return;

  const bounds = header.getBoundingClientRect();
  if (!bounds.height || bounds.top < -.5 || bounds.top >= from.defaultView.innerHeight) return;
  arriving.dataset.fusionLeading = arriving.dataset.leading === 'back' ? 'open' : 'close';
  arriving.style.setProperty('--fusion-header-speed', durationScale);
  return () => {
    delete arriving.dataset.fusionLeading;
    arriving.style.removeProperty('--fusion-header-speed');
  };
}

export function prepareCenterHeader(from, to, durationScale) {
  const releaseLeading = prepareHeaderLeading(from, to, durationScale);
  const before = from.querySelector(activeLink);
  const after = to.querySelector(activeLink);
  const marker = after?.querySelector('.nav-marker');
  const origin = centerInViewport(before?.querySelector('.nav-marker'), from.defaultView);
  // A translation can change the link paths while still selecting the same
  // section. The two locales share the same navigation catalogue order.
  const sameSection = before && after && (before.getAttribute('href') === after.getAttribute('href')
    || (from.documentElement.lang !== to.documentElement.lang
      && [...before.parentElement.querySelectorAll(links)].indexOf(before)
        === [...after.parentElement.querySelectorAll(links)].indexOf(after)));
  const leading = to.querySelector('.site-leading[data-fusion-leading]');
  const view = from.defaultView;
  const gestures = [];
  let lastElapsed = 0;
  function hold(animations, points, followTrack = false) {
    const length = Math.max(...animations.map(animation => animation.effect.getComputedTiming().endTime));
    for (const animation of animations) {
      animation.pause();
      animation.currentTime = 0;
    }
    gestures.push({ animations, points, length, followTrack, time: 0 });
  }
  return {
    play() {
      const leadAnimations = (leading?.getAnimations({ subtree: true }) ?? []).filter(animation =>
        animation.animationName === 'leading-in' || animation.animationName === 'leading-out');
      const enter = leadAnimations.find(animation => animation.animationName === 'leading-in');
      if (enter) {
        // Measure the resting glyphs, independent of their animated translation.
        enter.currentTime = enter.effect.getComputedTiming().endTime;
        const incomingInk = leading.querySelector('.leading-current :is(.brand-lockup, svg)');
        const departingInk = leading.querySelector('.leading-art :is(.brand-lockup, svg)');
        const points = [...boxPoints(incomingInk), ...boxPoints(departingInk)];
        hold(leadAnimations, points);
      }
      if (!origin || !marker?.isConnected || sameSection) return;
      const target = centerInViewport(marker, view);
      if (!target) return;

      const x = origin.x - target.x;
      const y = origin.y - target.y;
      if (Math.abs(x) < .5 && Math.abs(y) < .5) return;
      const motion = marker.animate([{ translate: `${x}px ${y}px` }, { translate: '0px 0px' }], {
        duration: 400 * durationScale,
        easing: 'cubic-bezier(.35, .05, .65, .95)',
        fill: 'both',
      });
      const points = [0, .25, .5, .75, 1].map(fraction => ({
        x: origin.x - x * fraction,
        y: origin.y - y * fraction,
      }));
      hold([motion], points, true);
    },
    update(elapsed, progress) {
      const delta = elapsed - lastElapsed;
      lastElapsed = elapsed;
      for (const gesture of gestures) {
        if (gesture.time === gesture.length) continue;
        // The artwork stays in its starting pose under the paper. Let the
        // original animation advance as the opening clears its corridor.
        const open = progress >= 1 ? 1 : openFraction(gesture.points, progress, view, gesture.followTrack);
        if (open < .75) continue;
        gesture.time = Math.min(gesture.length, gesture.time + delta * open);
        for (const animation of gesture.animations) animation.currentTime = gesture.time;
      }
      return gestures.every(gesture => gesture.time === gesture.length);
    },
    release() {
      releaseLeading?.();
      for (const { animations } of gestures) for (const animation of animations) animation.cancel();
      gestures.length = 0;
    },
  };
}

export function holdHeaderSelection(from, to) {
  const outgoing = from.querySelector('.site-header .main-nav');
  const incoming = to.querySelector('.site-header .main-nav');
  const oldLink = outgoing?.querySelector(current);
  const newLink = incoming?.querySelector(current);
  if (!incoming || (!oldLink && !newLink)) return;

  let previousLink;
  if (oldLink) {
    const nextLinks = [...incoming.querySelectorAll(links)];
    const href = oldLink.getAttribute('href');
    // Both languages render the same ordered section catalogue.
    const index = [...outgoing.querySelectorAll(links)].indexOf(oldLink);
    previousLink = nextLinks.find(link => link.getAttribute('href') === href) ?? nextLinks[index];
  }
  if (previousLink === newLink) return;

  const marker = oldLink?.querySelector('.nav-marker')?.cloneNode();
  previousLink?.setAttribute('data-fusion-previous-selection', '');
  if (marker && previousLink) previousLink.append(marker);
  incoming.setAttribute('data-fusion-selection-held', '');
  return () => {
    marker?.remove();
    previousLink?.removeAttribute('data-fusion-previous-selection');
    incoming.removeAttribute('data-fusion-selection-held');
  };
}
