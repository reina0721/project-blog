export const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);
export const add = (a, b) => a.map((x, i) => x + b[i]);
const sub = (a, b) => a.map((x, i) => x - b[i]);
export const mul = (a, scale) => a.map(x => x * scale);
export const unit = a => mul(a, 1 / (Math.hypot(...a) || 1));
export const cross = ([a,b,c], [x,y,z]) => [b*z-c*y, c*x-a*z, a*y-b*x];
const mix = (a, b, t) => add(mul(a, 1 - t), mul(b, t));

function planes(count) {
  if (count === 4) return [[1,1,1],[-1,-1,1],[-1,1,-1],[1,-1,-1]].map(unit);
  if (count >= 6 && count <= 14) {
    const cube = [[0,0,1],[1,0,0],[0,0,-1],[-1,0,0],[0,1,0],[0,-1,0]];
    const corners = [[-1,-1,-1],[1,1,1],[-1,1,-1],[1,-1,1],[-1,1,1],[1,-1,-1],[-1,-1,1],[1,1,-1]];
    return cube.concat(corners.slice(0, count - 6).map(unit));
  }
  if (count < 4) throw new Error('A closed solid needs at least four face templates.');
  const sides = Array.from({ length: count - 2 }, (_, i) => {
    const angle = i * Math.PI * 2 / (count - 2);
    return [Math.sin(angle), 0, Math.cos(angle)];
  });
  return sides.concat([[0,1,0],[0,-1,0]]);
}

function implicitFaces(keys) {
  return planes(keys.length).map((n, i) => ({
    key: keys[i], n, d: keys.length >= 7 && keys.length <= 14 && i >= 6 ? 2.24 / Math.sqrt(3) : 1
  }));
}

/** Recover 3D geometry, physical area, and the true shared edges from its support planes. */
export function buildSolid(layout) {
  const supports = Array.isArray(layout) ? implicitFaces(layout) : layout.faces;
  const faces = supports.map((support, ordinal) => ({
    ordinal, ...support, verts: [], neighbors: new Map()
  }));
  if (faces.length < 4 || faces.some(f => !(f.d > 0))) throw new RangeError('A closed solid needs four or more valid supports.');
  const vertices = [];
  for (let i = 0; i < faces.length; i++) for (let j = i + 1; j < faces.length; j++) {
    for (let k = j + 1; k < faces.length; k++) {
      const [a,b,c] = [faces[i],faces[j],faces[k]];
      const det = dot(a.n, cross(b.n, c.n));
      if (Math.abs(det) < 1e-7) continue;
      const p = mul(add(add(mul(cross(b.n,c.n), a.d), mul(cross(c.n,a.n), b.d)), mul(cross(a.n,b.n), c.d)), 1 / det);
      if (faces.some(f => dot(f.n,p) > f.d + 1e-6) || vertices.some(v => Math.hypot(...sub(v,p)) < 1e-6)) continue;
      vertices.push(p);
    }
  }
  const edges = new Map();
  const vertexId = new Map(vertices.map((p,i) => [p,i]));
  for (const f of faces) {
    f.verts = vertices.filter(p => Math.abs(dot(f.n, p) - f.d) < 1e-5);
    if (f.verts.length < 3) throw new RangeError('Support has no physical face: ' + f.key);
    f.center = mul(f.verts.reduce(add, [0,0,0]), 1 / f.verts.length);
    const pageUp = Math.abs(f.n[1]) > .95 ? [0,0,-Math.sign(f.n[1])] : [0,1,0];
    f.u = f.uv?.u ?? unit(cross(pageUp,f.n));
    f.v = f.uv?.v ?? unit(cross(f.u,f.n));
    const xs = f.verts.map(p => dot(p,f.u)), ys = f.verts.map(p => dot(p,f.v));
    const minU = Math.min(...xs), maxU = Math.max(...xs);
    const minV = Math.min(...ys), maxV = Math.max(...ys);
    if (!(f.uv?.uw > 0 && f.uv?.vh > 0)) {
      f.uv = { u: f.u, v: f.v, u0: minU, v0: minV, uw: maxU - minU, vh: maxV - minV };
    }
    // If a face regains surface after deletion, extend the atlas tile around the
    // original artwork. The old ink never needs to stretch or leave a hole.
    f.u0 = minU < f.uv.u0 - 1e-7 ? minU : f.uv.u0;
    f.v0 = minV < f.uv.v0 - 1e-7 ? minV : f.uv.v0;
    const inkMaxU = f.uv.u0 + f.uv.uw, inkMaxV = f.uv.v0 + f.uv.vh;
    f.uw = f.u0 !== f.uv.u0 || maxU > inkMaxU + 1e-7 ? Math.max(maxU, inkMaxU) - f.u0 : f.uv.uw;
    f.vh = f.v0 !== f.uv.v0 || maxV > inkMaxV + 1e-7 ? Math.max(maxV, inkMaxV) - f.v0 : f.uv.vh;
    f.inkBox = {
      x: (f.uv.u0 - f.u0) / f.uw, y: (f.uv.v0 - f.v0) / f.vh,
      width: f.uv.uw / f.uw, height: f.uv.vh / f.vh
    };
    const uv = p => [(dot(p,f.u) - f.u0) / f.uw, (dot(p,f.v) - f.v0) / f.vh];
    const [cx, cy] = uv(f.center);
    const ring = f.verts.map(p => ({p, point: uv(p)})).sort((a,b) =>
      Math.atan2(a.point[1]-cy,a.point[0]-cx) - Math.atan2(b.point[1]-cy,b.point[0]-cx)
    );
    f.polygon = ring.map(vertex => vertex.point);
    let area = 0;
    ring.forEach(({p, point: [x,y]}, i) => {
      const next = ring[(i+1)%ring.length];
      area += x * next.point[1] - y * next.point[0];
      const ids = [vertexId.get(p), vertexId.get(next.p)].sort((a,b) => a-b);
      const key = ids.join(',');
      if (!edges.has(key)) edges.set(key, []);
      edges.get(key).push(f);
    });
    f.area = Math.abs(area) * f.uw * f.vh / 2;
    if (!(f.area > 1e-8)) throw new RangeError('Degenerate physical face: ' + f.key);
  }
  if ([...edges.values()].some(incident => incident.length !== 2)) throw new RangeError('Support planes do not close the solid.');
  faces.forEach((a, i) => faces.slice(i + 1).forEach(b => {
    const shared = a.verts.filter(v => b.verts.includes(v));
    if (shared.length < 2) return;
    const [first, last] = shared.reduce((best, p) => {
      for (const q of shared) {
        if (Math.hypot(...sub(p,q)) > Math.hypot(...sub(...best))) best = [p,q];
      }
      return best;
    }, [shared[0],shared[1]]);
    const midpoint = mix(first, last, .5);
    a.neighbors.set(b, midpoint);
    b.neighbors.set(a, midpoint);
  }));
  return faces;
}

