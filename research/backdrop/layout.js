import { add, buildSolid, cross, dot, fittedRest, lookingAt, mul, rest, transport, unit } from './solid.js';

export const BASE_KEYS = ['home', 'blog', 'archive', 'links', 'about', 'article', 'missing'];
const VERSION = 1;
const EPSILON = 1e-6;
const FORWARD = [0, 0, 1];
const MAIN_INK = new Map([
  ['home', [.098,.323,.846,.586]],
  ['blog', [.092,.20,.535,.687]],
  ['archive', [.275,.248,.619,.559]],
  ['links', [.17,.22,.85,.63]],
  ['about', [.081,.218,.981,.593]],
  ['article', [.064,.148,.374,.670]],
]);
const ROUTE_INK = [.059,.71,.918,.89];
const DYNAMIC_INK = [.08,.195,.927,.638];
const MISSING_INK = [.329,.403,.671,.559];

function record(face, stop, uv = face.uv) {
  const { key, n, d, ordinal } = face;
  return { key, n, d, ordinal, uv, stop };
}

function baseline() {
  const faces = buildSolid(BASE_KEYS);
  return { version: VERSION, mode: 'baseline', nextOrdinal: faces.length,
    faces: faces.map((face, i) => record(face, rest(face,i))) };
}

function validSolid(entries) {
  try {
    return buildSolid({faces: entries});
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return null;
  }
}

function balanced(faces) {
  if (!faces) return false;
  const areas = faces.map(face => face.area).sort((a,b) => a-b);
  const middle = Math.floor(areas.length / 2);
  const median = areas.length % 2 ? areas[middle] : (areas[middle - 1] + areas[middle]) / 2;
  return areas[0] >= median * .5 - EPSILON;
}

function toWorld(face, u, v) {
  return add(mul(face.n,face.d),add(mul(face.u,u),mul(face.v,v)));
}

// Protect the silhouette of existing main lettering and the lower route title.
// Clip against the old physical polygon, since its artwork may already be cut.
function inkGuard(face) {
  const { u0, v0, uw, vh } = face.uv;
  const ink = face.polygon.map(([x,y]) => [(face.u0+x*face.uw-u0)/uw,(face.v0+y*face.vh-v0)/vh]);
  const center = ink.reduce(([x,y],point) => [x+point[0]/ink.length,y+point[1]/ink.length],[0,0]);
  const printedCenter = face.inkBox.width < 1 || face.inkBox.height < 1 ? [.5,.5] : center;
  const bounds = face.key === 'missing' ?
    [[printedCenter[0]-.171,printedCenter[1]-.097,printedCenter[0]+.171,printedCenter[1]+.059]] :
    [MAIN_INK.get(face.key) ?? DYNAMIC_INK, ROUTE_INK];
  const clip = (polygon, axis, limit, sign) => {
    const keep = [];
    for (let i = 0; i < polygon.length; i++) {
      const left = polygon[i], right = polygon[(i+1)%polygon.length];
      const a = sign*(left[axis]-limit), b = sign*(right[axis]-limit);
      if (a >= 0) keep.push(left);
      if ((a >= 0) !== (b >= 0)) keep.push(left.map((p,j) => p+(right[j]-p)*a/(a-b)));
    }
    return keep;
  };
  return bounds.flatMap(([left, top, right, bottom]) => {
    const area = clip(clip(clip(clip(ink,0,left,1),0,right,-1),1,top,1),1,bottom,-1);
    return area.map(([u,v]) => toWorld(face,u0+uw*u,v0+vh*v));
  });
}

function sameStop(faces) {
  return faces.every(face => !face.stop ||
    (faces.every(plane => dot(plane.n,face.stop.eye) <= plane.d - .079) &&
      lookingAt(faces,face.stop) === face));
}

