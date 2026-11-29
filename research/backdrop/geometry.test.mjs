import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BASE_KEYS, evolveLayout, prismSupports } from './layout.js';
import { buildSolid, dot, itinerary, lookingAt, migratePose, rest, sample } from './solid.js';

const roundTrip = value => JSON.parse(JSON.stringify(value));
const templates = count => BASE_KEYS.concat(Array.from({ length: count - BASE_KEYS.length }, (_,i) => `extra-${i}`));

function verifyGeometry(layout) {
  const faces = buildSolid(layout);
  const areas = faces.map(face => face.area).sort((a,b) => a-b);
  const median = (areas[Math.floor(areas.length/2)] + areas[Math.floor((areas.length-1)/2)]) / 2;
  if (layout.mode !== 'baseline') assert(areas[0] >= .5 * median - 1e-6);

  for (const face of faces) {
    assert(face.neighbors.size >= 3);
    assert.equal(lookingAt(faces,rest(face,face.ordinal)),face);
    for (const [neighbor, seam] of face.neighbors) {
      assert.equal(neighbor.neighbors.get(face),seam);
      assert(Math.abs(dot(face.n,seam)-face.d) < 1e-6);
      assert(Math.abs(dot(neighbor.n,seam)-neighbor.d) < 1e-6);
    }
    for (const uv of face.polygon) {
      assert(uv.every(value => value >= -1e-6 && value <= 1+1e-6));
    }
  }

  return faces;
}

test('the stored seven-face migration restores its original geometry, ink and camera stops', () => {
  const original = buildSolid(BASE_KEYS);
  const stored = evolveLayout([...BASE_KEYS].reverse());
  const restored = verifyGeometry(roundTrip(stored));
  assert.equal(stored.mode,'baseline');
  for (const [i,face] of original.entries()) {
    assert.equal(restored[i].key,face.key);
    assert.deepEqual(restored[i].polygon,face.polygon);
    assert.deepEqual(roundTrip(restored[i].uv),roundTrip(face.uv));
    assert.deepEqual(roundTrip(rest(restored[i],i)),roundTrip(rest(face,i)));
  }
});

test('small baseline corner is allowed once, then expansion balances world area', () => {
  const baseline = evolveLayout(BASE_KEYS);
  const eight = evolveLayout(templates(8),baseline);
  assert.equal(eight.mode,'spherical');
  let incremental = eight;
  for (let count = 8; count <= 15; count++) {
    const keys = templates(count);
    incremental = evolveLayout(keys,incremental);
    assert.deepEqual(evolveLayout([...keys].reverse(),roundTrip(incremental)),roundTrip(incremental));
    if (![8,12,15].includes(count)) continue;
    const batch = evolveLayout(keys,baseline);
    for (const state of [batch,incremental]) {
      const solid = verifyGeometry(state);
      assert.equal(solid.length,count);
      assert.deepEqual(solid.find(face => face.key === 'home').n,[0,0,1]);
    }
  }
});

test('a legal cut can restore a removed route while keeping the other ink and stops', () => {
  const keys = templates(8);
  const eight = evolveLayout(keys);
  const deleted = evolveLayout(keys.filter(key => key !== 'links'),eight);
  const restored = evolveLayout([...keys].reverse(),roundTrip(deleted));
  assert.equal(deleted.mode,'local');
  assert.equal(restored.mode,'local');
  verifyGeometry(deleted);
  verifyGeometry(restored);
  assert.equal(restored.faces.length,eight.faces.length);
  for (const previous of deleted.faces) {
    assert.deepEqual(restored.faces.find(face => face.key === previous.key),roundTrip(previous));
  }
});

test('shared-edge routes stay inside each new solid and keep the old destination on reassignment', () => {
  const baseline = evolveLayout(BASE_KEYS);
  const original = buildSolid(baseline);
  for (const count of [8,12,15]) {
    const faces = buildSolid(evolveLayout(templates(count),baseline));
    for (const from of faces) for (const to of faces) {
      const stops = itinerary(faces,rest(from,from.ordinal),to);
      for (let t = 0; t <= 16; t++) {
        const pose = sample(stops,t/16);
        assert(faces.every(face => dot(face.n,pose.eye) <= face.d-.07999));
        assert(Math.abs(Math.hypot(...pose.q)-1) < 1e-8);
      }
      assert.equal(lookingAt(faces,sample(stops,1)),to);
    }
    for (const face of original) {
      const pose = migratePose(original,faces,rest(face,face.ordinal));
      assert.equal(lookingAt(faces,pose).key,face.key);
    }
  }
});

test('regular fallback has equal world areas and closed solids start at four faces', () => {
  for (const count of [1,2,3]) {
    assert.throws(() => evolveLayout(BASE_KEYS.slice(0,count)),/at least four/);
  }
  for (const count of [4,5,8,12,15,30]) {
    const faces = buildSolid({ faces: prismSupports(count).map((face,i) => ({...face,key:`face-${i}`})) });
    assert.equal(faces.length,count);
    assert(faces.every(face => Math.abs(face.area-faces[0].area) < 1e-6));
  }
});
