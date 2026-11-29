const GPU_PIXELS = 1_600_000;
const CPU_PIXELS = 180_000;
const MOVING_GPU_PIXELS = 540_000;
const MOVING_SOFTWARE_PIXELS = 120_000;
const MOVING_CPU_PIXELS = 85_000;
const DEFAULT_FOV = 94;
const NEAR = .001;
const FRAME_FRONT = .060;
const FRAME_BACK = .042;
const FRAME_WIDTH = .026;
const FRAME_BEVEL = .004;

const vertexSource = `
attribute vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0., 1.);
}
`;

function fragmentSource(count, withFrame) {
  const frameUniforms = withFrame ? 'uniform bool uFrameInside;' : '';
  const frameVars = withFrame ? `
  float frameFront = 1.e8;
  float frameBack = 1.e8;
  int frontFace = -1;
  vec3 frontNormal = vec3(0.);
  ` : '';
  const collectFrame = withFrame ? `
    if (uFrameInside && denominator > 0.) {
      float entry = (uPlanes[i].w - ${FRAME_FRONT}) * inverse;
      if (entry < frameFront) {
        frameFront = entry;
        frontFace = i;
        frontNormal = uPlanes[i].xyz;
      }
      frameBack = min(frameBack, (uPlanes[i].w - ${FRAME_BACK}) * inverse);
    }
  ` : '';
  const paintFrame = withFrame ? `
  if (frontFace >= 0 && frameFront < nearest) {
    float gapAtFront = 1.e8;
    float sideAt = frameBack;
    vec3 sideNormal = vec3(0.);
    for (int i = 0; i < ${count}; ++i) {
      if (i == frontFace) continue;
      vec3 n = uPlanes[i].xyz;
      float slope = dot(n, ray);
      float gap = uPlanes[i].w - ${FRAME_FRONT} - slope * frameFront;
      gapAtFront = min(gapAtFront, gap);
      if (gap > ${FRAME_WIDTH} && slope > .000001) {
        float edge = frameFront + (gap - ${FRAME_WIDTH}) / slope;
        if (edge < sideAt) {
          sideAt = edge;
          sideNormal = n;
        }
      }
    }
    bool onFront = gapAtFront <= ${FRAME_WIDTH};
    if (onFront || sideAt < min(frameBack, nearest)) {
      vec3 normal = onFront ? frontNormal : sideNormal;
      float light = .5 - .5 * dot(normal, vec3(-.45, .85, -.28));
      vec3 steel = mix(vec3(28., 44., 53.), vec3(61., 85., 93.), light);
      float bevel = onFront ? smoothstep(${FRAME_WIDTH - FRAME_BEVEL}, ${FRAME_WIDTH}, gapAtFront) * .82 : .28;
      gl_FragColor = vec4(mix(steel, vec3(122., 148., 154.), bevel) / 255., 1.);
      return;
    }
  }
  ` : '';
  return `
precision highp float;
uniform vec4 uPlanes[${count}];
uniform vec4 uHorizontal[${count}];
uniform vec4 uVertical[${count}];
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uForward;
uniform vec2 uResolution;
uniform float uLensScale;
uniform sampler2D uAtlas;
uniform vec2 uGrid;
uniform vec2 uHalfTexel;
${frameUniforms}
void main() {
  vec2 p = (gl_FragCoord.xy - uResolution * .5) * uLensScale;
  // Inverse stereographic projection. Ray length is immaterial to intersection.
  vec3 ray = 2. * (p.x * uRight + p.y * uUp) + (1. - dot(p, p)) * uForward;
  float nearest = 1.e8;
  vec2 atlasUV = vec2(0.);
  ${frameVars}
  for (int i = 0; i < ${count}; ++i) {
    float denominator = dot(uPlanes[i].xyz, ray);
    if (abs(denominator) < .000001) continue;
    float inverse = 1. / denominator;
    ${collectFrame}
    float depth = uPlanes[i].w * inverse;
    if (depth <= ${NEAR} || depth >= nearest) continue;
    vec4 horizontal = uHorizontal[i];
    vec4 vertical = uVertical[i];
    vec2 uv = vec2(dot(horizontal.xyz, ray), dot(vertical.xyz, ray)) * depth
      + vec2(horizontal.w, vertical.w);
    if (any(lessThan(uv, vec2(-.00001))) || any(greaterThan(uv, vec2(1.00001)))) continue;
    nearest = depth;
    vec2 cell = vec2(mod(float(i), uGrid.x), floor(float(i) / uGrid.x));
    atlasUV = cell / uGrid + mix(uHalfTexel, 1. / uGrid - uHalfTexel, clamp(uv, 0., 1.));
  }
  ${paintFrame}
  gl_FragColor = nearest < 1.e8 ? texture2D(uAtlas, atlasUV) : vec4(0.);
}
`;
}

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
}

