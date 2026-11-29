import { parse } from 'parse5';
import { materialThemes, representatives } from './themes.js';

export { chooseTheme } from './themes.js';

const internalOrigin = 'http://backdrop.invalid';
const excludedTags = new Set([
  'button', 'dialog', 'footer', 'form', 'iframe', 'input', 'md-focus-ring',
  'md-icon', 'md-icon-button', 'md-ripple', 'nav', 'noscript', 'script',
  'select', 'style', 'svg', 'template', 'textarea',
]);
const excludedClasses = new Set([
  'drawer-fallback', 'leading-art', 'portrait-crop', 'portrait-link',
  'profile-avatar', 'profile-socials', 'section-action', 'section-label',
  'stage-field', 'stage-scroll',
]);
const headings = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const bodyText = new Set(['blockquote', 'dd', 'figcaption', 'li', 'p', 'td']);
const linkBlocks = new Set(['article', 'aside', 'div', 'section', ...headings, ...bodyText]);
const cardClass = /^(?:card|[\w-]+-card|directory-item|archive-hit|friend-hit)$/u;

function excluded(node, attrs) {
  return excludedTags.has(node.tagName) || attrs.has('hidden') || attrs.has('inert')
    || attrs.has('data-backdrop-ignore') || attrs.get('aria-hidden') === 'true'
    || (attrs.get('class') || '').split(/\s+/u).some(name => excludedClasses.has(name));
}

function clean(value) {
  const text = (value || '').normalize('NFC').replace(/\s+/gu, ' ').trim();
  return text.length <= 180 ? text : [...text].slice(0, 176).join('') + '…';
}

function attributes(node) {
  return new Map(node.attrs?.map(({ name, value }) => [name, value]));
}

function textFrom(node) {
  if (node.nodeName === '#text') return node.value;
  if (excluded(node, attributes(node))) return '';
  if (node.tagName === 'br') return ' ';
  const content = (node.childNodes || []).map(textFrom).join('');
  return headings.has(node.tagName) || bodyText.has(node.tagName) ? ' ' + content + ' ' : content;
}

function findMain(node) {
  if (node?.tagName === 'main') return node;
  for (const child of node?.childNodes || []) {
    const main = findMain(child);
    if (main) return main;
  }
}

function webUrl(value, base) {
  if (!value?.trim() || value.trim().startsWith('#')) return;
  try {
    const href = new URL(value, base);
    if (href.protocol !== 'http:' && href.protocol !== 'https:') return;
    href.hash = '';
    href.username = href.password = '';
    return href.origin === base.origin ? href.pathname + href.search : href.href;
  } catch {
    return;
  }
}

function sourceKey(src) {
  return src?.split('?', 1)[0];
}

function addDate(list, value, label) {
  if (/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/u.test(value) || /^\d{4}-\d{2}-\d{2}T/u.test(value)) {
    list.push({ value, label: label || value });
  }
}

function imageSource(attrs, base) {
  const source = webUrl(attrs.get('src'), base);
  if (source) return source;
  const firstCandidate = attrs.get('srcset')?.trim().match(/^[^,\s]+/u)?.[0];
  return webUrl(firstCandidate, base);
}

function directoryLink(node, attrs) {
  if ((attrs.get('class') || '').split(/\s+/u).some(name => cardClass.test(name))) return true;
  let block = node.parentNode;
  while (block && block.tagName !== 'main' && !linkBlocks.has(block.tagName)) block = block.parentNode;
  if (!block || block.tagName === 'main') return false;
  const text = textFrom(block).replace(/\s+/gu, ' ').trim();
  const title = textFrom(node).replace(/\s+/gu, ' ').trim();
  if (!title) return !text && node.childNodes.some(child => child.tagName === 'img');
  if (text === title) return true;
  const item = block.tagName === 'li' || block.parentNode?.tagName === 'li';
  return item && text.startsWith(title) && /^\s*[—–:：·|]/u.test(text.slice(title.length));
}

export function extractMaterials(html, { url = '/', skipImages = [] } = {}) {
  const base = new URL(url, internalOrigin);
  const skipped = new Set(skipImages.map(value => sourceKey(webUrl(value, base))).filter(Boolean));
  const main = findMain(typeof html === 'string' ? parse(html) : html);
  const material = { headings: [], text: [], images: [], dates: [], links: [] };
  if (!main) return material;

  function walk(node, figure = false, hasText = false) {
    if (node.nodeName === '#text' && !hasText) {
      const value = clean(node.value);
      if (value) material.text.push(value);
      return;
    }
    const attrs = attributes(node);
    if (excluded(node, attrs)) return;
    const theme = attrs.get('data-backdrop-theme');
    if (!material.theme && materialThemes.includes(theme)) material.theme = theme;

    const isHeading = headings.has(node.tagName);
    const isText = bodyText.has(node.tagName);
    if (isHeading) {
      const value = clean(textFrom(node));
      if (value) {
        material.headings.push(value);
        if (node.tagName !== 'h1') addDate(material.dates, value, value);
      }
    } else if (isText && !hasText) {
      const value = clean(textFrom(node));
      if (value) material.text.push(value);
    } else if (node.tagName === 'time') {
      const value = attrs.get('datetime') || clean(textFrom(node));
      addDate(material.dates, value, clean(textFrom(node)));
    } else if (node.tagName === 'a' && attrs.get('role') !== 'button') {
      const href = webUrl(attrs.get('href'), base);
      const label = clean(textFrom(node)) || clean(attrs.get('aria-label'));
      if (href && label && href !== base.pathname + base.search) {
        material.links.push({ href, label, ...(directoryLink(node, attrs) ? { directory: true } : {}) });
      }
    } else if (node.tagName === 'img') {
      const src = imageSource(attrs, base);
      const alt = clean(attrs.get('alt'));
      const decorative = attrs.get('role') === 'presentation' || attrs.get('role') === 'none'
        || (attrs.get('alt') === '' && !figure && !attrs.has('data-backdrop-material'));
      if (src && !skipped.has(sourceKey(src)) && !decorative) material.images.push({ src, alt });
    }

    const collectText = hasText || isHeading || isText || node.tagName === 'time';
    for (const child of node.childNodes || []) walk(child, figure || node.tagName === 'figure', collectText);
  }

  walk(main);
  return material;
}

function unique(items, key, cap) {
  const values = new Map();
  for (const item of items) {
    const id = key(item);
    if (!values.has(id)) values.set(id, item);
    if (values.size >= cap) break;
  }
  return [...values.values()];
}

function mergeLinks(links) {
  const ordered = links.filter(link => link.directory).concat(links.filter(link => !link.directory));
  return unique(ordered, link => link.href, 24);
}

export function mergeMaterials(sources) {
  const theme = sources.find(source => materialThemes.includes(source.theme))?.theme;
  const collect = key => sources.flatMap(source => source[key] || []);
  const images = unique(collect('images'), item => item.src, Infinity);
  const dates = unique(collect('dates').sort((a, b) => a.value.localeCompare(b.value)), item => item.value, 48);
  return {
    headings: unique(collect('headings'), value => value, 32),
    text: unique(collect('text'), value => value, 28),
    images: representatives(images, 12),
    imageCount: images.length,
    dates,
    links: mergeLinks(collect('links')),
    ...(theme ? { theme } : {}),
  };
}
