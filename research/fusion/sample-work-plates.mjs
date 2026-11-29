import { spawnSync } from 'node:child_process';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, devices } from 'playwright-core';

const origin = 'https://justinesoulie.fr';
const workPath = '/work/m-lettre-infinie';
const output = join(tmpdir(), 'fusion-work-plates');
const desktop = { viewport: { width: 1000, height: 680 }, deviceScaleFactor: 1 };
const mobile = { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 };
const transparent = 'html,body{background:transparent!important} body *{visibility:hidden!important}';
const only = selector => transparent + `${selector},${selector} *{visibility:visible!important}`;
const copySelectors = {
  top: '.about__info--top > div > div',
  left: '.about__info--left > div',
  right: '.about__info--right > div',
  bottom: '.about__info--bottom > div > div',
  credits: '.about__credits',
  links: '.about__links',
};

// Collect the two source passes at draw time. The displayed image already
// contains the composite, so a screenshot on its own cannot isolate them.
function observeSourcePasses(selectors) {
  const records = { start: null, firstReveal: null, base: null, artwork: null, motion: [] };
  const checkpoints = [0, .055, .12, .19, .28, .39, .52, .66, .8, .92, .995];
  const programs = new WeakMap();
  let checkpoint = 0;
  const now = () => performance.timeOrigin + performance.now();
  window.fusionPlateSamples = records;
  document.addEventListener('click', event => {
    if (event.target.closest('a[href="/about"]')) {
      records.start = now();
      requestAnimationFrame(observeCopy);
    }
  }, true);

  function observeCopy() {
    const about = document.querySelector('.page--about');
    const timestamp = now();
    if (about) {
      records.aboutMount ??= timestamp;
      records.copyStarts ??= {};
      for (const [part, selector] of Object.entries(selectors)) {
        const times = records.copyStarts[part] ??= [];
        Array.from(about.querySelectorAll(selector)).forEach((node, index) => {
          if (times[index] !== undefined) return;
          const animated = part !== 'credits' && part !== 'links';
          const opacity = animated ? node.style.opacity : getComputedStyle(node).opacity;
          if (opacity !== '' && Number(opacity) > .002) times[index] = timestamp - records.aboutMount;
        });
      }
    }
    if (timestamp - (records.aboutMount ?? records.start) < 3200) requestAnimationFrame(observeCopy);
  }

  function take(gl, textureUnit) {
    const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
    const target = gl.READ_FRAMEBUFFER ?? gl.FRAMEBUFFER;
    const binding = gl.READ_FRAMEBUFFER_BINDING ?? gl.FRAMEBUFFER_BINDING;
    const current = gl.getParameter(binding);
    const active = gl.getParameter(gl.ACTIVE_TEXTURE);
    const temp = gl.createFramebuffer();
    try {
      gl.activeTexture(gl.TEXTURE0 + textureUnit);
      const texture = gl.getParameter(gl.TEXTURE_BINDING_2D);
      if (!texture) return;
      gl.bindFramebuffer(target, temp);
      gl.framebufferTexture2D(target, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      if (gl.checkFramebufferStatus(target) !== gl.FRAMEBUFFER_COMPLETE) return;
      if (gl.PIXEL_PACK_BUFFER !== undefined) {
        // Queue a GPU-side copy and read back once the scene is settled.
        // Synchronous readback here can skip the early, fast reveal frames.
        const previous = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);
        const buffer = gl.createBuffer();
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
        gl.bufferData(gl.PIXEL_PACK_BUFFER, width * height * 4, gl.STREAM_READ);
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, 0);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, previous);
        return { width, height, buffer, gl };
      }
      const pixels = new Uint8Array(width * height * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return { width, height, pixels };
    } finally {
      gl.activeTexture(active);
      gl.bindFramebuffer(target, current);
      gl.deleteFramebuffer(temp);
    }
  }

  const prototypes = [window.WebGLRenderingContext?.prototype, window.WebGL2RenderingContext?.prototype];
  for (const prototype of prototypes) {
    if (!prototype?.drawArrays) continue;
    const draw = prototype.drawArrays;
    prototype.drawArrays = function (...args) {
      draw.apply(this, args);
      if (!records.start || records.artwork) return;
      const program = this.getParameter(this.CURRENT_PROGRAM);
      if (!program) return;
      if (!programs.has(program)) {
        const progress = this.getUniformLocation(program, 'uProgress');
        const old = this.getUniformLocation(program, 'uMap1');
        const next = this.getUniformLocation(program, 'uMap2');
        programs.set(program, progress && old && next ? { progress, old, next } : null);
      }
      const uniforms = programs.get(program);
      if (!uniforms) return;
      const progress = this.getUniform(program, uniforms.progress);
      if (!Number.isFinite(progress)) return;
      if (progress > .01 && records.firstReveal === null) records.firstReveal = now();
      if (progress < checkpoints[checkpoint] && (records.base || progress <= .01)) return;
      const base = take(this, this.getUniform(program, uniforms.old));
      const artwork = take(this, this.getUniform(program, uniforms.next));
      if (!base || !artwork) return;
      const previous = records.motion.at(-1)?.progress;
      if (previous !== undefined && progress <= previous) return;
      records.motion.push({ base, artwork, progress });
      if (!records.base && progress > .01) records.base = base;
      if (progress >= .995) records.artwork = artwork;
      while (checkpoint < checkpoints.length && progress >= checkpoints[checkpoint]) checkpoint++;
    };
  }
}

