const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const mix = (from, to, progress) => from + (to - from) * progress;
const clampProgress = progress => clamp(progress, 0, 1);
function smoothstep(low, high, value) {
  const x = clamp((value - low) / (high - low), 0, 1);
  return x * x * (3 - 2 * x);
}

function mod289(value) {
  return value - Math.floor(value / 289) * 289;
}

function permute(value) {
  return mod289(value * (34 * value + 1));
}

function cornerGradient(x, y, offsetX, offsetY) {
  const key = permute(permute(mod289(x)) + mod289(y)) / 41;
  let horizontal = 2 * (key - Math.floor(key)) - 1;
  const vertical = Math.abs(horizontal) - .5;
  horizontal -= Math.floor(horizontal + .5);
  const normalizer = 1.79284291400159 - .85373472095314 * (horizontal ** 2 + vertical ** 2);
  return normalizer * (offsetX * horizontal + offsetY * vertical);
}

function coherentNoise(x, y) {
  const cellX = Math.floor(x);
  const cellY = Math.floor(y);
  const u = x - cellX;
  const v = y - cellY;
  const ease = t => t ** 3 * (t * (6 * t - 15) + 10);
  const lower = mix(cornerGradient(cellX, cellY, u, v),
    cornerGradient(cellX + 1, cellY, u - 1, v), ease(u));
  const upper = mix(cornerGradient(cellX, cellY + 1, u, v - 1),
    cornerGradient(cellX + 1, cellY + 1, u - 1, v - 1), ease(u));
  return 2.3 * mix(lower, upper, ease(v));
}

function rotate(x, y, radians, center) {
  const horizontal = x - center;
  const vertical = y - center;
  const sin = Math.sin(radians);
  const cos = Math.cos(radians);
  return [
    center + cos * horizontal + sin * vertical,
    center - sin * horizontal + cos * vertical,
  ];
}

function coordinates(u, v, aspect, time) {
  const screenX = .5 + (u - .5) * Math.min(1, aspect);
  const screenY = .5 + (v - .5) / Math.max(1, aspect);
  const distance = Math.hypot(u - .5, v - .5);
  const lead = distance < .5 ? 2 * distance ** 2 : 1 - 2 * (1 - distance) ** 2;
  const [noiseX, noiseY] = rotate(screenX, screenY, lead * (aspect > 1 ? 7 : 4), .5);
  const noise = coherentNoise(3 * noiseX + time / 1000, 3 * noiseY + time / 1000);
  const [warpedX, warpedY] = rotate(screenX, screenY, noise, noise);
  const [sampleX, sampleY] = rotate(u, v, noise * .5, .5);
  const zoom = 1 + noise;
  return [screenX, screenY, warpedX, warpedY, .5 + (sampleX - .5) / zoom, .5 + (sampleY - .5) / zoom];
}

// WebGL coordinates are measured from the lower left. The public animation
// retains its initial noise phase, so the optional time defaults to zero.
export function sampleWorkField(u, v, { progress = 0, aspect = 1, time = 0 } = {}) {
  const reveal = clampProgress(progress);
  if (reveal === 1) return { u, v, coverage: 1 };
  const [screenX, screenY, warpedX, warpedY, sampleX, sampleY] = coordinates(u, v, aspect, time);
  const zoom = 1.13 - .13 * reveal;
  const distance = Math.hypot(mix(warpedX, screenX, reveal) - .5, mix(warpedY, screenY, reveal) - .5);
  return {
    u: .5 + (mix(sampleX, u, reveal) - .5) / zoom,
    v: .5 + (mix(sampleY, v, reveal) - .5) / zoom,
    coverage: +(reveal > 0 && distance <= .7 * reveal),
  };
}

function curlProfile(progress) {
  return {
    progress,
    seed: smoothstep(.015, .16, progress),
    reach: .7 * progress + .055 * smoothstep(.87, 1, progress),
    energy: smoothstep(.012, .11, progress) * (1 - smoothstep(.85, .99, progress)),
  };
}

