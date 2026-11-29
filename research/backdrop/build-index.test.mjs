import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, realpath, rm, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { buildIndex } from './build-index.mjs';

const catalog = [
  { id: 'home', view: 'Home', name: { 'zh-CN': '首页', 'en-US': 'Home' }, nav: { href: '/', icon: 'home' } },
  { id: 'blog', view: 'Blog', name: { 'zh-CN': '博客', 'en-US': 'Blog' }, nav: { href: '/blog/', icon: 'book' } },
  { id: 'archive', view: 'Archive', name: { 'zh-CN': '归档', 'en-US': 'Archive' }, nav: { href: '/archive/', icon: 'archive' } },
  { id: 'links', view: 'Links', name: { 'zh-CN': '友链', 'en-US': 'Links' }, nav: { href: '/links/', icon: 'link' } },
  { id: 'about', view: 'About', name: { 'zh-CN': '关于', 'en-US': 'About' }, nav: { href: '/about/', icon: 'user' } },
  { id: 'article', view: 'Article', name: { 'zh-CN': '文章', 'en-US': 'Article' } },
  { id: 'missing', view: 'Missing', name: { 'zh-CN': '404', 'en-US': '404' } },
  { id: 'future', view: 'Future', name: { 'zh-CN': '计划中', 'en-US': 'Future' }, nav: { href: '/future/', icon: 'book' } },
  { id: 'draft', view: 'Draft', name: { 'zh-CN': '草稿', 'en-US': 'Draft' } },
];

const home = '<h1 class="identity-name">World &amp; Ink</h1><span class="portrait-crop"><img src="/portrait.webp" alt="Owner"></span>';

function nav(entries, language = 'zh-CN') {
  return `<nav class="main-nav">${entries.filter(entry => entry.nav).map(entry =>
    `<a href="${entry.nav.href}">${entry.name[language]}</a>`).join('')}</nav>`;
}

function page(template, main, { language = 'zh-CN', section = template, header = '' } = {}) {
  const id = template ? ` data-page-template="${template}"` : '';
  const active = section ? ` data-section="${section}"` : '';
  return `<!doctype html><html lang="${language}"><body${id}${active}><header>${header}</header><main>${main}</main></body></html>`;
}

async function fixture(t) {
  const temp = await realpath(tmpdir());
  const root = await mkdtemp(join(temp, 'backdrop-index-test-'));
  t.after(async () => {
    const isolated = await realpath(root);
    assert.equal(isolated, root);
    assert.equal(dirname(isolated), temp);
    await rm(isolated, { recursive: true });
  });
  const dist = join(root, 'dist');
  const stateFile = join(root, 'state', 'layout.json');

  async function write(relative, content) {
    const file = join(root, relative);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, content);
  }

  const writePage = (relative, html) => write(join('dist', relative), html);
  const writeCatalog = entries => write('src/config/site/page-templates.mjs', `export const pageTemplates = ${JSON.stringify(entries)};\n`);

  await Promise.all([
    writeCatalog(catalog),
    write('src/config/i18n/locales.mjs', "export const defaultLocale = 'zh-CN';\n"),
    writePage('index.html', page('home', home, { header: nav(catalog) })),
    writePage('us/index.html', page('home', home, { language: 'en-US', header: nav(catalog, 'en-US') })),
    writePage('blog/index.html', page('blog', '<h1>文章列表</h1>')),
    writePage('archive/index.html', page('archive', '<h1>归档</h1>')),
    writePage('links/index.html', page('links', '<h1>友链</h1>')),
    writePage('about/index.html', page('about', '<h1>关于</h1><img src="/portrait.webp" alt="Owner">')),
    writePage('blog/first/index.html', page('article', '<h1>第一篇</h1><img src="/images/dawn.webp" alt="Dawn">', { section: 'blog' })),
    writePage('notes/second/index.html', page('article', '<h1>第二篇</h1><img src="/images/dusk.webp" alt="Dusk">', { section: 'blog' })),
    writePage('us/blog/first/index.html', page('article', '<h1>First post</h1><img src="/images/dawn.webp" alt="Dawn">', { language: 'en-US', section: 'blog' })),
    writePage('404.html', page('missing', '<h1>找不到页面</h1>', { section: null })),
    writePage('us/404/index.html', page('missing', '<h1>Page not found</h1>', { language: 'en-US', section: null })),
    writePage('future/index.html', page(null, '<h1 data-page-template="future">Unpublished</h1>', { section: 'future' })),
  ]);

  return {
    dist, stateFile, writePage, writeCatalog,
    index: revision => buildIndex({ root, dist, stateFile, revision }),
  };
}

