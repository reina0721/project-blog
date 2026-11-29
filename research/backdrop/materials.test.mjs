import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parse } from 'parse5';
import { chooseTheme, extractMaterials, mergeMaterials } from './materials.mjs';

test('素材源限定为实际正文，解析实体和相对链接', () => {
  const html = `
    <header><h1>Shell</h1><img src="/logo.png" alt="Logo"></header>
    <main data-backdrop-theme="gallery">
      <h1>Dawn &amp; notes</h1>
      <p>New<br>notes on <em>photos</em>.</p>
      <time datetime="2026-11-20">20 November</time>
      <span class="portrait-crop"><img src="/portrait-1.jpg" alt="Avatar"></span>
      <img src="/portrait-2.jpg?v=3" alt="Shared portrait">
      <img aria-hidden="true" src="/decoration.jpg" alt="Decoration">
      <img src="/ornament.webp" alt="">
      <figure><img src="./night.webp" alt=""><figcaption>Night</figcaption></figure>
      <img srcset="other.webp 1x, other-2x.webp 2x" alt="Second print">
      <nav><a href="/menu/">Menu</a></nav>
      <a href="https://example.com/#print">Museum</a>
      <a href="#photos">Photos</a>
    </main>
  `;
  const options = { url: '/gallery/', skipImages: ['/portrait-2.jpg'] };
  const material = extractMaterials(parse(html), options);
  assert.deepEqual(material, extractMaterials(html, options));
  assert.deepEqual(material.headings, ['Dawn & notes']);
  assert.ok(material.text.includes('New notes on photos.'));
  assert.deepEqual(material.images, [
    { src: '/gallery/night.webp', alt: '' },
    { src: '/gallery/other.webp', alt: 'Second print' },
  ]);
  assert.deepEqual(material.dates, [{ value: '2026-11-20', label: '20 November' }]);
  assert.deepEqual(material.links, [{ href: 'https://example.com/', label: 'Museum' }]);
  assert.equal(material.theme, 'gallery');
});

test('聚合保留全部去重后的计数并跨图库采样', () => {
  const images = Array.from({ length: 104 }, (_, index) => ({
    src: '/gallery/' + index + '.webp',
    alt: 'Print ' + index,
  }));
  const initial = mergeMaterials([{ images: images.slice(0, 4) }]);
  assert.equal(initial.imageCount, 4);
  assert.deepEqual(initial.images, images.slice(0, 4));

  const material = mergeMaterials([{ images: images.slice(0, 4) }, { images }]);
  assert.equal(material.imageCount, 104);
  assert.equal(material.images.length, 12);
  assert.equal(material.images[0], images[0]);
  assert.equal(material.images.at(-1), images.at(-1));
  assert.ok(material.images.some(image => image.src === '/gallery/47.webp'));
});

test('已有七面采用专有版，新面选择成组的可用素材', () => {
  const photos = { images: [{ src: '/one.png' }, { src: '/two.png' }] };
  const dates = { dates: [{ value: '2026-08-15' }, { value: '2026-09-27' }] };
  const links = { links: [{ href: '/linked/', directory: true }, { href: '/other/', directory: true }] };
  for (const template of ['home', 'blog', 'archive', 'links', 'about', 'article', 'missing']) {
    assert.equal(chooseTheme(template, photos), template);
  }
  assert.equal(chooseTheme('new', { ...photos, ...dates, ...links }), 'gallery');
  assert.equal(chooseTheme('new', { ...dates, ...links }), 'timeline');
  assert.equal(chooseTheme('new', links), 'connections');
  assert.equal(chooseTheme('new', {}), 'type');
  assert.equal(chooseTheme('new', { ...photos, ...links, theme: 'connections' }), 'connections');
});

test('少量或重复素材保持字形，显式主题允许单条素材', () => {
  const images = [{ src: '/one.png' }, { src: '/one.png' }];
  const dates = [{ value: '2026' }, { value: '2026-11-20' }, { value: '2026-11-20T13:00:00' }];
  const links = [{ href: '/link/', directory: true }, { href: '/link/', directory: true }, { href: '/inline/' }];
  const material = { images, dates, links };
  assert.equal(chooseTheme('new', material), 'type');
  assert.equal(chooseTheme('new', { images: images.slice(0, 1), theme: 'gallery' }), 'gallery');
  assert.equal(chooseTheme('new', { dates: dates.slice(0, 1), theme: 'timeline' }), 'timeline');
  assert.equal(chooseTheme('new', { links: links.slice(-1), theme: 'connections' }), 'connections');
  assert.equal(chooseTheme('new', { ...material, theme: 'type' }), 'type');
});

test('行文引用不组成目录，孤立链接、列表条目和卡片可组成目录', () => {
  const references = extractMaterials(`
    <main>
      <p>Consult <a href="/manual/">the manual</a> and <a href="/edition/">the edition</a>.</p>
      <ul><li>Discussion of <a href="/source/">the source</a> and the edition.</li></ul>
    </main>
  `);
  assert.equal(references.links.length, 3);
  assert.ok(references.links.every(link => !link.directory));
  assert.equal(chooseTheme('resources', references), 'type');

  const directory = extractMaterials(`
    <main>
      <ul>
        <li><a href="/manual/">Manual</a></li>
        <li><p><a href="/edition/">Edition</a> — annotated.</p></li>
      </ul>
      <a class="feature-card" href="/card/"><p>Study card</p></a>
      <p><a href="/catalog/">Open catalogue</a></p>
    </main>
  `);
  const material = mergeMaterials([references, directory]);
  assert.deepEqual(material.links.filter(link => link.directory).map(link => [link.href, link.label]), [
    ['/manual/', 'Manual'], ['/edition/', 'Edition'], ['/card/', 'Study card'], ['/catalog/', 'Open catalogue'],
  ]);
  assert.equal(chooseTheme('resources', material), 'connections');
});
