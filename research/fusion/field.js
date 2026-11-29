const turn = Math.PI * 2;
const samples = 76;
const hidden = '[hidden], [inert], [aria-hidden="true"], template';
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// The profile shapes the advancing edge, even after parts of it pass outside
// the viewport.
const shapes = {
  portrait:   { angle: .32, stretch: 1.05, bias: .14, power: 2.12, grow: .91, reach: .34, lobes: [[2, .105], [3, .15], [5, .068], [8, .023]] },
  strata:     { angle: .04, stretch: 1.76, bias: .28, power: 3.42, grow: .97, reach: .37, lobes: [[3, .083], [6, .058], [10, .029]] },
  timeline:   { angle: 1.36, stretch: 1.35, bias: .25, power: 2.65, grow: 1.03, reach: .34, lobes: [[2, .058], [4, .056], [9, .055], [15, .023]] },
  reading:    { angle: 1.48, stretch: 1.65, bias: .33, power: 2.40, grow: 1.01, reach: .36, lobes: [[2, .082], [3, .048], [5, .034]] },
  confluence: { angle: .51, stretch: 1.17, bias: .22, power: 2.02, grow: .94, reach: .37, lobes: [[2, .073], [3, .205], [5, .096], [7, .025]] },
  closure:    { angle: 1.10, stretch: 1.16, bias: .08, power: 1.56, grow: 1.42, reach: .25, lobes: [[3, .08], [4, .095], [6, .034]] },
  gallery:    { angle: -.18, stretch: 1.22, bias: .18, power: 3.10, grow: .96, reach: .36, lobes: [[2, .065], [4, .14], [7, .047]] },
  type:       { angle: .29, stretch: 1.11, bias: .16, power: 2.23, grow: 1.12, reach: .32, lobes: [[2, .08], [4, .079], [6, .038]] },
};

const pages = {
  home:    { kind: 'portrait', origin: [.38, .48], anchors: ['.portrait-crop', '.identity-name'] },
  about:   { kind: 'portrait', origin: [.35, .45], anchors: ['.profile-avatar', '.profile-name'], angle: -.38 },
  blog:    { kind: 'strata', origin: [.25, .32], anchors: ['.heading-line h1', '[data-reading-entry]'] },
  archive: { kind: 'timeline', origin: [.38, .35], anchors: ['.year-group h2', 'time[datetime]'] },
  article: { kind: 'reading', origin: [.48, .27], anchors: ['.article-head h1', 'article h1'] },
  links:   { kind: 'confluence', origin: [.53, .43], anchors: ['.directory-group h2', '.directory-group a[href]'] },
  missing: { kind: 'closure', origin: [.50, .47], anchors: ['.missing-page h1'] },
};

const inferred = {
  gallery:    { origin: [.42, .39], anchors: ['figure img', 'img'] },
  timeline:   { origin: [.38, .35], anchors: ['time[datetime]', 'h2'] },
  confluence: { origin: [.53, .43], anchors: ['a[href]'] },
  reading:    { origin: [.48, .29], anchors: ['h1', 'p'] },
  type:       { origin: [.49, .43], anchors: ['h1', 'h2', 'p'] },
};

function seedFor(id) {
  let value = 2166136261;
  for (const char of id) value = Math.imul(value ^ char.codePointAt(0), 16777619);
  return (value >>> 0) / 4294967296;
}

function visible(main, selector) {
  return [...(main?.querySelectorAll(selector) ?? [])].filter(node => !node.closest(hidden));
}

const tagName = node => node.localName ?? node.tagName;

function attribute(node, name) {
  return typeof node.getAttribute === 'function' ? node.getAttribute(name)
    : node.attrs?.find(attribute => attribute.name === name)?.value ?? null;
}

function concealed(node) {
  return ['script', 'style', 'template'].includes(tagName(node)) || attribute(node, 'hidden') !== null
    || attribute(node, 'inert') !== null || attribute(node, 'aria-hidden') === 'true';
}

function findMain(node) {
  if (node && tagName(node) === 'main') return node;
  for (const child of node?.childNodes ?? []) {
    const main = findMain(child);
    if (main) return main;
  }
}

function textOf(node) {
  if (node.nodeName === '#text') return node.nodeValue ?? node.value ?? '';
  if (concealed(node)) return '';
  return Array.from(node.childNodes ?? [], textOf).join('');
}

// Both a browser DOM and a parse5 tree supply the same content signals.
export function collectFieldClues(root) {
  const clues = { picture: false, dates: [], links: [], paragraphs: [] };
  const main = findMain(root);
  if (!main) return clues;

  function inspect(node, inFigure = false, inNav = false) {
    if (concealed(node)) return;
    const tag = tagName(node);
    const role = attribute(node, 'role');
    if (tag === 'img' && !['presentation', 'none'].includes(role)) {
      const source = attribute(node, 'src') || attribute(node, 'srcset');
      if (source && (attribute(node, 'alt') !== '' || inFigure)) clues.picture = true;
    } else if (tag === 'time' || tag === 'h2' || tag === 'h3') {
      const value = (attribute(node, 'datetime') || textOf(node)).trim();
      if (/^\d{4}(?:-\d{2}(?:-\d{2})?(?:T.*)?)?$/u.test(value)) clues.dates.push(value);
    } else if (tag === 'a' && !inNav && role !== 'button') {
      const href = attribute(node, 'href')?.trim();
      if (href && !href.startsWith('#')) clues.links.push(href);
    } else if (tag === 'p') {
      const text = textOf(node).replace(/\s+/gu, ' ').trim();
      if (text.length >= 24) clues.paragraphs.push(text);
    }
    for (const child of node.childNodes ?? []) inspect(child, inFigure || tag === 'figure', inNav || tag === 'nav');
  }

  inspect(main);
  return clues;
}