function sourcePng({ key, index }) {
  const records = window.fusionPlateSamples;
  const sample = index === undefined ? records[key] : records.motion[index]?.[key];
  if (!sample) return null;
  const { width, height, buffer, gl } = sample;
  if (!sample.pixels) {
    const previous = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);
    sample.pixels = new Uint8Array(width * height * 4);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, sample.pixels);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, previous);
    gl.deleteBuffer(buffer);
  }
  const { pixels } = sample;
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const renderer = canvas.getContext('2d');
  const image = renderer.createImageData(width, height);
  const stride = width * 4;
  for (let y = 0; y < height; y++) {
    image.data.set(pixels.subarray((height - y - 1) * stride, (height - y) * stride), y * stride);
  }
  renderer.putImageData(image, 0, 0);
  return canvas.toDataURL('image/png').split(',')[1];
}

function collectCopyUnits(selectors) {
  const { aboutMount, firstReveal, copyStarts } = window.fusionPlateSamples;
  const copyUnits = Object.entries(selectors).flatMap(([part, selector]) =>
    Array.from(document.querySelectorAll('.page--about ' + selector), (element, index) => {
      const { x, y, width, height } = element.getBoundingClientRect().toJSON();
      const start = copyStarts?.[part]?.[index];
      return { part, index, x, y, width, height, ...(Number.isFinite(start) ? { startMs: Math.round(start) } : {}) };
    }).filter(rect => rect.width > 0 && rect.height > 0));
  const aboutMountOffsetMs = Math.round(aboutMount - firstReveal);
  return { copyUnits, ...(Number.isFinite(aboutMountOffsetMs) ? { aboutMountOffsetMs } : {}) };
}

async function save(directory, name, bytes) {
  const file = join(directory, name);
  const pending = file + '.pending';
  await writeFile(pending, bytes);
  await rename(pending, file);
}

async function saveExit(directory, frames, { start, firstReveal }) {
  const previousFrames = frames.filter(frame => frame.time >= start - 100 && frame.time < firstReveal - 4);
  if (!start || !firstReveal || previousFrames.length < 2) return false;
  const duration = firstReveal - start;
  const count = Math.max(2, Math.min(16, Math.ceil(duration * 30 / 1000)));
  const sequence = [];
  let nearest = 0;
  for (let frame = 0; frame < count; frame++) {
    const timestamp = start + frame * duration / count;
    while (nearest + 1 < previousFrames.length && previousFrames[nearest + 1].time < timestamp) nearest++;
    sequence.push(previousFrames[nearest].jpeg);
  }
  const columns = 4;
  const file = 'exit.webp';
  if (!await encodeAtlas(directory, file, sequence, columns, 'mjpeg', ['-lossless', '1'])) return false;
  return {
    exitMilliseconds: Math.round(duration),
    exitAtlas: { file, columns, frames: count, fps: count * 1000 / duration },
  };
}

async function encodeAtlas(directory, file, sequence, columns, codec, webpOptions) {
  const pending = join(directory, file.replace(/\.webp$/u, '.pending.webp'));
  const count = sequence.length;
  const rows = Math.ceil(count / columns);
  const result = spawnSync('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe',
    '-c:v', codec, '-i', 'pipe:0', '-vf', `tile=${columns}x${rows}:nb_frames=${count}`,
    '-frames:v', '1', '-c:v', 'libwebp', ...webpOptions, pending,
  ], { input: Buffer.concat(sequence), encoding: 'utf8', timeout: 15_000 });
  if (result.error || result.status !== 0) {
    console.warn(result.error?.message || result.stderr);
    return false;
  }
  await rename(pending, join(directory, file));
  return true;
}

