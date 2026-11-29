import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'parse5';
import { buildRevision } from '../build-revision.mjs';
import { capturePaper, closeCaptureBrowser } from './capture.mjs';

const host = '127.0.0.1';
const port = Number(process.argv[2] ?? '4328');
const root = resolve(process.env.FUSION_PROJECT_ROOT || fileURLToPath(new URL('../../', import.meta.url)));
const dist = join(root, 'dist');
const assetRoot = '/__fusion/';
const plates = join(tmpdir(), 'fusion-work-plates');
const plateNames = new Set([
  'metadata.json', 'work.png', 'base.png', 'about.png', 'about-art.png', 'about-copy.png',
  'work-header.png', 'about-header.png', 'exit.webp', 'base-motion.webp', 'about-motion.webp',
]);
const assets = new Map([
  'transitions.css', 'transitions.js', 'controls.css', 'controls.js',
  'header-selection.css', 'header-selection.js', 'article-title.js',
  'work-transition.js', 'work-transition.css', 'center-reveal.js', 'work-field.js', 'work-study.js', 'work-study.css',
].map(file => [
  assetRoot + file, new URL(file, import.meta.url),
]));
// Astro keeps modules from the first visit alive across client navigations.
// An already-open tab needs one document load when the renderer is replaced.
const hash = createHash('sha256');
for (const asset of await Promise.all([...assets.values()].map(file => readFile(file)))) hash.update(asset);
const revision = JSON.stringify(hash.digest('hex').slice(0, 16));
const injection = '<script data-astro-rerun>'
  + `if(document.readyState==="loading"){window.fusionPreviewRevision=${revision}}`
  + `else if(window.fusionPreviewRevision!==${revision}){location.reload()}`
  + '</script><link rel="stylesheet" href="/__fusion/transitions.css">'
  + '<script type="module" src="/__fusion/transitions.js"></script>';
const types = new Map([
  ['.avif', 'image/avif'], ['.css', 'text/css; charset=utf-8'],
  ['.gif', 'image/gif'], ['.html', 'text/html; charset=utf-8'],
  ['.ico', 'image/x-icon'], ['.jpeg', 'image/jpeg'], ['.jpg', 'image/jpeg'],
  ['.js', 'text/javascript; charset=utf-8'], ['.json', 'application/json; charset=utf-8'],
  ['.mp4', 'video/mp4'], ['.png', 'image/png'], ['.svg', 'image/svg+xml'],
  ['.webm', 'video/webm'], ['.webp', 'image/webp'], ['.woff', 'font/woff'],
  ['.woff2', 'font/woff2'],
]);
const plain = 'text/plain; charset=utf-8';

async function existingFile(path) {
  try {
    const entry = await stat(path);
    if (entry.isDirectory()) return existingFile(join(path, 'index.html'));
    if (entry.isFile()) return path;
  } catch (error) {
    if (!['ENOENT', 'ENOTDIR'].includes(error.code)) throw error;
  }
}

function attr(node, name) {
  return node?.attrs.find(attribute => attribute.name === name)?.value;
}

function pagePath(file) {
  const parts = relative(dist, file).split(sep);
  if (parts.at(-1) === 'index.html') parts[parts.length - 1] = '';
  return '/' + parts.map(encodeURIComponent).join('/');
}

async function loadBuild(revision) {
  function definition(path) {
    const url = pathToFileURL(join(root, path));
    url.searchParams.set('build', revision);
    return import(url.href);
  }

  const [{ pageTemplates }, { locales, defaultLocale }] = await Promise.all([
    definition('src/config/site/page-templates.mjs'),
    definition('src/config/i18n/locales.mjs'),
  ]);
  const templateIds = new Set(pageTemplates.map(template => template.id));
  const entries = await readdir(dist, { recursive: true, withFileTypes: true });
  const files = entries.filter(entry => entry.isFile() && entry.name.endsWith('.html'))
    .map(entry => join(entry.parentPath, entry.name)).sort();
  const pages = new Map();
  const samples = Object.create(null);
  const missing = new Map();

  for (const file of files) {
    const source = await readFile(file, 'utf8');
    const document = parse(source, { sourceCodeLocationInfo: true });
    const html = document.childNodes.find(node => node.nodeName === 'html');
    const body = html?.childNodes.find(node => node.nodeName === 'body');
    const head = html?.childNodes.find(node => node.nodeName === 'head');
    const id = attr(body, 'data-page-template');
    if (!id) continue;
    if (!templateIds.has(id)) throw new Error(`Built page ${file} uses an unknown template: ${id}`);
    const lang = attr(html, 'lang') || defaultLocale;
    const marker = html.sourceCodeLocation.startTag.endOffset - 1;
    const scripts = head.sourceCodeLocation.endTag.startOffset;
    const href = pagePath(file);
    const content = source.slice(0, marker) + ' data-fusion-preview'
      + source.slice(marker, scripts) + injection + source.slice(scripts);
    pages.set(href, { id, content, source });
    (samples[lang] ??= Object.create(null))[id] ??= href;
    if (id === 'missing') missing.set(locales[lang]?.prefix || '', href);
  }

  if (!pages.size) throw new Error('Rebuild the blog to generate pages with data-page-template.');
  const routes = Object.fromEntries(Object.entries(samples).map(([lang, paths]) => [lang,
    Object.fromEntries(pageTemplates.filter(({ id }) => paths[id]).map(({ id, name }) => [
      id, { href: paths[id], label: name[lang] || name[defaultLocale] || id },
    ])),
  ]));
  return { revision, pages, missing, routes: JSON.stringify(routes) };
}

