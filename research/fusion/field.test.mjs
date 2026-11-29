import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseFragment } from 'parse5';
import { chooseFieldKind, collectFieldClues, deriveProfile, makeField } from './field.js';

function element({ attrs = {}, text = '', hidden = false, inFigure = false, inNav = false } = {}) {
  return {
    textContent: text,
    getAttribute: key => attrs[key] ?? null,
    closest: selector => {
      if (selector === 'figure') return inFigure ? {} : null;
      if (selector === 'nav') return inNav ? {} : null;
      return hidden ? {} : null;
    },
  };
}

function documentFor(id, nodes = {}, { mainHtml = '', kind } = {}) {
  const main = parseFragment(`<main>${mainHtml}</main>`).childNodes[0];
  main.querySelectorAll = selector => nodes[selector] ?? [];
  return {
    body: { dataset: { pageTemplate: id, section: 'blog', fusionKind: kind } },
    querySelector: selector => selector === 'main' ? main : null,
  };
}

function points(output) {
  assert.match(output, /^polygon\(.*\)$/u);
  return output.slice(8, -1).split(', ').map(pair => pair.split(' ').map(coord => {
    assert.match(coord, /^-?\d+(?:\.\d+)?px$/u);
    return Number(coord.slice(0, -2));
  }));
}

function contains(polygon, [x, y]) {
  let inside = false;
  for (const [i, [a, b]] of polygon.entries()) {
    const [c, d] = polygon[(i + 1) % polygon.length];
    if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) inside = !inside;
  }
  return inside;
}

test('known templates keep their real body ID and prefer a visible anchor', () => {
  const profiles = {
    home: 'portrait', about: 'portrait', archive: 'timeline',
    blog: 'strata', article: 'reading', links: 'confluence', missing: 'closure',
  };
  for (const [id, kind] of Object.entries(profiles)) {
    const profile = deriveProfile(documentFor(id));
    assert.equal(profile.id, id);
    assert.equal(profile.kind, kind);
    assert.ok(Object.values(profile.origin).every(value => value > 0 && value < 1));
  }

  const about = deriveProfile(documentFor('about', {
    '.profile-avatar': [element({ hidden: true })],
    '.profile-name': [element({ text: 'World' })],
  }));
  assert.equal(about.anchorSelector, 'main .profile-name');
  assert.equal(deriveProfile(documentFor('article', {
    '.article-head h1': [element({ text: 'Article title' })],
  })).anchorSelector, 'main .article-head h1');
  assert.notEqual(about.angle, deriveProfile(documentFor('home')).angle);
});

test('new templates take their profile from visible photos, dates, links or prose', () => {
  const picture = element({ attrs: { src: '/image.webp', alt: '' }, inFigure: true });
  const gallery = deriveProfile(documentFor('visual-journal', { 'figure img': [picture] }, {
    mainHtml: '<figure><img src="/image.webp" alt=""></figure>',
  }));
  assert.equal(gallery.kind, 'gallery');
  assert.equal(gallery.anchorSelector, 'main figure img');

  const chronology = deriveProfile(documentFor('notes', {
    'time[datetime]': [element({ attrs: { datetime: '2026-11-28' } })],
  }, {
    mainHtml: '<img src="/hidden.webp" alt="Hidden" hidden><img src="/ornament.webp" alt="">'
      + '<time datetime="2026-11-28">November 28</time><h2>2025</h2>',
  }));
  assert.equal(chronology.kind, 'timeline');
  assert.equal(chronology.anchorSelector, 'main time[datetime]');

  assert.equal(deriveProfile(documentFor('directory', {}, {
    mainHtml: '<a href="/alpha/">A</a><a href="/bravo/">B</a><a href="/charlie/">C</a>',
  })).kind, 'confluence');
  assert.equal(deriveProfile(documentFor('essay', {}, {
    mainHtml: '<p>The first substantial paragraph of the essay.</p><p>The second paragraph continues the reading flow.</p>',
  })).kind, 'reading');

  const type = deriveProfile(documentFor('plain', { h1: [element({ text: 'Ink and paper' })] }));
  assert.equal(type.kind, 'type');
  assert.equal(type.anchorSelector, 'main h1');
  assert.equal(deriveProfile(documentFor('plain', { h1: [element({ text: '墨与纸' })] })).seed, type.seed);
  assert.notEqual(deriveProfile(documentFor('other')).seed, type.seed);
});

