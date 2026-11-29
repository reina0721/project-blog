import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'parse5';
import { extractMaterials, mergeMaterials } from './materials.mjs';
import { evolveLayout } from './layout.js';

async function* htmlFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries.sort((a,b) => a.name.localeCompare(b.name, 'en'))) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* htmlFiles(path);
    else if (entry.isFile() && entry.name.endsWith('.html')) yield path;
  }
}

function attr(node, name) {
  return node?.attrs?.find(a => a.name === name)?.value;
}

function first(node, predicate) {
  if (predicate(node)) return node;
  for (const child of node?.childNodes ?? []) {
    const match = first(child, predicate);
    if (match) return match;
  }
}

function plainText(node) {
  return node?.value ?? (node?.childNodes ?? []).map(plainText).join('');
}

function byClass(name) {
  return node => attr(node, 'class')?.split(/\s+/u).includes(name);
}

export async function readLayout(file) {
  try { return JSON.parse(await readFile(file, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}

export async function saveLayout(file, state) {
  await mkdir(dirname(file), { recursive: true });
  const temp = file + '.' + randomUUID() + '.tmp';
  await writeFile(temp, JSON.stringify(state, null, 2) + '\n');
  await rename(temp, file);
}

export async function buildIndex({ root, dist, revision, stateFile }) {
  const catalog = pathToFileURL(join(root, 'src/config/site/page-templates.mjs'));
  catalog.searchParams.set('build', revision);
  const { pageTemplates } = await import(catalog.href);
  const localeFile = pathToFileURL(join(root, 'src/config/i18n/locales.mjs'));
  localeFile.search = catalog.search;
  const { defaultLocale, locales = {} } = await import(localeFile.href);
  const definitions = new Map(pageTemplates.map(t => [t.id, t]));
  if (definitions.size !== pageTemplates.length) throw new Error('Duplicate template ID in page catalog.');
  const pages = [];
  const byFile = new Map();
  const missingFiles = new Map();
  const homepage = await readFile(join(dist, 'index.html'), 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return '';
  });
  const home = parse(homepage);
  const owner = plainText(first(home, byClass('identity-name'))).trim();
  const crop = first(home, byClass('portrait-crop'));
  const portrait = crop && attr(first(crop, n => n.tagName === 'img'), 'src');
  for await (const path of htmlFiles(dist)) {
    const doc = parse(await readFile(path, 'utf8'));
    const html = first(doc, n => n.tagName === 'html');
    const body = html?.childNodes.find(n => n.tagName === 'body');
    const id = attr(body, 'data-page-template');
    if (!id) continue;
    if (!definitions.has(id)) throw new Error(`Built page ${path} has unknown template ${id}.`);
    const parts = relative(dist, path).split(sep);
    if (parts.at(-1) === 'index.html') parts[parts.length - 1] = '';
    const url = '/' + parts.map(encodeURIComponent).join('/');
    const lang = attr(html, 'lang') || defaultLocale;
    byFile.set(path, id);
    if (id === 'missing') missingFiles.set(locales[lang]?.prefix ?? '',path);
    pages.push({ id, lang, url, material: extractMaterials(doc, { url, skipImages: portrait ? [portrait] : [] }) });
  }
  if (!pages.length) throw new Error('No built pages with data-page-template. Run pnpm build first.');
  pages.sort((a,b) => Number(b.lang === defaultLocale) - Number(a.lang === defaultLocale)
    || a.url.localeCompare(b.url, 'en'));
  const sources = new Map();
  const urls = Object.create(null);
  const names = Object.create(null);
  const fallbackUrls = Object.create(null);
  for (const {id, lang, url, material} of pages) {
    (urls[lang] ??= Object.create(null))[id] ??= url;
    fallbackUrls[id] ??= url;
    if (!sources.has(id)) sources.set(id, []);
    sources.get(id).push(material);
  }
  const materials = Object.create(null);
  const active = pageTemplates.filter(t => sources.has(t.id));
  for (const {id, theme, name} of active) {
    materials[id] = mergeMaterials(sources.get(id));
    if (theme && theme !== 'auto' && theme !== 'default') materials[id].theme = theme;
    for (const lang of Object.keys(urls)) {
      (names[lang] ??= Object.create(null))[id] = name[lang] ?? name[defaultLocale] ?? id;
      urls[lang][id] ??= fallbackUrls[id];
    }
  }
  const previous = await readLayout(stateFile);
  const layout = evolveLayout(active.map(t => t.id), previous);
  const layoutKey = JSON.stringify(layout);
  if (JSON.stringify(previous) !== layoutKey) await saveLayout(stateFile, layout);
  const geometry = createHash('sha256').update(layoutKey).digest('hex');
  return { byFile, missingFiles, scene: { revision, geometry, layout, materials, names, urls, defaultLocale, owner, portrait } };
}