function curlDistance(x, y, warpedX, warpedY, {progress, seed, reach}) {
  const center = Math.hypot(x - .5, y - .5);
  const folded = Math.hypot(mix(warpedX, x, progress) - .5, mix(warpedY, y, progress) - .5);
  return Math.min(mix(center, folded, seed) - reach, center - .16 * progress);
}

function crestOpacity(distance, bend, energy, centerDistance) {
  const width = .033 + .037 * smoothstep(.035, .40, bend);
  return .9 * energy * smoothstep(-width, -.005, distance) * (1 - smoothstep(.001, .035, distance))
    * smoothstep(0, .035, centerDistance);
}

export function sampleCenterField(u, v, {progress = 0, aspect = 1} = {}) {
  if (progress <= 0) return {paper: 1, crest: 0};
  if (progress >= 1) return {paper: 0, crest: 0};
  const [x, y, warpedX, warpedY] = coordinates(u, v, aspect, 0);
  const profile = curlProfile(progress);
  const distance = curlDistance(x, y, warpedX, warpedY, profile);
  return {
    paper: smoothstep(-.002, .002, distance),
    crest: crestOpacity(distance, Math.hypot(warpedX - x, warpedY - y), profile.energy, Math.hypot(x - .5, y - .5)),
  };
}

const vertexSource = `
attribute vec2 vertex;
varying vec2 viewportUV;

void main() {
  viewportUV = (vertex + 1.0) * 0.5;
  gl_Position = vec4(vertex, 0.0, 1.0);
}`;

const curlSource = `
vec2 gradient(vec2 cell) {
  vec2 key = mod(cell, 289.0);
  float prior = mod(key.x * (34.0 * key.x + 1.0), 289.0) + key.y;
  float index = mod(prior * (34.0 * prior + 1.0), 289.0);
  float x = 2.0 * fract(index / 41.0) - 1.0;
  vec2 direction = vec2(x - floor(x + 0.5), abs(x) - 0.5);
  return direction * (1.79284291400159 - 0.85373472095314 * dot(direction, direction));
}

float latticeNoise(vec2 point) {
  vec2 cell = floor(point);
  vec2 offset = fract(point);
  vec2 dx = vec2(1.0, 0.0);
  vec2 dy = vec2(0.0, 1.0);
  float a = dot(gradient(cell), offset);
  float b = dot(gradient(cell + dx), offset - dx);
  float c = dot(gradient(cell + dy), offset - dy);
  float d = dot(gradient(cell + 1.0), offset - 1.0);
  vec2 smoothOffset = offset * offset * offset * (offset * (offset * 6.0 - 15.0) + 10.0);
  return 2.3 * mix(mix(a, b, smoothOffset.x), mix(c, d, smoothOffset.x), smoothOffset.y);
}

vec2 rotateAround(vec2 point, float radians, float center) {
  vec2 offset = point - center;
  vec2 axis = vec2(cos(radians), sin(radians));
  return center + vec2(dot(offset, axis), dot(offset, vec2(-axis.y, axis.x)));
}`;