export function chooseFieldKind(id, clues) {
  if (Object.hasOwn(pages, id)) return pages[id].kind;
  if (clues.some(source => source.picture)) return 'gallery';
  if (new Set(clues.flatMap(source => source.dates)).size >= 2) return 'timeline';
  if (new Set(clues.flatMap(source => source.links)).size >= 3) return 'confluence';
  const paragraphs = new Set(clues.flatMap(source => source.paragraphs));
  return paragraphs.size >= 2 || [...paragraphs].some(text => text.length >= 140) ? 'reading' : 'type';
}

export function deriveProfile(doc) {
  const id = doc.body?.dataset.pageTemplate?.trim() || 'page';
  const main = doc.querySelector('main');
  const page = Object.hasOwn(pages, id) ? pages[id] : undefined;
  const supplied = doc.body?.dataset.fusionKind;
  const kind = page?.kind ?? (Object.hasOwn(inferred, supplied) ? supplied : chooseFieldKind(id, [collectFieldClues(main)]));
  const motif = page ?? inferred[kind];
  const shape = shapes[kind];
  const seed = seedFor(id);
  const anchor = [...motif.anchors, 'h1', 'h2', 'p'].find(selector => visible(main, selector).length > 0);
  const [x, y] = motif.origin;
  return {
    id, kind, seed, stretch: shape.stretch, bias: shape.bias,
    angle: (motif.angle ?? shape.angle) + (seed - .5) * (page ? .11 : .27),
    anchorSelector: anchor ? `main ${anchor}` : null,
    origin: { x, y },
  };
}

function wave(shape, angle, seed) {
  const phase = seed * turn;
  return shape.lobes.reduce((sum, [count, amplitude], index) =>
    sum + amplitude * Math.sin(angle * count + phase * (index + 1) + index * 1.17), 0);
}

const round = value => Math.round(value * 100) / 100;

export function makeField(profile, { width, height, x, y }) {
  if (!(width > 0 && Number.isFinite(width) && height > 0 && Number.isFinite(height))) {
    throw new RangeError('The reveal field requires a finite viewport.');
  }

  const shape = Object.hasOwn(shapes, profile.kind) ? shapes[profile.kind] : shapes.type;
  const angle = Number.isFinite(profile.angle) ? profile.angle : shape.angle;
  const seed = Number.isFinite(profile.seed) ? profile.seed : seedFor(String(profile.id ?? 'page'));
  const stretch = clamp(Number.isFinite(profile.stretch) ? profile.stretch : shape.stretch, .75, 2.1);
  const bias = clamp(Number.isFinite(profile.bias) ? profile.bias : shape.bias, 0, .5);
  const fallbackX = Number.isFinite(profile.origin?.x) ? profile.origin.x : .5;
  const fallbackY = Number.isFinite(profile.origin?.y) ? profile.origin.y : .5;
  const ox = clamp(Number.isFinite(x) ? x : width * fallbackX, 0, width);
  const oy = clamp(Number.isFinite(y) ? y : height * fallbackY, 0, height);

  const farthest = Math.hypot(Math.max(ox, width - ox), Math.max(oy, height - oy));
  const margin = Math.max(3, Math.min(width, height) * .032);
  // The circular part alone clears the far corner and the chord between rays.
  // The lobed part is free to travel farther in whatever direction it grows.
  const overscan = (farthest + margin) / Math.cos(Math.PI / samples);
  const reach = farthest * shape.reach * 1.63;
  const hand = seed < .5 ? -1 : 1;
  const rays = Array.from({ length: samples }, (_, index) => {
    const theta = turn * index / samples;
    const dx = Math.cos(theta), dy = Math.sin(theta);
    const local = theta - angle;
    const axis = Math.cos(local);
    const cross = Math.sin(local);
    const base = (Math.abs(axis / stretch) ** shape.power + Math.abs(cross * Math.sqrt(stretch)) ** shape.power) ** (-1 / shape.power);
    const lobes = wave(shape, local, seed);
    const grow = Math.max(.55, shape.grow - bias * axis * .65 + lobes * .28);
    return { dx, dy, local, spread: reach * base, grow, lead: 1 + bias * axis };
  });

  return progress => {
    const p = Number.isFinite(progress) ? clamp(progress, 0, 1) : 0;
    const twist = hand * (.10 + bias * .20) * Math.sin(p * Math.PI / 2);
    const tail = overscan * (p ** 3.22);
    const points = rays.map(({ dx, dy, local, spread, grow, lead }) => {
      const radius = spread * (lead + wave(shape, local - twist, seed)) * (p ** grow) + tail;
      return `${round(ox + radius * dx)}px ${round(oy + radius * dy)}px`;
    });
    return `polygon(${points.join(', ')})`;
  };
}
