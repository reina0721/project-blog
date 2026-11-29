import { createWorkField } from './work-field.js';

export function playCenterReveal({ incomingPaper, template, sameTemplate }, durationScale, ink, updateMotion, finish) {
  const stage = document.createElement('div');
  stage.className = 'fusion-work-stage';
  stage.dataset.mode = 'center';
  stage.dataset.phase = 'reveal';
  stage.dataset.progress = '0';
  stage.dataset.retreat = '0';
  stage.dataset.template = template;
  stage.setAttribute('aria-hidden', 'true');
  const canvas = document.createElement('canvas');
  canvas.className = 'fusion-work-reveal';
  canvas.width = incomingPaper.naturalWidth;
  canvas.height = incomingPaper.naturalHeight;
  stage.append(canvas);

  const renderer = createWorkField(canvas, incomingPaper, { centerReveal: true, ink });
  const duration = sameTemplate ? 560 : 900;
  stage.dataset.duration = String(duration * durationScale);
  let frame;
  const cleanup = () => {
    cancelAnimationFrame(frame);
    stage.remove();
    renderer.dispose();
  };
  try {
    document.getElementById('main').before(stage);
    renderer.draw(0);
  } catch (error) {
    cleanup();
    throw error;
  }
  let previousTime;
  let elapsed = 0;
  let clearFramePainted = false;
  function render(now) {
    // Keep a visible intermediate pose if compiling / drawing a frame stalls.
    elapsed += Math.min(now - (previousTime ?? now), 48 * durationScale);
    previousTime = now;
    const time = Math.min(1, elapsed / (duration * durationScale));
    const progress = 1 - (1 - time) ** 2;
    stage.dataset.progress = String(progress);
    if (!clearFramePainted) renderer.draw(progress);
    clearFramePainted = time === 1;
    const motionDone = updateMotion(elapsed, progress);
    // Present the fully transparent frame before releasing the canvas.
    frame = requestAnimationFrame(clearFramePainted && motionDone ? finish : render);
  }
  frame = requestAnimationFrame(render);
  return cleanup;
}
