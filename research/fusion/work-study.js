import { createWorkField } from './work-field.js';

const portraits = matchMedia('(max-width: 600px), (max-aspect-ratio: 4/5)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const paths = { work: '/work/m-lettre-infinie', about: '/about?study=work' };
const readPage = () => location.pathname.replace(/\/$/, '') === '/about' ? 'about' : 'work';
const stage = document.querySelector('[data-study-stage]');
const status = document.querySelector('[data-study-status]');
const background = document.querySelector('[data-study-background]');
const atlasLayer = document.querySelector('[data-study-atlas]');
const nextAtlasLayer = document.querySelector('[data-study-atlas-next]');
const revealLayer = document.querySelector('[data-study-reveal]');
const copyLayer = document.querySelector('[data-study-copy]');
const header = document.querySelector('[data-study-header]');
const replay = document.querySelector('[data-study-replay]');
const speed = document.querySelector('[data-study-speed]');
const hotspot = document.querySelector('.study-frame-about');
const links = [...document.querySelectorAll('[data-study-target]')];

const clean = value => Math.max(0, Math.min(1, value));
const revealDuration = 1100;
const source = '/__fusion/plates/';
let destination = readPage();
let scenes, renderer, canvas, copy, playback, artworkBuffer;
let waitingForScenes = true;
let playWhenReady = destination === 'about';
const layerFrames = new WeakMap();
let request = 0;
let slow = false;
try { slow = sessionStorage.getItem('work-study-speed') === 'half'; } catch {}

async function image(url) {
  const bitmap = new Image();
  bitmap.src = url;
  await bitmap.decode();
  return bitmap;
}

async function plates(usePortrait) {
  const base = source + (usePortrait ? 'mobile/' : '');
  const response = await fetch(base + 'metadata.json');
  if (!response.ok) throw new Error('Missing reference capture metadata');
  const info = await response.json();
  const motion = info.motionAtlas;
  const [work, about, underlay, artwork, aboutCopy, aboutHeader, exit, movingBase, movingArt] = await Promise.all([
    image(base + 'work.png'),
    image(base + 'about.png'),
    image(base + 'base.png'),
    image(base + 'about-art.png'),
    image(base + 'about-copy.png').catch(() => null),
    image(base + 'about-header.png').catch(() => null),
    info.exitAtlas ? image(base + info.exitAtlas.file).catch(() => null) : null,
    motion ? image(base + (motion.baseFile ?? 'base-motion.webp')).catch(() => null) : null,
    motion ? image(base + (motion.artworkFile ?? 'about-motion.webp')).catch(() => null) : null,
  ]);
  return { info, work, about, underlay, artwork, aboutCopy, aboutHeader, exit, movingBase, movingArt };
}

function setVisibleImage(node, bitmap) {
  if (!bitmap) {
    node.hidden = true;
    return;
  }
  if (node.getAttribute('src') !== bitmap.src) node.src = bitmap.src;
  node.hidden = false;
}

function updateControls() {
  for (const link of links) {
    if (link.dataset.studyTarget === destination) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  speed.setAttribute('aria-pressed', String(slow));
  speed.disabled = reducedMotion.matches;
  replay.disabled = !scenes || waitingForScenes;
  hotspot.hidden = destination !== 'work' || !scenes || waitingForScenes;
}

function stop() {
  if (playback) cancelAnimationFrame(playback.frame);
  playback = null;
}

function settled() {
  if (!scenes) return;
  if (destination === 'about' && scenes.aboutHeader && copy.length && scenes.info.copyUnits) {
    setVisibleImage(background,scenes.artwork);
    setVisibleImage(header,scenes.aboutHeader);
    atlasLayer.hidden = nextAtlasLayer.hidden = true;
    canvas.hidden = !scenes.movingArt;
    if (scenes.movingArt) {
      const {blend} = chooseArtwork(1);
      renderer.draw(1,0,blend);
    }
    drawCopy(Infinity);
  } else {
    setVisibleImage(background,scenes[destination]);
    atlasLayer.hidden = nextAtlasLayer.hidden = copyLayer.hidden = header.hidden = canvas.hidden = true;
  }
  stage.dataset.phase = destination;
  stage.dataset.progress = destination === 'about' ? '1' : '0';
  stage.setAttribute('aria-busy', 'false');
}

function initCopy(bitmap) {
  if (!bitmap) return [];
  const groups = [
    { frame: 'inset(0 20% 84% 20%)', delay: 500, length: 670 },
    { frame: 'inset(16% 60% 24% 0)', delay: 600, length: 720 },
    { frame: 'inset(16% 0 24% 60%)', delay: 700, length: 670 },
    { frame: 'inset(76% 20% 0 20%)', delay: 850, length: 760 },
    { frame: 'polygon(0 76%,20% 76%,20% 100%,0 100%,0 76%,80% 76%,100% 76%,100% 100%,80% 100%,80% 76%)',
      delay: 685, length: 555 },
  ];
  return groups.map(({ frame, delay, length }) => {
    const element = bitmap.cloneNode();
    element.style.clipPath = frame;
    element.style.opacity = '0';
    copyLayer.append(element);
    return { element, delay, length };
  });
}

const characterTiming = {
  top: {delay:500,length:1300,amplitude:1.1,period:.6,y:15,scale:'scale',stagger:20},
  bottom: {delay:850,length:1200,amplitude:1.6,period:.9,y:5,scale:'scaleY',stagger:15},
  left: {delay:600,length:1200,amplitude:1.1,period:.85,y:20,scale:'scaleY',stagger:150},
  right: {delay:700,length:1200,amplitude:1.1,period:.85,y:20,scale:'scaleY',stagger:150},
  credits: {delay:600,length:700,y:5},
  links: {delay:600,length:700,y:5},
};

function staggerOrder(part, count) {
  const order = Array.from({length:count},(_,i) => i);
  if (part === 'bottom') {
    const half = (count-1)/2;
    return order.map(i => Math.max(0,Math.abs(i-half)-(count%2 ? 0 : .5))*2);
  }
  if (part === 'top') {
    // A fixed shuffle makes the originally randomized stagger replayable.
    let seed = 932501;
    for (let i = count-1; i > 0; i--) {
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
      const next = seed % (i+1);
      [order[i],order[next]] = [order[next],order[i]];
    }
  }
  return order;
}

const percentage = value => 100*value + '%';

function copyFromUnits(bitmap, info) {
  if (!bitmap || !info.copyUnits?.length) return initCopy(bitmap);
  const {width, height, copyUnits} = info;
  const fragment = document.createDocumentFragment();
  const layers = [];
  for (const [part, timing] of Object.entries(characterTiming)) {
    const shapes = copyUnits.filter(unit => unit.part === part);
    const order = staggerOrder(part,shapes.length);
    for (const [i, rect] of shapes.entries()) {
      const {x,y,width:w,height:h} = rect;
      if (!(w > 0 && h > 0)) continue;
      const element = document.createElement('span');
      element.className = 'study-copy-unit';
      Object.assign(element.style,{
        left:percentage(x/width),top:percentage(y/height),width:percentage(w/width),height:percentage(h/height),
        backgroundImage:`url(${bitmap.src})`,
        backgroundSize:`${percentage(width/w)} ${percentage(height/h)}`,
        backgroundPosition:`${percentage(x/Math.max(1,width-w))} ${percentage(y/Math.max(1,height-h))}`,
        transformOrigin:part === 'top' ? 'center' : 'center bottom',
        opacity:'0',
      });
      fragment.append(element);
      const delay = timing.delay + (timing.stagger ?? 0)*(rect.order ?? order[i]);
      layers.push({...timing,element,delay:rect.startMs ?? delay});
    }
  }
  copyLayer.append(fragment);
  return layers;
}

function easeElastic(t, amplitude, period) {
  if (t <= 0 || t >= 1) return t;
  const radians = 2*Math.PI/period;
  const offset = Math.asin(1/amplitude)/radians;
  return 1 + amplitude*2**(-10*t)*Math.sin((t-offset)*radians);
}

function drawCopy(elapsed) {
  copyLayer.hidden = !copy.length;
  const offset = scenes.info.aboutMountOffsetMs || 0;
  const pixelsPerSourceUnit = stage.clientWidth/scenes.info.width;
  for (const { element, delay, length, amplitude, period, scale, y = 9 } of copy) {
    const t = clean((elapsed-offset-delay)/length);
    const value = amplitude ? easeElastic(t,amplitude,period) : 1 - (1-t)**3;
    const dy = (1-value)*y*pixelsPerSourceUnit;
    element.style.opacity = String(amplitude ? clean(value) : t);
    element.style.transform = `translateY(${dy}px)${scale ? ` ${scale}(${value})` : ''}`;
  }
}

function showAtlas(layer, image, columns, frames, index) {
  layer.hidden = !image;
  if (!image) return;
  const rows = Math.ceil(frames / columns);
  const x = index % columns;
  const y = Math.floor(index / columns);
  const frameKey = image.src + ':' + index;
  if (layerFrames.get(layer) === frameKey) return;
  layerFrames.set(layer,frameKey);
  layer.style.backgroundImage = `url(${image.src})`;
  layer.style.backgroundSize = `${columns*100}% ${rows*100}%`;
  layer.style.backgroundPosition = `${100*x/Math.max(1,columns-1)}% ${100*y/Math.max(1,rows-1)}%`;
}

function chooseArtwork(progress) {
  const {info, movingArt} = scenes;
  if (!movingArt) return {first:-1,last:-1,blend:0};
  const {columns, progress: samples} = info.motionAtlas;
  const higher = samples.findIndex(value => value >= progress);
  const last = higher === -1 ? samples.length-1 : higher;
  const first = higher === -1 ? last : Math.max(0,last-1);
  // Keep the real drawing sharp between captures. Blend only briefly around
  // each temporal midpoint while the independent, per-pixel reveal keeps moving.
  const exposeTime = value => -(revealDuration/10)*Math.log2(Math.max(.001,1-value));
  const low = exposeTime(samples[first]);
  const high = exposeTime(samples[last]);
  const midpoint = (low+high)/2;
  const blendWindow = Math.min(16,(high-low)*.6);
  const blend = blendWindow ? clean((exposeTime(progress)-midpoint)/blendWindow+.5) : 0;
  const interval = {first,last,blend};
  if (artworkBuffer.index === first && artworkBuffer.next === last) return interval;
  const {width:tileWidth,height:tileHeight} = info;
  const {front, back} = artworkBuffer;
  function crop(tile,index) {
    tile.context.drawImage(movingArt,index%columns*tileWidth,Math.floor(index/columns)*tileHeight,
      tileWidth,tileHeight,0,0,tileWidth,tileHeight);
  }
  crop(front,first);
  if (last !== first) crop(back,last);
  renderer.updateSource(front.canvas,last !== first ? back.canvas : null);
  artworkBuffer.index = first;
  artworkBuffer.next = last;
  return interval;
}

function drawExit(elapsed) {
  setVisibleImage(background,scenes.work);
  nextAtlasLayer.hidden = copyLayer.hidden = header.hidden = canvas.hidden = true;
  if (scenes.exit) {
    const { columns, frames, fps } = scenes.info.exitAtlas;
    const index = Math.min(frames-1,Math.floor(elapsed * fps/1000));
    showAtlas(atlasLayer,scenes.exit,columns,frames,index);
  } else atlasLayer.hidden = true;
  stage.dataset.phase = 'exit';
  stage.dataset.progress = '0';
}

function drawReveal(elapsed) {
  setVisibleImage(background,scenes.underlay);
  setVisibleImage(header,scenes.aboutHeader);
  const step = clean(elapsed/revealDuration);
  const progress = step === 1 ? 1 : 1 - 2**(-10*step);
  const {first,last,blend} = chooseArtwork(progress);
  if (first >= 0 && scenes.movingBase) {
    const {columns,progress:samples} = scenes.info.motionAtlas;
    showAtlas(atlasLayer,scenes.movingBase,columns,samples.length,first);
    showAtlas(nextAtlasLayer,blend > 0 ? scenes.movingBase : null,columns,samples.length,last);
    nextAtlasLayer.style.opacity = String(blend);
  } else atlasLayer.hidden = nextAtlasLayer.hidden = true;
  canvas.hidden = false;
  renderer.draw(progress,0,blend);
  drawCopy(elapsed);
  stage.dataset.phase = 'reveal';
  stage.dataset.progress = progress.toFixed(4);
}

function play() {
  if (!scenes || destination !== 'about' || reducedMotion.matches) {
    settled();
    return;
  }
  stop();
  drawExit(0);
  const departure = scenes.info.exitMilliseconds || 500;
  const end = Math.max(revealDuration,...copy.map(({ delay,length }) => delay+length+(scenes.info.aboutMountOffsetMs||0)));
  const run = { elapsed: 0, last: null };
  playback = run;
  const tick = now => {
    if (playback !== run) return;
    if (run.last !== null) run.elapsed += (now-run.last)/(slow ? 2 : 1);
    run.last = document.hidden ? null : now;
    if (run.elapsed < departure) drawExit(run.elapsed);
    else if (run.elapsed < departure+end) drawReveal(run.elapsed-departure);
    else {
      stop();
      settled();
      return;
    }
    run.frame = requestAnimationFrame(tick);
  };
  run.frame = requestAnimationFrame(tick);
}

function showDestination() {
  if (waitingForScenes || !scenes) return;
  const animate = playWhenReady;
  playWhenReady = false;
  if (destination === 'about' && animate) play();
  else settled();
}

function navigate(next,{record = true,animate = true} = {}) {
  stop();
  if (record && next !== readPage()) history.pushState(null,'',paths[next]);
  destination = next;
  playWhenReady = next === 'about' && animate;
  updateControls();
  showDestination();
}

async function mount() {
  const id = ++request;
  waitingForScenes = true;
  playWhenReady ||= Boolean(playback);
  stop();
  updateControls();
  stage.setAttribute('aria-busy', 'true');
  stage.dataset.phase = 'loading';
  let images;
  try {
    images = await plates(portraits.matches).catch(error => {
      if (portraits.matches) return plates(false);
      throw error;
    });
  } catch {
    if (id !== request) return;
    waitingForScenes = false;
    updateControls();
    if (scenes) {
      showDestination();
      return;
    }
    stage.dataset.phase = 'unavailable';
    stage.setAttribute('aria-busy','false');
    status.textContent = '对照画面暂不可用。可打开下方原站链接观看。';
    status.hidden = false;
    return;
  }
  if (id !== request) return;
  stop();
  renderer?.dispose();
  const { width, height } = images.info;
  const nextCanvas = Object.assign(document.createElement('canvas'),{ width,height,hidden:true });
  revealLayer.replaceChildren(nextCanvas);
  copyLayer.replaceChildren();
  canvas = nextCanvas;
  renderer = createWorkField(canvas,images.artwork);
  scenes = images;
  if (images.movingArt) {
    function tile() {
      const bitmap = Object.assign(document.createElement('canvas'),{width,height});
      return {canvas:bitmap,context:bitmap.getContext('2d')};
    }
    artworkBuffer = {front:tile(),back:tile(),index:-1,next:-1};
  } else artworkBuffer = undefined;
  stage.style.setProperty('--source-width', width+'px');
  stage.style.setProperty('--source-ratio', String(width/height));
  stage.dataset.capture = width + 'x' + height;
  copy = copyFromUnits(images.aboutCopy,images.info);
  waitingForScenes = false;
  status.hidden = true;
  updateControls();
  showDestination();
}

for (const link of links) link.addEventListener('click', event => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  navigate(link.dataset.studyTarget);
});
speed.addEventListener('click', () => {
  slow = !slow;
  try { sessionStorage.setItem('work-study-speed', slow ? 'half' : 'normal'); } catch {}
  updateControls();
});
replay.addEventListener('click', () => navigate('about'));
window.addEventListener('popstate', () => navigate(readPage(),{record:false}));
document.addEventListener('visibilitychange', () => {
  if (playback) playback.last = null;
});
portraits.addEventListener('change', mount);
reducedMotion.addEventListener('change', () => {
  updateControls();
  if (!reducedMotion.matches) return;
  playWhenReady = false;
  stop();
  showDestination();
});
updateControls();
mount();