const centerFragmentSource = `
precision highp float;
varying vec2 viewportUV;
uniform sampler2D paper;
uniform float progress;
uniform float aspect;
uniform vec3 crestInk;
${curlSource}

void main() {
  if (progress >= 1.0) {
    gl_FragColor = vec4(0.0);
    return;
  }
  if (progress <= 0.0) {
    gl_FragColor = texture2D(paper, viewportUV);
    return;
  }

  vec2 centered = viewportUV - 0.5;
  vec2 screen = 0.5 + centered * vec2(min(aspect, 1.0), 1.0 / max(aspect, 1.0));
  float radius = length(centered);
  float arc = radius < 0.5 ? 2.0 * radius * radius : 1.0 - 2.0 * (1.0-radius) * (1.0-radius);
  float bend = latticeNoise(rotateAround(screen, arc * (aspect > 1.0 ? 7.0 : 4.0), 0.5) * 3.0);
  vec2 warped = rotateAround(screen, bend, bend);
  float centerDistance = length(screen - 0.5);
  float foldedDistance = length(mix(warped, screen, progress) - 0.5);
  float reach = 0.7 * progress + 0.055 * smoothstep(0.87, 1.0, progress);
  float distance = min(mix(centerDistance, foldedDistance, smoothstep(0.015, 0.16, progress)) - reach,
    centerDistance - 0.16 * progress);
  float warpDepth = smoothstep(0.035, 0.40, length(warped - screen));
  float width = mix(0.033, 0.070, warpDepth);
  float energy = smoothstep(0.012, 0.11, progress) * (1.0 - smoothstep(0.85, 0.99, progress));
  float crest = 0.9 * energy * smoothstep(-width, -0.005, distance)
    * (1.0 - smoothstep(0.001, 0.035, distance)) * smoothstep(0.0, 0.035, centerDistance);
  float paperCoverage = smoothstep(-0.002, 0.002, distance);
  vec4 scene = paperCoverage > 0.0 ? texture2D(paper, viewportUV) : vec4(0.0);
  vec3 paint = vec3(0.0);
  if (crest > 0.0) {
    vec2 folded = 0.5 + (rotateAround(viewportUV, bend * 0.5, 0.5) - 0.5) / (1.0 + bend);
    vec2 sampling = 0.5 + (mix(folded, viewportUV, progress) - 0.5) / (1.13 - 0.13 * progress);
    paint = texture2D(paper, sampling).rgb;
    float luma = dot(paint, vec3(0.2126, 0.7152, 0.0722));
    paint = mix(paint, crestInk, mix(0.18, 0.24, warpDepth) * smoothstep(0.65, 0.97, luma));
  }
  float paperAlpha = (1.0 - crest) * paperCoverage * scene.a;
  float alpha = crest + paperAlpha;
  gl_FragColor = vec4((paint * crest + scene.rgb * paperAlpha) / max(alpha, 0.0001), alpha);
}`;

const fragmentSource = `
precision highp float;
varying vec2 viewportUV;
uniform sampler2D paper;
uniform sampler2D followingPaper;
uniform float motionBlend;
uniform float progress;
uniform float retreat;
uniform float aspect;
uniform float phase;
uniform vec4 paperInk;
${curlSource}

vec4 samplePaper(vec2 point) {
  vec4 current = texture2D(paper, point);
  return motionBlend > 0.0 ? mix(current, texture2D(followingPaper, point), motionBlend) : current;
}

void main() {
  if (progress <= 0.0 || retreat >= 1.0) {
    gl_FragColor = vec4(0.0);
    return;
  }
  if (progress >= 1.0 && retreat <= 0.0 && paperInk.a == 0.0) {
    gl_FragColor = samplePaper(viewportUV);
    return;
  }

  vec2 centered = viewportUV - 0.5;
  vec2 screen = 0.5 + centered * vec2(min(aspect, 1.0), 1.0 / max(aspect, 1.0));
  float radius = length(centered);
  float arc = radius < 0.5 ? 2.0 * radius * radius : 1.0 - 2.0 * (1.0-radius) * (1.0-radius);
  float bend = latticeNoise(rotateAround(screen, arc * (aspect > 1.0 ? 7.0 : 4.0), 0.5) * 3.0 + phase);
  // The back edge follows the front through the same field. The paper
  // between them stays opaque and its texture stays settled on the way out.
  float edgeProgress = retreat > 0.0 ? retreat : progress;
  vec2 front = mix(rotateAround(screen, bend, bend), screen, edgeProgress);
  float border = length(front - 0.5);
  float outside = step(0.7 * edgeProgress, border);
  float visible = retreat > 0.0 ? outside : (progress >= 1.0 ? 1.0 : 1.0 - outside);
  vec2 folded = 0.5 + (rotateAround(viewportUV, bend * 0.5, 0.5) - 0.5) / (1.0 + bend);
  vec2 sampling = 0.5 + (mix(folded, viewportUV, progress) - 0.5) / (1.13 - 0.13 * progress);
  vec4 color = samplePaper(progress >= 1.0 ? viewportUV : sampling);
  float luma = dot(color.rgb, vec3(0.2126, 0.7152, 0.0722));
  color.rgb = mix(color.rgb, paperInk.rgb, paperInk.a * smoothstep(0.65, 0.97, luma));
  gl_FragColor = vec4(color.rgb, color.a * visible);
}`;