function quaternion(right, up, forward) {
  const m = [right, up, forward];
  const trace = right[0] + up[1] + forward[2];
  if (trace > 0) {
    const s = Math.sqrt(1 + trace) * 2;
    return [(up[2]-forward[1])/s, (forward[0]-right[2])/s, (right[1]-up[0])/s, s/4];
  }
  let i = 0;
  if (m[1][1] > m[0][0]) i = 1;
  if (m[2][2] > m[i][i]) i = 2;
  const j = (i+1)%3, k = (i+2)%3;
  const s = 2 * Math.sqrt(1 + m[i][i] - m[j][j] - m[k][k]);
  const q = [0,0,0, (m[j][k]-m[k][j])/s];
  q[i] = s/4; q[j] = (m[i][j]+m[j][i])/s; q[k] = (m[i][k]+m[k][i])/s;
  return q;
}

function rotate(q, v) {
  const axis = q.slice(0,3);
  const swing = mul(cross(axis,v), 2);
  return add(v, add(mul(swing,q[3]),cross(axis,swing)));
}

function sight(eye, aim, up, roll = 0) {
  const forward = unit(sub(aim,eye));
  if (Math.abs(dot(up,forward)) > .999) {
    up = Math.abs(forward[1]) > .9 ? [1,0,0] : [0,1,0];
  }
  const right = unit(cross(up,forward));
  const upright = cross(forward,right);
  const rolled = add(mul(right,Math.cos(roll)), mul(upright,Math.sin(roll)));
  return { eye, q: quaternion(rolled,cross(forward,rolled),forward) };
}

export function rest(face, index) {
  if (face.stop) return face.stop;
  const little = face.verts.length === 3;
  const hand = index % 2 ? -1 : 1;
  const eye = add(mul(face.n,little ? .67 : -.32), add(mul(face.u,little ? 0 : .35 * hand),mul(face.v,little ? 0 : .27)));
  const aim = add(face.center, add(mul(face.u,little ? 0 : .11 * hand),mul(face.v,little ? 0 : -.09)));
  return sight(eye,aim,mul(face.v,-1), hand * (little ? .015 : .07));
}

export function camera(pose) {
  return { eye: pose.eye, right: rotate(pose.q,[1,0,0]), up: rotate(pose.q,[0,1,0]), forward: rotate(pose.q,[0,0,1]) };
}

function safeEye(faces, eye, margin = .08) {
  let scale = 1;
  for (const face of faces) {
    const outward = dot(eye,face.n);
    if (outward > face.d - margin) scale = Math.min(scale, (face.d - margin) / outward);
  }
  return scale === 1 ? eye : mul(eye,scale);
}

export function fittedRest(face, index, faces) {
  const hand = index % 2 ? -1 : 1;
  const plainDepth = Math.min(face.uw, face.vh, Math.sqrt(face.area));
  const depth = Math.min(1.32, Math.max(.21, plainDepth * .86));
  const shift = add(mul(face.u, Math.min(.19, face.uw * .13) * hand),
    mul(face.v, Math.min(.15, face.vh * .12)));
  const eye = safeEye(faces, add(add(face.center,shift), mul(face.n,-depth)));
  return sight(eye,face.center,mul(face.v,-1),hand * .045);
}