function fittedUv(face) {
  const polygon = face.polygon;
  const inside = (x,y) => polygon.every(([u,v], i) => {
    const [nextU,nextV] = polygon[(i+1)%polygon.length];
    return (nextU-u)*(y-v)-(nextV-v)*(x-u) >= -EPSILON;
  });
  const x = (dot(face.u,face.center)-face.u0)/face.uw;
  const y = (dot(face.v,face.center)-face.v0)/face.vh;
  const ink = face.key === 'missing' ? [MISSING_INK] : [MAIN_INK.get(face.key) ?? DYNAMIC_INK, ROUTE_INK];
  const corners = ink.flatMap(([left,top,right,bottom]) => [[left,top],[left,bottom],[right,top],[right,bottom]]);
  let min = 0, max = Math.min(1, 2*Math.min(x,1-x,y,1-y));
  for (let i = 0; i < 24; i++) {
    const scale = (min+max)/2;
    if (corners.every(([u,v]) => inside(x+(u-.5)*scale,y+(v-.5)*scale))) min = scale;
    else max = scale;
  }
  return { u: face.u, v: face.v, u0: face.u0+(x-min/2)*face.uw,
    v0: face.v0+(y-min/2)*face.vh, uw: min*face.uw, vh: min*face.vh };
}

function bestCut(entries, key, ordinal, final) {
  const faces = validSolid(entries);
  if (!faces) return null;
  const vertices = [...new Set(faces.flatMap(face => face.verts))];
  const protectedInk = faces.flatMap(inkGuard);
  let best;
  for (const corner of vertices) {
    const incident = faces.filter(face => face.verts.includes(corner));
    // A positive combination of the incident normals exposes just this corner.
    const average = unit(incident.reduce((sum, face) => add(sum,face.n),[0,0,0]));
    for (const n of [average,unit(corner)]) {
      if (faces.some(face => dot(face.n,n) > .99999)) continue;
      const back = Math.max(...vertices.filter(vertex => vertex !== corner).map(vertex => dot(n,vertex)));
      const guard = Math.max(...protectedInk.map(point => dot(n,point)));
      const d = Math.max(back + 1e-5, guard + .012);
      if (dot(n,corner)-d < .027) continue;
      const candidate = validSolid([...entries, {key, n, d, ordinal}]);
      if (!candidate || (final && !balanced(candidate)) || !sameStop(candidate)) continue;
      const face = candidate.at(-1);
      if (!best || face.area > best.face.area + EPSILON) best = { face, candidate };
    }
  }
  return best && record(best.face, fittedRest(best.face,ordinal,best.candidate), fittedUv(best.face));
}

function attemptLocal(entries, added, ordinals) {
  if (entries.length < 4 || !validSolid(entries)) return null;
  const kept = [...entries];
  for (const [i,key] of added.entries()) {
    const extra = bestCut(kept,key,ordinals.get(key),i === added.length - 1);
    if (!extra) return null;
    kept.push(extra);
  }
  const physical = validSolid(kept);
  return balanced(physical) && sameStop(physical) ? kept : null;
}

// Rectangular Hungarian assignment. Keeping the best group of matches avoids
// taking a shared direction early when it is a much closer fit for another face.
function assignment(cost, width) {
  const u = new Array(cost.length + 1).fill(0), v = new Array(width + 1).fill(0);
  const taken = new Array(width + 1).fill(0), links = [...taken];
  for (let row = 1; row <= cost.length; row++) {
    taken[0] = row;
    let at = 0;
    const distance = new Array(width + 1).fill(Infinity), seen = new Array(width + 1).fill(false);
    do {
      seen[at] = true;
      const buyer = taken[at];
      let delta = Infinity, target = 0;
      for (let slot = 1; slot <= width; slot++) {
        if (seen[slot]) continue;
        const score = cost[buyer-1][slot-1] - u[buyer] - v[slot];
        if (score < distance[slot]) { distance[slot] = score; links[slot] = at; }
        if (distance[slot] < delta) { delta = distance[slot]; target = slot; }
      }
      for (let slot = 0; slot <= width; slot++) {
        if (seen[slot]) { u[taken[slot]] += delta; v[slot] -= delta; }
        else distance[slot] -= delta;
      }
      at = target;
    } while (taken[at]);
    do {
      const from = links[at];
      taken[at] = taken[from];
      at = from;
    } while (at);
  }
  const matched = new Array(cost.length);
  for (let slot = 1; slot <= width; slot++) if (taken[slot]) matched[taken[slot]-1] = slot-1;
  return matched;
}