function shader(gl, type, source) {
  const result = gl.createShader(type);
  gl.shaderSource(result, source);
  gl.compileShader(result);
  if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) {
    const error = gl.getShaderInfoLog(result);
    gl.deleteShader(result);
    throw new Error(error);
  }
  return result;
}

function webglField(gl, image, options) {
  const {centerReveal, ink = [.15, .31, .40]} = options;
  const program = gl.createProgram();
  const v = shader(gl, gl.VERTEX_SHADER, vertexSource);
  const f = shader(gl, gl.FRAGMENT_SHADER, centerReveal ? centerFragmentSource : fragmentSource);
  gl.attachShader(program, v);
  gl.attachShader(program, f);
  gl.linkProgram(program);
  gl.deleteShader(v);
  gl.deleteShader(f);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(log);
  }
  gl.useProgram(program);

  const vertices = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'vertex');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const textures = [gl.createTexture()];
  if (!centerReveal) textures.push(gl.createTexture());
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  textures.forEach((texture,index) => {
    gl.activeTexture(gl.TEXTURE0+index);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    // All statically used sampler units must be complete on WebGL 1.
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
  });
  gl.uniform1i(gl.getUniformLocation(program,'paper'),0);
  gl.uniform1i(gl.getUniformLocation(program,'followingPaper'),1);
  function upload(source, index) {
    gl.activeTexture(gl.TEXTURE0+index);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }
  let hasNext = false;
  function updateSource(source,next) {
    upload(source,0);
    hasNext = !centerReveal && Boolean(next);
    if (hasNext) upload(next,1);
  }
  updateSource(image);
  if (centerReveal) {
    gl.uniform3fv(gl.getUniformLocation(program, 'crestInk'), ink);
  }

  const progress = gl.getUniformLocation(program, 'progress');
  const retreat = gl.getUniformLocation(program, 'retreat');
  const aspect = gl.getUniformLocation(program, 'aspect');
  const phase = gl.getUniformLocation(program, 'phase');
  const blend = gl.getUniformLocation(program,'motionBlend');
  const paperInk = gl.getUniformLocation(program, 'paperInk');
  return {
    updateSource,
    draw(value, time = 0, motionBlend = 0, tint, trailingProgress = 0) {
      const width = gl.drawingBufferWidth;
      const height = gl.drawingBufferHeight;
      gl.viewport(0, 0, width, height);
      gl.uniform1f(progress, clampProgress(value));
      gl.uniform1f(retreat, clampProgress(trailingProgress));
      gl.uniform1f(aspect, width / height);
      gl.uniform1f(phase, time / 1000);
      gl.uniform1f(blend,hasNext ? clampProgress(motionBlend) : 0);
      if (tint) gl.uniform4f(paperInk, ...tint.ink, tint.wash);
      else gl.uniform4f(paperInk, 0, 0, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      textures.forEach(texture => gl.deleteTexture(texture));
      gl.deleteBuffer(vertices);
      gl.deleteProgram(program);
    },
  };
}

