import { buildSolid, camera, itinerary, migratePose, rest, sample } from './solid.js';
import { decodeImage, loadMaterialImages, printAtlas } from './prints.js';
import { createLens } from './lens.js';

const field = document.createElement('div');
field.className = 'study-field';
field.setAttribute('aria-hidden', 'true');
field.inert = true;
const canvas = document.createElement('canvas');
field.append(canvas);
const controls = document.createElement('div');
controls.className = 'study-controls';
controls.setAttribute('role', 'group');
controls.setAttribute('aria-label', '背景动效评估');
controls.innerHTML = `
  <button type="button" data-action="replay" title="重播上一次转面">重播</button>
  <button type="button" data-action="slow" aria-pressed="false" title="半速转面">0.5×</button>
  <button type="button" data-action="proof" aria-pressed="false" title="单看高对比空间图稿">看图稿</button>
  <button type="button" data-action="visible" aria-pressed="true" title="显示或隐藏背景">背景</button>
  <a data-action="next" hidden>下一面 →</a>`;
const next = controls.querySelector('[data-action=next]');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
let proof = new URLSearchParams(location.search).get('view') === 'drawing';
let slow = false;
let frame, lens, faces, destination, pose, replayStart, themes;
let geometry, edition, sceneRequest, sceneUrl;
let metadata;
let generation = 0;

function readMetadata(doc) {
  const url = doc.querySelector('script[data-backdrop-scene]')?.dataset.backdropScene;
  const current = doc.body?.dataset.pageTemplate;
  return url && current ? { url, current, lang: doc.documentElement.lang } : null;
}

async function loadScene(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Could not load the backdrop scene.');
  const scene = await response.json();
  const [images, portrait] = await Promise.all([
    loadMaterialImages(scene.materials),
    scene.portrait ? decodeImage(scene.portrait, document) : null,
  ]);
  return { scene, images, portrait };
}

function expose() {
  const viewport = document.querySelector('.site-viewport');
  if (!field.isConnected) viewport.prepend(field);
  if (!controls.isConnected) document.body.append(controls);
  const alone = proof && !field.hidden;
  viewport.toggleAttribute('data-space-proof', alone);
  field.toggleAttribute('data-proof', alone);
  field.toggleAttribute('data-reading', metadata.current === 'article');
  next.hidden = !alone;
  for (const [action, pressed] of [['slow',slow],['proof',alone],['visible',!field.hidden]]) {
    controls.querySelector(`[data-action=${action}]`).setAttribute('aria-pressed', String(pressed));
  }
  for (const action of ['replay','slow']) controls.querySelector(`[data-action=${action}]`).disabled = motion.matches || field.hidden;
  controls.querySelector('[data-action=proof]').disabled = field.hidden;
}

function paint(value) {
  pose = value;
  if (field.hidden) return;
  const view = camera(value);
  view.fov = innerWidth < 620 ? 87 : 89;
  lens.draw(view);
}

function finish() {
  cancelAnimationFrame(frame);
  lens.setMoving?.(false);
  paint(rest(destination,faces.indexOf(destination)));
  field.dataset.settled = destination.key;
}

function travel(start) {
  cancelAnimationFrame(frame);
  if (motion.matches || field.hidden) { finish(); return; }
  const path = itinerary(faces,start,destination);
  const duration = (path.length > 3 ? 1140 : 800) * (slow ? 2 : 1);
  lens.setMoving?.(true);
  paint(start);
  const began = performance.now();
  delete field.dataset.settled;
  const step = now => {
    const t = Math.min(1, (now - began) / duration);
    // Soft take-off, a clearly visible shared edge, then a longer landing.
    const eased = 1 - (1 - t) ** 3 * (1 + 3 * t);
    if (t >= 1) lens.setMoving?.(false);
    paint(sample(path,eased));
    if (t < 1) frame = requestAnimationFrame(step);
    else field.dataset.settled = destination.key;
  };
  frame = requestAnimationFrame(step);
}

async function sync(route) {
  const request = ++generation;
  if (!route) return;
  metadata = route;
  expose();
  if (sceneUrl !== route.url) {
    sceneUrl = route.url;
    sceneRequest = loadScene(sceneUrl);
  }
  let bundle;
  try { bundle = await sceneRequest; }
  catch (error) {
    if (request === generation) {
      sceneUrl = undefined;
      console.error(error);
    }
    return;
  }
  if (request !== generation) return;
  const { scene, portrait, images } = bundle;
  const locale = Object.hasOwn(scene.names, route.lang) ? route.lang : scene.defaultLocale;
  const names = scene.layout.faces.map(face => scene.names[locale][face.key]);
  const urls = scene.urls[locale];
  const previousKey = destination?.key;
  const changed = geometry !== scene.geometry;
  if (changed) {
    cancelAnimationFrame(frame);
    const previous = faces;
    faces = buildSolid(scene.layout);
    if (pose) pose = migratePose(previous,faces,pose);
    if (replayStart) replayStart = migratePose(previous,faces,replayStart);
    geometry = scene.geometry;
  }
  const signature = JSON.stringify([scene.revision, names]);
  if (edition !== signature || changed) {
    const print = printAtlas(faces,names,scene.owner,portrait,{ materialByKey: scene.materials, images });
    lens?.dispose();
    lens = createLens(canvas,faces,print.atlas,print.columns,print.rows);
    themes = print.themes;
    edition = signature;
    if (pose) paint(pose);
  }
  destination = faces.find(face => face.key === route.current);
  if (!destination) throw new Error('Unregistered view template: ' + route.current);
  const index = faces.indexOf(destination);
  field.dataset.focus = names[index];
  field.dataset.face = destination.key;
  field.dataset.theme = themes[index];
  field.dataset.faces = String(faces.length);
  const cycle = faces.slice(index+1).concat(faces.slice(0,index+1));
  const nextIndex = faces.indexOf(cycle.find(f => urls[f.key]));
  next.href = urls[faces[nextIndex].key];
  next.title = '翻到 ' + names[nextIndex];
  if (!pose) {
    const adjacent = destination.neighbors.keys().next().value;
    replayStart = rest(adjacent,faces.indexOf(adjacent));
    // First paint already contains both sides of the incoming edge.
    const approach = itinerary(faces,replayStart,destination);
    pose = sample(approach,.34);
    paint(pose);
  }
  if (changed || previousKey !== destination.key) {
    replayStart = pose;
    travel(pose);
  } else if (field.dataset.settled) paint(pose);
}

controls.addEventListener('click', event => {
  const action = event.target.closest('button')?.dataset.action;
  if (!action || !destination) return;
  if (action === 'slow') slow = !slow;
  if (action === 'proof') proof = !proof;
  if (action === 'visible') field.hidden = !field.hidden;
  expose();
  if (action === 'replay' || action === 'slow') travel(replayStart);
  else if (action === 'visible') { lens.resize(); finish(); }
  else paint(pose);
});

let incoming;
document.addEventListener('astro:before-swap', event => { incoming = readMetadata(event.newDocument); });
document.addEventListener('astro:after-swap', () => {
  sync(incoming || readMetadata(document));
  incoming = null;
});
new ResizeObserver(() => { if (lens?.resize() && pose) paint(pose); }).observe(field);
motion.addEventListener('change', () => { if (destination) { expose(); finish(); } });

sync(readMetadata(document));