test('only explicit body templates enter the index and detail pages share a face across locales', async t => {
  const files = await fixture(t);
  const { byFile, scene } = await files.index('initial');

  assert.equal(byFile.get(join(files.dist, 'blog', 'index.html')), 'blog');
  assert.equal(byFile.get(join(files.dist, 'notes', 'second', 'index.html')), 'article');
  assert.equal(byFile.get(join(files.dist, 'us', 'blog', 'first', 'index.html')), 'article');
  assert.equal(byFile.has(join(files.dist, 'future', 'index.html')), false);
  assert.deepEqual(scene.layout.faces.map(face => face.key), catalog.slice(0, -2).map(template => template.id));
  for (const id of ['future', 'draft']) {
    assert.equal(Object.hasOwn(scene.materials, id), false);
    assert.equal(Object.hasOwn(scene.urls['zh-CN'], id), false);
  }

  assert.equal(scene.owner, 'World & Ink');
  assert.equal(scene.portrait, '/portrait.webp');
  assert.equal(scene.materials.about.imageCount, 0);
  assert.deepEqual(scene.materials.blog.headings, ['文章列表']);
  assert.deepEqual(scene.materials.article.headings, ['第一篇', '第二篇', 'First post']);
  assert.equal(scene.materials.article.imageCount, 2);
  assert.equal(scene.names['zh-CN'].article, '文章');
  assert.equal(scene.names['en-US'].article, 'Article');
  assert.equal(scene.urls['zh-CN'].article, '/blog/first/');
  assert.equal(scene.urls['en-US'].article, '/us/blog/first/');
  assert.equal(scene.urls['zh-CN'].missing, '/404.html');
  assert.equal(scene.urls['en-US'].missing, '/us/404/');
});

test('extra posts, navigation order and localized labels leave the stored layout bytes intact', async t => {
  const files = await fixture(t);
  const { scene: baseline } = await files.index('initial');
  const initialBytes = await readFile(files.stateFile);

  async function assertUnchangedLayout(scene) {
    assert.equal(scene.geometry, baseline.geometry);
    assert.equal(JSON.stringify(scene.layout), JSON.stringify(baseline.layout));
    assert.deepEqual(await readFile(files.stateFile), initialBytes);
  }

  await files.writePage('blog/third/index.html', page('article', '<h1>第三篇</h1><img src="/images/noon.webp" alt="Noon">', { section: 'blog' }));
  const { scene: morePosts } = await files.index('more-posts');
  assert.ok(morePosts.materials.article.headings.includes('第三篇'));
  assert.equal(morePosts.materials.article.imageCount, 3);
  assert.deepEqual(morePosts.materials.blog, baseline.materials.blog);
  assert.deepEqual(morePosts.names, baseline.names);
  await assertUnchangedLayout(morePosts);

  const ordered = [...catalog].reverse();
  await files.writeCatalog(ordered);
  await files.writePage('index.html', page('home', home, { header: nav(ordered) }));
  const { scene: reordered } = await files.index('reordered');
  assert.deepEqual(reordered.materials, morePosts.materials);
  assert.deepEqual(reordered.names, morePosts.names);
  await assertUnchangedLayout(reordered);

  const renamed = ordered.map(template => template.id === 'blog'
    ? { ...template, name: { ...template.name, 'en-US': 'Journal' } }
    : template);
  await files.writeCatalog(renamed);
  await files.writePage('us/index.html', page('home', home, { language: 'en-US', header: nav(renamed, 'en-US') }));
  const { scene: relabeled } = await files.index('relabeled');
  assert.equal(reordered.names['en-US'].blog, 'Blog');
  assert.equal(relabeled.names['en-US'].blog, 'Journal');
  assert.equal(relabeled.names['zh-CN'].blog, '博客');
  assert.deepEqual(relabeled.materials, reordered.materials);
  assert.deepEqual(relabeled.urls, reordered.urls);
  await assertUnchangedLayout(relabeled);
});

test('a face survives the removal of one translation and disappears with the last built page', async t => {
  const files = await fixture(t);
  await files.index('baseline');
  await files.writePage('future/index.html',page('future','<h1>展厅</h1>'));
  await files.writePage('us/future/index.html',page('future','<h1>Exhibition</h1>',{language:'en-US'}));
  const { scene: eight } = await files.index('published');
  assert.equal(eight.layout.faces.length,8);
  await unlink(join(files.dist,'future/index.html'));
  const { scene: translated } = await files.index('one-language');
  assert.equal(translated.geometry,eight.geometry);
  assert.equal(translated.urls['zh-CN'].future,'/us/future/');
  await unlink(join(files.dist,'us/future/index.html'));
  const { scene } = await files.index('unpublished');
  assert.equal(scene.layout.faces.length,7);
  assert.equal(scene.layout.faces.some(f => f.key === 'future'),false);
  assert.equal(Object.hasOwn(scene.materials,'future'),false);
  assert.equal(Object.hasOwn(scene.urls['en-US'],'future'),false);
});