function rasterField(canvas, image) {
  const context = canvas.getContext('2d');
  const buffer = canvas.ownerDocument.createElement('canvas');
  const scale = Math.min(1, 400 / Math.max(canvas.width, canvas.height));
  const width = Math.max(1, Math.round(canvas.width * scale));
  const height = Math.max(1, Math.round(canvas.height * scale));
  buffer.width = width;
  buffer.height = height;
  const layer = buffer.getContext('2d', { willReadFrequently: true });
  const frame = layer.createImageData(width, height);
  const vectors = new Float32Array(width * height * 6);
  let previousTime, source, following, currentImage, nextImage;
  function readSource(bitmap) {
    layer.clearRect(0, 0, width, height);
    layer.drawImage(bitmap, 0, 0, width, height);
    return layer.getImageData(0, 0, width, height).data;
  }
  function updateSource(current,next) {
    currentImage = current;
    nextImage = next;
    source = readSource(current);
    following = next ? readSource(next) : source;
  }
  updateSource(image);
  return {
    updateSource,
    draw(value, time = 0, motionBlend = 0, tint, trailingProgress = 0) {
      const progress = clampProgress(value);
      const retreat = clampProgress(trailingProgress);
      const blend = nextImage ? clampProgress(motionBlend) : 0;
      context.clearRect(0, 0, canvas.width, canvas.height);
      if (!progress || retreat === 1) return;
      if (progress === 1 && !retreat && !tint?.wash) {
        context.drawImage(currentImage, 0, 0, canvas.width, canvas.height);
        if (blend) {
          context.globalAlpha = blend;
          context.drawImage(nextImage, 0, 0, canvas.width, canvas.height);
          context.globalAlpha = 1;
        }
        return;
      }
      if (time !== previousTime) {
        previousTime = time;
        for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
          vectors.set(coordinates((x + .5) / width, 1 - (y + .5) / height, width / height, time), (y * width + x) * 6);
        }
      }
      const pixels = frame.data;
      pixels.fill(0);
      const zoom = 1.13 - .13 * progress;
      const edgeProgress = retreat || progress;
      const limit = .7 * edgeProgress;
      const edge = .75 / Math.max(width, height);
      const { ink, wash = 0 } = tint ?? {};
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const at = (y * width + x) * 6;
        const maskX = mix(vectors[at + 2], vectors[at], edgeProgress) - .5;
        const maskY = mix(vectors[at + 3], vectors[at + 1], edgeProgress) - .5;
        const distance = Math.hypot(maskX, maskY);
        const feather = clamp((limit + edge - distance) / (edge * 2), 0, 1);
        const inside = feather ** 2 * (3 - 2 * feather);
        const alpha = retreat ? 1 - inside : progress === 1 ? 1 : inside;
        if (!alpha) continue;
        const u = .5 + (mix(vectors[at + 4], (x + .5) / width, progress) - .5) / zoom;
        const v = .5 + (mix(vectors[at + 5], 1 - (y + .5) / height, progress) - .5) / zoom;
        const fromX = clamp(Math.floor(u * width), 0, width - 1);
        const fromY = clamp(Math.floor((1 - v) * height), 0, height - 1);
        const input = (fromY * width + fromX) * 4;
        const output = (y * width + x) * 4;
        pixels[output] = mix(source[input],following[input],blend);
        pixels[output + 1] = mix(source[input + 1],following[input + 1],blend);
        pixels[output + 2] = mix(source[input + 2],following[input + 2],blend);
        pixels[output + 3] = mix(source[input + 3],following[input + 3],blend) * alpha;
        if (wash) {
          const luma = (.2126 * pixels[output] + .7152 * pixels[output + 1] + .0722 * pixels[output + 2]) / 255;
          const t = clamp((luma - .65) / .32, 0, 1);
          const coverage = wash * t * t * (3 - 2 * t);
          for (let channel = 0; channel < 3; channel++) {
            pixels[output + channel] = mix(pixels[output + channel], 255 * ink[channel], coverage);
          }
        }
      }
      layer.putImageData(frame, 0, 0);
      context.drawImage(buffer, 0, 0, canvas.width, canvas.height);
    },
    dispose() {
      buffer.width = 0;
    },
  };
}

