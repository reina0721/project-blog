import { retreatEnabled, setupControls, speedFactor } from './controls.js';
import { prepareArticleTitle } from './article-title.js';
import { playCenterReveal } from './center-reveal.js';
import { holdHeaderSelection, prepareCenterHeader } from './header-selection.js';
import { paletteInk, playWorkTransition, prepareWorkTransition, warmWorkTransitions } from './work-transition.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const prepared = new WeakMap();
let arriving;
let entrance;
let stopPlayback;
let releaseSelection;
let centerHeader;
let sharedTitle;
let departure;

function switchHeader() {
  releaseSelection?.();
  releaseSelection = undefined;
}

function saveEntrance(run) {
  if (run.saved) return;
  run.saved = true;
  const main = document.querySelector('#main');
  for (const original of main?.getAnimations({ subtree: true }) ?? []) {
    const name = original.animationName;
    if (name !== 'group-arrive' && name !== 'title-from-source') continue;
    const effect = original.effect;
    const frames = effect.getKeyframes();
    if (name === 'title-from-source') {
      const origin = getComputedStyle(effect.target).transformOrigin;
      for (const frame of frames) frame.transformOrigin = origin;
    }
    // The blog removes its temporary animation attributes on a timer. Keep
    // the resolved values and timing so they can outlive that timer.
    const animation = new Animation(new KeyframeEffect(effect.target, frames, effect.getTiming()), document.timeline);
    animation.id = name;
    animation.pause();
    animation.currentTime = 0;
    original.cancel();
    run.animations.add(animation);
  }
}

function revealContent(run) {
  if (entrance !== run || run.revealed) return;
  saveEntrance(run);
  run.revealed = true;
  delete document.documentElement.dataset.fusionContentHeld;
  for (const animation of run.animations) {
    animation.play();
    void animation.finished.then(() => {
      animation.cancel();
      run.animations.delete(animation);
    }, () => run.animations.delete(animation));
  }
}

function clearPlayback() {
  sharedTitle?.release();
  sharedTitle = undefined;
  centerHeader?.release();
  centerHeader = undefined;
  switchHeader();
  stopPlayback?.();
  stopPlayback = undefined;
  delete document.documentElement.dataset.fusionWork;
  delete document.documentElement.dataset.fusionContentHeld;
}

function finishPlayback() {
  clearPlayback();
  document.dispatchEvent(new Event('fusion:after-playback'));
}

function interrupt() {
  departure?.();
  arriving = undefined;
  clearPlayback();
  for (const animation of entrance?.animations ?? []) animation.cancel();
  entrance = undefined;
}

async function leaveBeforeReveal(signal) {
  const main = document.getElementById('main');
  if (!main || document.hidden || signal.aborted) return;
  const fade = main.animate([{ opacity: getComputedStyle(main).opacity }, { opacity: 0 }],
    { duration: 110 * speedFactor(), easing: 'ease-out', fill: 'forwards' });
  const cancel = () => {
    fade.cancel();
    signal.removeEventListener('abort', cancel);
    if (departure === cancel) departure = undefined;
  };
  departure = cancel;
  signal.addEventListener('abort', cancel, { once: true });
  try {
    await fade.finished;
  } catch {
    // A newer route or a reduced-motion preference can interrupt this exit.
  }
}

document.addEventListener('astro:before-preparation', event => {
  interrupt();
  const load = event.loader;
  event.loader = async () => {
    await load();
    if (event.signal.aborted || event.defaultPrevented || reduced.matches) return;
    if (!event.newDocument?.body.dataset.pageTemplate) return;
    const layers = await prepareWorkTransition(event, retreatEnabled());
    if (layers?.mode === 'center' && !event.signal.aborted && !reduced.matches) {
      sharedTitle = prepareArticleTitle(event.newDocument, event.signal);
      await leaveBeforeReveal(event.signal);
    }
    if (layers && !event.signal.aborted && !reduced.matches) prepared.set(event.signal, layers);
  };
});

document.addEventListener('astro:before-swap', event => {
  const layers = prepared.get(event.signal);
  prepared.delete(event.signal);
  if (!layers || reduced.matches || event.signal.aborted || event.defaultPrevented) {
    departure?.();
    sharedTitle?.release();
    sharedTitle = undefined;
    return;
  }
  // The background compositor takes over the native snapshots while the
  // blog's CSS fallback still supplies the live content animations.
  const { ready } = event.viewTransition;
  void ready.catch(() => {});
  event.viewTransition.skipTransition();
  event.newDocument.documentElement.dataset.fusionWork = layers.mode;
  const speed = speedFactor();
  if (layers.mode === 'retreat') {
    event.newDocument.documentElement.dataset.fusionContentHeld = '';
    releaseSelection = holdHeaderSelection(document, event.newDocument);
  } else centerHeader = prepareCenterHeader(document, event.newDocument, speed);
  arriving = { layers, speed, signal: event.signal, ready };
});

document.addEventListener('astro:after-swap', () => {
  departure?.();
  const next = arriving;
  arriving = undefined;
  if (!next || next.signal.aborted || reduced.matches) {
    clearPlayback();
    return;
  }
  if (next.layers.mode === 'center') {
    try {
      centerHeader.play();
      stopPlayback = playCenterReveal(next.layers, next.speed, paletteInk(), (elapsed, progress) => {
        sharedTitle?.update(elapsed);
        return centerHeader.update(elapsed, progress);
      }, finishPlayback);
      sharedTitle?.play(next.speed);
    } catch (error) {
      clearPlayback();
      console.warn('Center reveal could not draw this navigation.', error);
    }
    return;
  }
  const run = { animations: new Set() };
  entrance = run;
  // Skipping a native transition makes the blog set its CSS fallback in
  // a ready rejection handler. Wait for that handler's changes.
  void next.ready.catch(() => {}).then(() => {
    if (entrance === run) saveEntrance(run);
  });
  try {
    stopPlayback = playWorkTransition(next.layers, next.speed, () => {
      revealContent(run);
      finishPlayback();
    }, () => revealContent(run), switchHeader);
  } catch (error) {
    revealContent(run);
    clearPlayback();
    console.warn('Transition preview could not draw this navigation.', error);
  }
});

reduced.addEventListener('change', event => { if (event.matches) interrupt(); });
window.addEventListener('resize', interrupt);
window.addEventListener('pagehide', interrupt);
setupControls();
warmWorkTransitions(retreatEnabled);