let latest;
let loading;
async function site() {
  const revision = await buildRevision(dist,latest?.revision);
  if (latest?.revision === revision) return latest;
  if (loading) {
    await loading;
    return site();
  }
  loading = loadBuild(revision);
  try {
    latest = await loading;
    return latest;
  } finally {
    loading = undefined;
  }
}

function send(request, response, status, type, content) {
  response.writeHead(status, { 'Cache-Control': 'no-store', 'Content-Type': type });
  response.end(request.method === 'HEAD' ? undefined : content);
}

async function paper(query) {
  const { pages, missing, revision } = await site();
  const href = query.get('href') ?? '';
  let key = pages.has(href) ? href : href + '/';
  if (!pages.has(key) && /^\/(?!\/)[^?#\\]*$/.test(href) && !href.startsWith(assetRoot) && !extname(href)) {
    key = missing.get(href.split('/')[1]) || missing.get('');
  }
  if (!pages.has(key)) throw new RangeError('Choose a built page from the preview.');
  return capturePaper({
    origin: `http://${host}:${port}`, href: key, revision,
    width: Number(query.get('w')), height: Number(query.get('h')),
    dpr: Number(query.get('dpr') ?? 1), layer: query.get('layer') ?? 'full',
    scrollX: Number(query.get('x') ?? 0), scrollY: Number(query.get('y') ?? 0),
  });
}

await site();
const server = createServer(async (request, response) => {
  const reply = (status, type, body) => send(request, response, status, type, body);
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.setHeader('Allow', 'GET, HEAD');
    return reply(405, plain, 'Use GET or HEAD.');
  }

  let pathname, query;
  try {
    const url = new URL(request.url ?? '/', `http://${host}`);
    pathname = decodeURIComponent(url.pathname);
    query = url.searchParams;
  } catch {
    return reply(400, plain, 'Invalid request path.');
  }
  const parts = pathname.split('/').filter(Boolean);
  if (/[\\:\u0000-\u001f]/u.test(pathname) || parts.some(part => /[. ]$/u.test(part))) {
    return reply(400, plain, 'Invalid request path.');
  }

  try {
    const asset = assets.get(pathname);
    if (asset) return reply(200, types.get(extname(pathname)), await readFile(asset));
    if (pathname === assetRoot + 'routes.json') return reply(200, types.get('.json'), (await site()).routes);
    if (pathname === assetRoot + 'paper.png') {
      try {
        return reply(200, types.get('.png'), await paper(query));
      } catch (error) {
        if (error instanceof RangeError) return reply(400, plain, error.message);
        throw error;
      }
    }
    const plate = /^\/__fusion\/plates\/(mobile\/)?([\w.-]+)$/.exec(pathname);
    if (plate && plateNames.has(plate[2])) {
      try {
        return reply(200, types.get(extname(pathname)), await readFile(join(plates, plate[1] || '', plate[2])));
      } catch (error) {
        if (error.code === 'ENOENT') return reply(404, plain, 'Generate reference plates with node research/fusion/sample-work-plates.mjs');
        throw error;
      }
    }
    if (pathname.startsWith(assetRoot)) return reply(404, plain, 'Preview asset not found.');
    if (/^\/work\/m-lettre-infinie\/?$/.test(pathname)
        || (/^\/about\/?$/.test(pathname) && query.get('study') === 'work')) {
      return reply(200, types.get('.html'), await readFile(new URL('work-study.html', import.meta.url)));
    }

    const file = await existingFile(join(dist, ...parts));
    const extension = extname(file || pathname).toLowerCase();
    const type = types.get(extension) || 'application/octet-stream';
    if (file && extension !== '.html') return reply(200, type, await readFile(file));
    const { pages, missing } = await site();
    const page = pages.get(file ? pagePath(file) : missing.get(parts[0]) || missing.get(''));
    if (page) return reply(page.id === 'missing' || !file ? 404 : 200, types.get('.html'),
      query.get('__fusion_capture') === '1' ? page.source : page.content);
    if (file) return reply(200, type, await readFile(file));
    return reply(404, plain, 'Page not found.');
  } catch (error) {
    console.error(error);
    return reply(500, plain, 'Could not load the fusion preview.');
  }
}).listen(port, host, () => console.log(`Fusion preview: http://${host}:${port}/`));

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    server.close();
    void closeCaptureBrowser().finally(() => process.exit(0));
  });
}