function rasterCenterField(canvas, image, {ink = [.15, .31, .40]}) {
  const context = canvas.getContext('2d');
  const { width, height } = canvas;
  const scale = Math.min(1, 480 / Math.max(width, height));
  const maskWidth = Math.max(1, Math.round(width * scale));
  const maskHeight = Math.max(1, Math.round(height * scale));
  const buffer = canvas.ownerDocument.createElement('canvas');
  buffer.width = maskWidth;
  buffer.height = maskHeight;
  const layer = buffer.getContext('2d', {willReadFrequently:true});
  const eraser = layer.createImageData(maskWidth, maskHeight);
  const crest = layer.createImageData(maskWidth, maskHeight);
  let vectors;
  let paper;

  function prepareField() {
    layer.clearRect(0, 0, maskWidth, maskHeight);
    layer.drawImage(image, 0, 0, maskWidth, maskHeight);
    paper = layer.getImageData(0, 0, maskWidth, maskHeight).data;
    vectors = new Float32Array(maskWidth * maskHeight * 6);
    for (let y = 0; y < maskHeight; y++) for (let x = 0; x < maskWidth; x++) {
      vectors.set(coordinates((x + .5) / maskWidth, 1 - (y + .5) / maskHeight, width / height, 0),
        (y * maskWidth + x) * 6);
    }
  }

  function draw(value) {
    const progress = clampProgress(value);
    context.clearRect(0, 0, width, height);
    if (progress === 1) return;
    context.drawImage(image, 0, 0, width, height);
    if (!progress) return;
    if (!vectors) prepareField();

    // The clean destination paper stays at full resolution. Only the aperture
    // and crest are sampled on the smaller surface.
    const profile = curlProfile(progress);
    const zoom = 1.13 - .13 * progress;
    for (let y = 0; y < maskHeight; y++) for (let x = 0; x < maskWidth; x++) {
      const pixel = y * maskWidth + x;
      const source = pixel * 6;
      const cx = vectors[source], cy = vectors[source + 1];
      const wx = vectors[source + 2], wy = vectors[source + 3];
      const rgba = pixel * 4;
      const distance = curlDistance(cx, cy, wx, wy, profile);
      const bend = Math.hypot(wx - cx, wy - cy);
      const alpha = crestOpacity(distance, bend, profile.energy, Math.hypot(cx - .5, cy - .5));
      eraser.data[rgba + 3] = 255 * (1 - smoothstep(-.002, .002, distance));
      crest.data[rgba + 3] = 255 * alpha;
      if (!alpha) continue;
      const u = .5 + (mix(vectors[source + 4], (x + .5) / maskWidth, progress) - .5) / zoom;
      const v = .5 + (mix(vectors[source + 5], 1 - (y + .5) / maskHeight, progress) - .5) / zoom;
      const px = clamp(Math.floor(u * maskWidth), 0, maskWidth - 1);
      const py = clamp(Math.floor((1 - v) * maskHeight), 0, maskHeight - 1);
      const sample = (py * maskWidth + px) * 4;
      const luma = (.2126 * paper[sample] + .7152 * paper[sample + 1] + .0722 * paper[sample + 2]) / 255;
      const tint = mix(.18, .24, smoothstep(.035, .40, bend)) * smoothstep(.65, .97, luma);
      for (let channel = 0; channel < 3; channel++) {
        crest.data[rgba + channel] = mix(paper[sample + channel], 255 * ink[channel], tint);
      }
    }
    context.save();
    context.globalCompositeOperation = 'destination-out';
    layer.putImageData(eraser, 0, 0);
    context.drawImage(buffer, 0, 0, width, height);
    context.restore();
    layer.putImageData(crest, 0, 0);
    context.drawImage(buffer, 0, 0, width, height);
  }

  return {
    updateSource(source) {
      image = source;
      vectors = undefined;
    },
    draw,
    dispose() { buffer.width = 0; },
  };
}

export function createWorkField(canvas, image, options = {}) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: false });
  if (gl) return webglField(gl, image, options);
  return options.centerReveal ? rasterCenterField(canvas, image, options) : rasterField(canvas, image);
}