// Carry old print-up with its face through the shortest proper rotation.
export function transport(vector, from, to) {
  const cosine = Math.max(-1, Math.min(1, dot(from,to)));
  if (cosine > 1 - 1e-10) return vector;
  if (cosine < -1 + 1e-7) {
    const side = Math.abs(from[1]) > .9 ? [1,0,0] : [0,1,0];
    const axis = unit(cross(from,side));
    return sub(mul(axis,2 * dot(axis,vector)),vector);
  }
  const axis = cross(from,to);
  const swing = cross(axis,vector);
  return add(vector,add(swing,mul(cross(axis,swing),1 / (1 + cosine))));
}

export function migratePose(previousFaces, nextFaces, pose) {
  const old = lookingAt(previousFaces,pose);
  const face = nextFaces.find(f => f.key === old.key) ??
    nextFaces.reduce((best,f) => dot(f.n,old.n) > dot(best.n,old.n) ? f : best);
  const view = camera(pose);
  const sameInk = dot(old.u,face.u) > 1 - 1e-7 && ['u0','v0','uw','vh'].every(key =>
    Math.abs(old.uv[key] - face.uv[key]) < 1e-7);
  if (sameInk && Math.abs(old.d - face.d) < 1e-7 && dot(old.n,face.n) > 1 - 1e-7 &&
      safeEye(nextFaces,pose.eye) === pose.eye && lookingAt(nextFaces,pose) === face) return pose;

  const map = vector => add(add(mul(face.u,dot(vector,old.u)),mul(face.v,dot(vector,old.v))),
    mul(face.n,dot(vector,old.n)));
  const eye = safeEye(nextFaces, add(face.center,map(sub(pose.eye,old.center))));
  const at = (old.d - dot(old.n,pose.eye)) / dot(old.n,view.forward);
  const pin = add(pose.eye,mul(view.forward,at));
  const [x,y] = [(dot(pin,old.u)-old.uv.u0)/old.uv.uw,(dot(pin,old.v)-old.uv.v0)/old.uv.vh];
  const aim = add(mul(face.n,face.d),add(mul(face.u,face.uv.u0 + x * face.uv.uw),
    mul(face.v,face.uv.v0 + y * face.uv.vh)));
  const visible = Number.isFinite(x) && Number.isFinite(y) && nextFaces.every(f => dot(f.n,aim) < f.d + 1e-6);
  return sight(eye,visible ? aim : face.center,map(view.up));
}

export function lookingAt(faces, pose) {
  const dir = rotate(pose.q, [0,0,1]);
  let hit = faces[0], distance = Infinity;
  for (const f of faces) {
    const t = (f.d - dot(pose.eye, f.n)) / dot(dir, f.n);
    if (t > 0 && t < distance) { hit = f; distance = t; }
  }
  return hit;
}

function facePath(a, b) {
  const queue = [[a]];
  const seen = new Set([a]);
  for (const path of queue) {
    const last = path.at(-1);
    if (last === b) return path;
    for (const face of last.neighbors.keys()) if (!seen.has(face)) {
      seen.add(face); queue.push([...path, face]);
    }
  }
  throw new Error('Faces must belong to one connected solid.');
}

export function itinerary(faces, start, destination) {
  const path = facePath(lookingAt(faces,start), destination);
  const poses = [start];
  for (let i = 1; i < path.length; i++) {
    const previous = poses.at(-1), next = rest(path[i],faces.indexOf(path[i]));
    const seam = path[i-1].neighbors.get(path[i]);
    const eye = add(mix(previous.eye,next.eye,.5),mul(unit(seam),.09));
    const q = dot(previous.q,next.q) < 0 ? mul(next.q,-1) : next.q;
    const up = rotate(unit(mix(previous.q,q,.5)),[0,1,0]);
    poses.push(sight(eye,seam,up),next);
  }
  if (poses.length === 1) poses.push(rest(destination,faces.indexOf(destination)));
  for (let i = 1; i < poses.length; i++) {
    if (dot(poses[i-1].q,poses[i].q) < 0) poses[i] = { ...poses[i], q: mul(poses[i].q,-1) };
  }
  Object.defineProperty(poses, 'solid', { value: faces });
  return poses;
}

// A sign-aligned quaternion spline passes through each shared-edge view without
// stopping at the seam. A new navigation can begin at any interpolated pose.
export function sample(poses, t) {
  const at = Math.min(poses.length - 1, Math.max(0,t) * (poses.length - 1));
  const i = Math.min(poses.length - 2, Math.floor(at)), u = at - i;
  const [a,b,c,d] = [-1,0,1,2].map(k => poses[Math.min(poses.length-1, Math.max(0,i+k))]);
  function cubic(key) {
    return b[key].map((v,j) => {
      const p = a[key][j], n = c[key][j], f = d[key][j];
      return v + .5*u*((n-p)+u*((2*p-5*v+4*n-f)+u*(3*v-3*n+f-p)));
    });
  }
  const eye = cubic('eye');
  return { eye: poses.solid ? safeEye(poses.solid,eye) : eye, q: unit(cubic('q')) };
}