function paired(supports, order, old, ordinals) {
  const home = order.includes('home');
  const anchored = home ? new Map([['home',supports[0]]]) : new Map();
  const available = supports.slice(home ? 1 : 0);
  const surviving = old.filter(face => face.key !== 'home');
  const cost = surviving.map(face => available.map(slot => 1-dot(face.n,slot.n)));
  const used = new Set();
  let score = 0;
  assignment(cost,available.length).forEach((slot,i) => {
    anchored.set(surviving[i].key,available[slot]);
    used.add(slot);
    score += cost[i][slot];
  });
  const unused = available.filter((_,i) => !used.has(i));
  const previous = new Map(old.map(face => [face.key,face]));
  const entries = order.map(key => {
    const support = anchored.get(key) ?? unused.shift();
    const oldFace = previous.get(key);
    const entry = {key, ...support, ordinal: ordinals.get(key)};
    if (oldFace) {
      const u = unit(transport(oldFace.uv.u,oldFace.n,support.n));
      // Let the new plane choose the tile extents in the transported basis.
      entry.uv = { u, v: unit(cross(u,support.n)) };
    }
    return entry;
  });
  return { entries, score };
}

function spherical(count, phase) {
  if (count === 4) {
    return [{ n: FORWARD, d: 1 }, ...Array.from({length: 3}, (_,i) => {
      const angle = phase + i*Math.PI*2/3, radius = Math.sqrt(8/9);
      return {n: [radius*Math.cos(angle),radius*Math.sin(angle),-1/3], d: 1};
    })];
  }
  return Array.from({length: count}, (_,i) => {
    if (i === 0) return {n: FORWARD, d: 1};
    if (i === count-1) return {n: [0,0,-1], d: 1};
    const z = 1-2*i/(count-1), r = Math.sqrt(Math.max(0,1-z*z));
    const phi = phase + i*Math.PI*(3-Math.sqrt(5));
    return {n: [r*Math.cos(phi),r*Math.sin(phi),z], d: 1};
  });
}

// Side area = 4 h tan(pi/m); cap area = m tan(pi/m). Setting h=m/4
// makes them equal in world units, not merely as atlas rectangles.
export function prismSupports(count) {
  if (count === 4) return spherical(count,0);
  const m = count-2;
  const sides = Array.from({length: m}, (_,i) => {
    const angle = i*Math.PI*2/m;
    return {n: [Math.sin(angle),0,Math.cos(angle)], d: 1};
  });
  return sides.concat([{n: [0,1,0],d: m/4}, {n: [0,-1,0],d: m/4}]);
}

function rebalance(order, old, ordinals) {
  let best;
  let mode = 'spherical';
  for (let i = 0; i < 12; i++) {
    const { entries, score } = paired(spherical(order.length,i*Math.PI/6),order,old,ordinals);
    if (!best || score < best.score - EPSILON) {
      const physical = validSolid(entries);
      if (balanced(physical)) best = { physical, score };
    }
  }
  if (!best) {
    mode = 'prism';
    const { entries } = paired(prismSupports(order.length),order,old,ordinals);
    const physical = validSolid(entries);
    if (!balanced(physical)) throw new RangeError('Unable to build a balanced closed solid.');
    best = { physical };
  }
  return { mode, faces: best.physical.map(face => record(face,
    fittedRest(face,face.ordinal,best.physical),fittedUv(face))) };
}

/** Derive a durable layout. Incoming route order does not renumber existing faces. */
export function evolveLayout(keys, previous = null) {
  if (!Array.isArray(keys) || keys.length < 4 || new Set(keys).size !== keys.length ||
      keys.some(key => typeof key !== 'string' || !key)) {
    throw new RangeError('A closed layout needs at least four distinct route templates.');
  }
  if (previous && (previous.version !== VERSION || !Array.isArray(previous.faces))) {
    throw new RangeError('Unsupported stored backdrop layout version.');
  }
  const seed = previous ?? baseline();
  const kept = seed.faces.filter(face => keys.includes(face.key));
  const added = keys.filter(key => !kept.some(face => face.key === key)).sort();
  if (!added.length && kept.length === seed.faces.length) return seed;
  const order = kept.map(face => face.key).concat(added);
  let nextOrdinal = seed.nextOrdinal;
  const ordinals = new Map(kept.map(face => [face.key,face.ordinal]));
  added.forEach(key => ordinals.set(key,nextOrdinal++));
  const local = attemptLocal(kept,added,ordinals);
  const result = local ? { mode: 'local', faces: local } : rebalance(order,kept,ordinals);
  return { version: VERSION, nextOrdinal, ...result };
}
