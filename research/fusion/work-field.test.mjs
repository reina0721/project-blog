import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sampleCenterField, sampleWorkField } from './work-field.js';

const landscape = 1000 / 680;
const portrait = 390 / 844;
const stages = [.06, .22, .45, .64, .82];

function revealedPixels(aspect, progress) {
  let revealed = 0;
  for (let row = 0; row < 40; row++) {
    for (let column = 0; column < 48; column++) {
      const sample = sampleWorkField((column + .5) / 48, (row + .5) / 40, { progress, aspect });
      assert(Number.isFinite(sample.u) && Number.isFinite(sample.v));
      revealed += sample.coverage;
    }
  }
  return revealed;
}

test('the edge covers the observed sequence of reveal areas in wide and tall viewports', () => {
  assert.deepEqual(stages.map(progress => revealedPixels(landscape,progress)),[19,232,823,1268,1879]);
  assert.deepEqual(stages.map(progress => revealedPixels(portrait,progress)),[44,321,916,1438,1907]);
});

test('the leading edge is asymmetric and the arriving image is still bent as it is shown', () => {
  const profile = { progress: .22, aspect: landscape };
  const revealed = sampleWorkField(.66,.32,profile);
  assert.equal(revealed.coverage,1);
  assert(Math.abs(revealed.u - .571195) < 1e-6);
  assert(Math.abs(revealed.v - .369518) < 1e-6);
  assert.equal(sampleWorkField(.34,.32,profile).coverage,0);
});

test('bookends are transparent and undistorted full frame, including square corners', () => {
  for (const [u,v] of [[0,0],[1,0],[1,1],[0,1],[.5,.5]]) {
    assert.equal(sampleWorkField(u,v,{ progress: 0 }).coverage,0);
    assert.deepEqual(sampleWorkField(u,v,{ progress: 1 }),{u,v,coverage:1});
  }
});

test('destination paper clears from the center and has exact opaque and transparent bookends', () => {
  for (const aspect of [landscape, portrait, 1, 2.6]) {
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1], [.5,.5]]) {
      assert.deepEqual(sampleCenterField(u,v,{progress:0,aspect}), {paper:1,crest:0});
      assert.deepEqual(sampleCenterField(u,v,{progress:1,aspect}), {paper:0,crest:0});
    }
    assert.deepEqual(sampleCenterField(.5,.5,{progress:.02,aspect}), {paper:0,crest:0});
    assert.deepEqual(sampleCenterField(.1,.1,{progress:.02,aspect}), {paper:1,crest:0});
  }
});

test('the opening follows the original irregular curl for its main sweep', () => {
  for (const aspect of [landscape, portrait]) for (const progress of [.22,.45,.64,.80]) {
    let agreement = 0;
    let clear = 0;
    let crests = 0;
    for (let y = 0; y < 40; y++) for (let x = 0; x < 48; x++) {
      const u = (x + .5) / 48, v = (y + .5) / 40;
      const {paper, crest} = sampleCenterField(u,v,{progress,aspect});
      agreement += (paper < .5) === Boolean(sampleWorkField(u,v,{progress,aspect}).coverage);
      clear += paper === 0 && crest === 0;
      crests += paper === 0 && crest > .2 && crest < 1;
    }
    assert(agreement / (40 * 48) > .99);
    assert(clear > 50 && crests > 20);
  }
  assert.equal(sampleCenterField(.34,.32,{progress:.22,aspect:landscape}).paper, 1);
  assert.equal(sampleCenterField(.66,.32,{progress:.22,aspect:landscape}).paper, 0);
});

test('the curved aperture passes continuously across the sticky header and the body', () => {
  for (const aspect of [landscape, portrait, 1, 2.6]) {
    for (const edge of [.86, .93, .97]) {
      let curvedFrames = 0;
      for (let step = 1; step < 50; step++) {
        const options = { progress: step / 50, aspect };
        const row = [];
        for (let i = 0; i <= 32; i++) {
          const u = i / 32;
          const above = sampleCenterField(u, edge + .000001, options);
          const below = sampleCenterField(u, edge - .000001, options);
          assert(Math.abs(above.paper - below.paper) < .02);
          assert(Math.abs(above.crest - below.crest) < .02);
          row.push(above.paper);
        }
        if (row.includes(0) && row.includes(1)) curvedFrames++;
      }
      assert(curvedFrames >= 3, 'different portions of the same row should open at different times');
    }
  }
});