function createGpu(surface, count, atlas, columns, rows, withFrame) {
  const gl = surface.getContext('webgl', { alpha: true, antialias: false, depth: false });
  if (!gl || count === 0 || count * 3 + 10 > gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS)) return null;
  const maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  if (atlas.width > maxTexture || atlas.height > maxTexture) return null;
  const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource(count, withFrame));
  const program = vertex && fragment ? gl.createProgram() : null;
  if (program) {
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
  }
  if (vertex) gl.deleteShader(vertex);
  if (fragment) gl.deleteShader(fragment);
  if (!program || !gl.getProgramParameter(program, gl.LINK_STATUS)) {
    if (program) gl.deleteProgram(program);
    return null;
  }

  gl.useProgram(program);
  const uniform = name => gl.getUniformLocation(program, name);
  const position = gl.getAttribLocation(program, 'aPosition');
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const texture = gl.createTexture();
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
  gl.uniform1i(uniform('uAtlas'), 0);
  gl.uniform2f(uniform('uGrid'), columns, rows);
  gl.uniform2f(uniform('uHalfTexel'), .5 / atlas.width, .5 / atlas.height);
  const planesAt = uniform('uPlanes[0]');
  const horizontalAt = uniform('uHorizontal[0]');
  const verticalAt = uniform('uVertical[0]');
  const rightAt = uniform('uRight');
  const upAt = uniform('uUp');
  const forwardAt = uniform('uForward');
  const resolutionAt = uniform('uResolution');
  const scaleAt = uniform('uLensScale');
  const frameAt = uniform('uFrameInside');
  const rendererInfo = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = rendererInfo && gl.getParameter(rendererInfo.UNMASKED_RENDERER_WEBGL);

  return {
    software: /swiftshader|llvmpipe|software|warp/i.test(renderer || ''),
    draw(camera, planes, horizontal, vertical, lensScale, frameInside) {
      gl.viewport(0, 0, surface.width, surface.height);
      gl.uniform2f(resolutionAt, surface.width, surface.height);
      gl.uniform1f(scaleAt, lensScale);
      gl.uniform3fv(rightAt, camera.right);
      gl.uniform3fv(upAt, camera.up);
      gl.uniform3fv(forwardAt, camera.forward);
      gl.uniform4fv(planesAt, planes);
      gl.uniform4fv(horizontalAt, horizontal);
      gl.uniform4fv(verticalAt, vertical);
      if (frameAt) gl.uniform1i(frameAt, Number(frameInside));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      gl.deleteTexture(texture);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}

function dimension(width, height, gpu, moving) {
  const limit = gpu ? 2160 : 780;
  let maximumPixels = gpu ? GPU_PIXELS : CPU_PIXELS;
  if (moving) {
    if (!gpu) maximumPixels = MOVING_CPU_PIXELS;
    else maximumPixels = gpu.software ? MOVING_SOFTWARE_PIXELS : MOVING_GPU_PIXELS;
  }
  const scale = Math.min(
    Math.max(1, Math.min(devicePixelRatio, moving ? 1 : 1.5)),
    limit / Math.max(width, height),
    Math.sqrt(maximumPixels / (width * height)),
  );
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
}

function dotAt(values, offset, x, y, z) {
  return values[offset] * x + values[offset + 1] * y + values[offset + 2] * z;
}

const steelDark = [28, 44, 53];
const steelLit = [61, 85, 93];
const steelEdge = [122, 148, 154];

function framePixel(planes, pixels, dest, dx, dy, dz, frontFace, front, back, surfaceDepth) {
  let gapAtFront = Infinity;
  let sideAt = back;
  let sideFace = -1;
  // Intersect the narrow sidewall while the ray remains between the two shells.
  for (let offset = 0; offset < planes.length; offset += 4) {
    if (offset === frontFace) continue;
    const slope = dotAt(planes, offset, dx, dy, dz);
    const gap = planes[offset + 3] - FRAME_FRONT - slope * front;
    gapAtFront = Math.min(gapAtFront, gap);
    if (gap > FRAME_WIDTH && slope > .000001) {
      const edge = front + (gap - FRAME_WIDTH) / slope;
      if (edge < sideAt) {
        sideAt = edge;
        sideFace = offset;
      }
    }
  }
  const onFront = gapAtFront <= FRAME_WIDTH;
  if (!onFront && sideAt >= Math.min(back, surfaceDepth)) return false;
  const light = .5 - .5 * dotAt(planes, onFront ? frontFace : sideFace, -.45, .85, -.28);
  const edge = Math.max(0, Math.min(1, (gapAtFront - FRAME_WIDTH + FRAME_BEVEL) / FRAME_BEVEL));
  const bevel = onFront ? edge * edge * (3 - 2 * edge) * .82 : .28;
  for (let channel = 0; channel < 3; channel++) {
    const base = steelDark[channel] + (steelLit[channel] - steelDark[channel]) * light;
    pixels[dest + channel] = base + (steelEdge[channel] - base) * bevel;
  }
  pixels[dest + 3] = 255;
  return true;
}

function prepareAtlas(surface, atlas) {
  surface.width = atlas.width;
  surface.height = atlas.height;
  const context = surface.getContext('2d', { willReadFrequently: true });
  context.drawImage(atlas, 0, 0);
  return context.getImageData(0, 0, atlas.width, atlas.height).data;
}

/** The camera basis points right, up and forward. Optional fov is full short-axis degrees. */
export function createLens(canvas, faces, atlas, columns, rows) {
  const planes = new Float32Array(faces.length * 4);
  const horizontal = new Float32Array(planes.length);
  const vertical = new Float32Array(planes.length);
  const planeDistances = faces.map(face => face.d / Math.hypot(...face.n));
  const withFrame = faces.length >= 4 && faces.every(face => face.polygon?.length >= 3);
  faces.forEach((face, i) => {
    const offset = i * 4;
    const normalLength = Math.hypot(...face.n);
    planes.set(face.n.map(value => value / normalLength), offset);
    horizontal.set(face.u.map(value => value / face.uw), offset);
    vertical.set(face.v.map(value => value / face.vh), offset);
  });
  const tileWidth = atlas.width / columns;
  const tileHeight = atlas.height / rows;
  let sourcePixels;
  let frame;
  let lastCamera;
  let moving = false;
  let display = canvas;
  let output;
  let originalVisibility;
  let gpu = createGpu(canvas, faces.length, atlas, columns, rows, withFrame);

  function startCpu() {
    output = canvas.getContext('2d');
    if (output) return;
    // A lost or failed WebGL context locks the original canvas to that mode.
    // Use a temporary display only for this case.
    display = canvas.cloneNode(false);
    display.removeAttribute('id');
    canvas.after(display);
    originalVisibility = canvas.style.visibility;
    canvas.style.visibility = 'hidden';
    output = display.getContext('2d');
  }

  function stopCpu() {
    if (display !== canvas) {
      display.remove();
      canvas.style.visibility = originalVisibility;
      display = canvas;
    }
    output = undefined;
  }

  function resize() {
    const cssWidth = canvas.clientWidth;
    const cssHeight = canvas.clientHeight;
    if (!cssWidth || !cssHeight) return false;
    const [width, height] = dimension(cssWidth, cssHeight, gpu, moving);
    if (display.width === width && display.height === height) return false;
    display.width = width;
    display.height = height;
    frame = undefined;
    return true;
  }

  function drawCpu(camera, optics, frameInside) {
    sourcePixels ??= prepareAtlas(canvas.ownerDocument.createElement('canvas'), atlas);
    const { width, height } = display;
    frame ??= output.createImageData(width, height);
    const pixels = frame.data;
    const [rx, ry, rz] = camera.right;
    const [ux, uy, uz] = camera.up;
    const [fx, fy, fz] = camera.forward;
    pixels.fill(0);
    for (let y = 0; y < height; y++) {
      const py = (height / 2 - y - .5) * optics;
      for (let x = 0; x < width; x++) {
        const px = (x + .5 - width / 2) * optics;
        const axis = 1 - px * px - py * py;
        const dx = 2 * (px * rx + py * ux) + axis * fx;
        const dy = 2 * (px * ry + py * uy) + axis * fy;
        const dz = 2 * (px * rz + py * uz) + axis * fz;
        let nearest = 1e8;
        let source = -1;
        let frameFront = Infinity;
        let frameBack = Infinity;
        let frontFace = -1;
        for (let offset = 0; offset < planes.length; offset += 4) {
          const denominator = dotAt(planes, offset, dx, dy, dz);
          if (Math.abs(denominator) < .000001) continue;
          const inverse = 1 / denominator;
          if (frameInside && denominator > 0) {
            const entry = (planes[offset + 3] - FRAME_FRONT) * inverse;
            if (entry < frameFront) {
              frameFront = entry;
              frontFace = offset;
            }
            frameBack = Math.min(frameBack, (planes[offset + 3] - FRAME_BACK) * inverse);
          }
          const depth = planes[offset + 3] * inverse;
          if (depth <= NEAR || depth >= nearest) continue;
          const u = dotAt(horizontal, offset, dx, dy, dz) * depth + horizontal[offset + 3];
          const v = dotAt(vertical, offset, dx, dy, dz) * depth + vertical[offset + 3];
          if (u < -.00001 || v < -.00001 || u > 1.00001 || v > 1.00001) continue;
          nearest = depth;
          const index = offset / 4;
          const tx = Math.floor((index % columns) * tileWidth + Math.max(0, Math.min(tileWidth - 1, u * tileWidth)));
          const ty = Math.floor(Math.floor(index / columns) * tileHeight + Math.max(0, Math.min(tileHeight - 1, v * tileHeight)));
          source = 4 * (ty * atlas.width + tx);
        }
        const dest = 4 * (y * width + x);
        if (frontFace >= 0 && frameFront < nearest &&
            framePixel(planes, pixels, dest, dx, dy, dz, frontFace, frameFront, frameBack, nearest)) continue;
        if (source < 0) continue;
        pixels[dest] = sourcePixels[source];
        pixels[dest + 1] = sourcePixels[source + 1];
        pixels[dest + 2] = sourcePixels[source + 2];
        pixels[dest + 3] = sourcePixels[source + 3];
      }
    }
    output.putImageData(frame, 0, 0);
  }

  function draw(camera) {
    lastCamera = camera;
    const [x, y, z] = camera.eye;
    let frameInside = withFrame;
    faces.forEach((face, i) => {
      const offset = i * 4;
      const distance = planeDistances[i] - dotAt(planes, offset, x, y, z);
      planes[offset + 3] = distance;
      if (distance <= FRAME_FRONT + NEAR) frameInside = false;
      horizontal[offset + 3] = dotAt(horizontal, offset, x, y, z) - face.u0 / face.uw;
      vertical[offset + 3] = dotAt(vertical, offset, x, y, z) - face.v0 / face.vh;
    });
    const degrees = Math.min(160, Math.max(15, camera.fov || DEFAULT_FOV));
    const optics = 2 * Math.tan(degrees * Math.PI / 720) / Math.min(display.width, display.height);
    if (gpu) {
      gpu.draw(camera, planes, horizontal, vertical, optics, frameInside);
    } else {
      drawCpu(camera, optics, frameInside);
    }
  }

  function redraw() {
    resize();
    if (lastCamera) draw(lastCamera);
  }

  function restore() {
    gpu = createGpu(canvas, faces.length, atlas, columns, rows, withFrame);
    if (gpu) stopCpu();
    redraw();
  }

  function fallback(event) {
    event.preventDefault();
    gpu = null;
    if (!output) startCpu();
    redraw();
  }

  if (!gpu) startCpu();
  canvas.addEventListener('webglcontextlost', fallback);
  canvas.addEventListener('webglcontextrestored', restore);
  resize();
  return {
    draw,
    resize,
    setMoving(value) {
      if (moving === Boolean(value)) return false;
      moving = Boolean(value);
      return resize();
    },
    dispose() {
      canvas.removeEventListener('webglcontextlost', fallback);
      canvas.removeEventListener('webglcontextrestored', restore);
      gpu?.dispose();
      stopCpu();
    },
  };
}