test('heterogeneous built instances share the resolved field kind and seed', () => {
  const id = 'photo-journal';
  const chinese = '<h1>影像手记</h1><figure><img src="/rain.webp" alt="细雨"></figure>';
  const english = '<h1>Field notes</h1><p>A substantial note on finding the garden.</p><p>Another paragraph about the walk home.</p>';
  const translated = documentFor(id, { h1: [element()] }, { mainHtml: english });
  assert.equal(deriveProfile(translated).kind, 'reading');

  const clues = [chinese, english, '<h1>另一期</h1>'].map(mainHtml =>
    collectFieldClues(parseFragment(`<body><main>${mainHtml}</main></body>`)));
  const kind = chooseFieldKind(id, clues);
  assert.equal(kind, 'gallery');
  assert.equal(chooseFieldKind(id, [...clues].reverse()), kind);
  const [zh, en] = [chinese, english].map(mainHtml => deriveProfile(documentFor(id, {}, { mainHtml, kind })));
  assert.equal(zh.kind, en.kind);
  assert.equal(zh.seed, en.seed);
  assert.equal(zh.angle, en.angle);
  assert.equal(chooseFieldKind('article', clues), 'reading');
  assert.equal(deriveProfile(documentFor('blog', {}, { kind })).kind, 'strata');
});

test('the mask starts at the anchor, remains nested and ends beyond the viewport corners', () => {
  const profile = deriveProfile(documentFor('about'));
  for (const [width, height, x, y] of [
    [1280, 800, 304.25, 121.5], [320, 844, 0, 844], [932, 430, 931, 2],
  ]) {
    const polygon = makeField(profile, { width, height, x, y });
    const initial = points(polygon(0));
    assert.ok(initial.length > 32);
    assert.ok(initial.every(point => point[0] === x && point[1] === y));

    let radii = initial.map(() => 0);
    for (let i = 1; i <= 40; i++) {
      const current = points(polygon(i / 40));
      assert.equal(current.length, initial.length);
      const next = current.map(([a, b]) => Math.hypot(a - x, b - y));
      assert.ok(next.every((radius, index) => radius >= radii[index] - .015));
      radii = next;
    }

    const completed = points(polygon(1));
    for (const corner of [[0, 0], [width, 0], [width, height], [0, height]]) {
      assert.ok(contains(completed, corner));
    }
  }
  assert.throws(() => makeField(profile, { width: 0, height: 800 }), RangeError);
});

test('the opening silhouettes keep their direction and differ by kind and seed', () => {
  const bounds = { width: 900, height: 900, x: 450, y: 450 };
  const shape = (id, progress) => points(makeField(deriveProfile(documentFor(id)), bounds)(progress));
  const span = (polygon, axis) => {
    const values = polygon.map(point => point[axis]);
    return Math.max(...values) - Math.min(...values);
  };
  const area = polygon => Math.abs(polygon.reduce((sum, [x, y], i) => {
    const [a, b] = polygon[(i + 1) % polygon.length];
    return sum + x * b - y * a;
  }, 0)) / 2;

  const blog = shape('blog', .34);
  const article = shape('article', .34);
  assert.ok(span(blog, 0) > 1.4 * span(blog, 1));
  assert.ok(span(article, 1) > 1.4 * span(article, 0));
  assert.ok(area(shape('missing', .34)) < .65 * area(shape('home', .34)));
  assert.notDeepEqual(shape('home', .34), shape('about', .34));
  assert.notDeepEqual(shape('new-one', .34), shape('new-two', .34));
});

test('the turning front stays curved as it expands beyond the frame', () => {
  const bounds = { width: 1280, height: 800, x: 120, y: 90 };
  const profile = deriveProfile(documentFor('about'));
  const polygon = makeField(profile, bounds);
  const halfway = points(polygon(.5));
  assert.ok(halfway.some(([x, y]) => x < 0 && y < 0));
  for (const progress of [.5, .75, 1]) {
    const outline = points(polygon(progress));
    const flatCorners = outline.filter(([a, b], i) => {
      const [c, d] = outline[(i + 1) % outline.length];
      const [e, f] = outline[(i + 2) % outline.length];
      const cross = (c - a) * (f - d) - (d - b) * (e - c);
      const length = Math.hypot(c - a, d - b) * Math.hypot(e - c, f - d);
      return Math.abs(cross) < .004 * length;
    });
    assert.ok(flatCorners.length < outline.length * .12);
  }
});