async function saveMotion(directory, page) {
  const files = { base: 'base-motion.webp', artwork: 'about-motion.webp' };
  const progress = await page.evaluate(() => window.fusionPlateSamples.motion.map(frame => frame.progress));
  if (progress.length < 2) return null;
  const columns = 4;
  for (const [key, file] of Object.entries(files)) {
    const samples = [];
    for (let index = 0; index < progress.length; index++) {
      const frame = await page.evaluate(sourcePng, { key, index });
      samples.push(Buffer.from(frame, 'base64'));
    }
    if (!await encodeAtlas(directory, file, samples, columns, 'png', ['-quality', '91'])) return null;
  }
  return { baseFile: files.base, artworkFile: files.artwork, columns, progress };
}

async function capture(browser, settings, directory) {
  const { viewport } = settings;
  await mkdir(directory, { recursive: true });
  const page = await browser.newPage({ ...settings, reducedMotion: 'no-preference' });
  async function screenshot(name, selector) {
    const options = selector ? { omitBackground: true, style: only(selector) } : {};
    await save(directory, name, await page.screenshot(options));
  }
  await page.addInitScript(observeSourcePasses, copySelectors);
  await page.goto(origin + workPath, { waitUntil: 'load', timeout: 30_000 });
  const about = page.getByRole('link', { name: 'ABOUT', exact: true });
  await about.waitFor({ timeout: 15_000 });
  await page.waitForFunction(() => document.querySelector('.page--work.enter-in') && document.querySelector('canvas'));
  await page.waitForTimeout(1800);
  await screenshot('work.png');
  await screenshot('work-header.png', '.app-header');

  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', event => {
    if (frames.length < 300 && Number.isFinite(event.metadata.timestamp)) {
      frames.push({ time: event.metadata.timestamp * 1000, jpeg: Buffer.from(event.data, 'base64') });
    }
    void cdp.send('Page.screencastFrameAck', { sessionId: event.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', {
    format: 'jpeg', quality: 94, maxWidth: viewport.width, maxHeight: viewport.height,
  });
  await about.click();
  await page.waitForURL(origin + '/about');
  await page.waitForFunction(() => window.fusionPlateSamples?.artwork, undefined, { timeout: 10_000 });
  await page.waitForTimeout(1650);
  await cdp.send('Page.stopScreencast');
  await screenshot('about.png');
  await screenshot('about-header.png', '.app-header');
  await screenshot('about-copy.png', '.page--about');

  for (const [key, filename] of [['base', 'base.png'], ['artwork', 'about-art.png']]) {
    const sample = await page.evaluate(sourcePng, { key });
    if (!sample) throw new Error(`The public transition did not expose the ${key} pass.`);
    await save(directory, filename, Buffer.from(sample, 'base64'));
  }
  const times = await page.evaluate(() => ({
    start: window.fusionPlateSamples.start,
    firstReveal: window.fusionPlateSamples.firstReveal,
  }));
  const exit = await saveExit(directory, frames, times);
  const copy = await page.evaluate(collectCopyUnits, copySelectors);
  const motionAtlas = await saveMotion(directory, page);
  const metadata = { ...viewport, ...(exit || {}), ...copy, ...(motionAtlas ? { motionAtlas } : {}) };
  await save(directory, 'metadata.json', JSON.stringify(metadata, null, 2));
  await page.close();
  console.log(`Four ${viewport.width}×${viewport.height} PNGs at ${directory}`);
  if (exit) console.log(`Work exit from the click to the first About pass: ${exit.exitMilliseconds}ms`);
  if (motionAtlas) console.log(`Captured ${motionAtlas.progress.length} paired source textures.`);
}

const mode = process.argv[2] ?? 'all';
if (!['all', 'desktop', 'mobile'].includes(mode)) throw new Error('Use desktop, mobile, or all.');
const browser = await chromium.launch({ executablePath: chromium.executablePath() });
try {
  if (mode !== 'mobile') await capture(browser, desktop, output);
  if (mode !== 'desktop') await capture(browser, mobile, join(output, 'mobile'));
} finally {
  await browser.close();
}
