/** @typedef {import('../i18n/locales.mjs').Locale} Locale */
/** @typedef {'default' | 'auto' | 'gallery' | 'timeline' | 'connections' | 'type'} PageTemplateTheme */
/**
 * @typedef {object} PageTemplateDefinition
 * @property {string} id
 * @property {string} view File name in src/views, excluding .astro.
 * @property {Record<Locale, string>} name
 * @property {{ href: string, icon: string }} [nav]
 * @property {PageTemplateTheme} [theme]
 */

// Navigation follows catalog order. The evaluation layout tracks faces by stable ID.
/** @satisfies {readonly PageTemplateDefinition[]} */
export const pageTemplates = /** @type {const} */ ([
  { id: 'home', view: 'Home', name: { 'zh-CN': 'Home', 'en-US': 'Home' }, nav: { href: '/', icon: 'home' } },
  { id: 'blog', view: 'Blog', name: { 'zh-CN': 'Blog', 'en-US': 'Blog' }, nav: { href: '/blog/', icon: 'book' } },
  { id: 'archive', view: 'Archive', name: { 'zh-CN': 'Archive', 'en-US': 'Archive' }, nav: { href: '/archive/', icon: 'archive' } },
  { id: 'links', view: 'Links', name: { 'zh-CN': 'Links', 'en-US': 'Links' }, nav: { href: '/links/', icon: 'link' } },
  { id: 'about', view: 'About', name: { 'zh-CN': 'About', 'en-US': 'About' }, nav: { href: '/about/', icon: 'user' } },
  { id: 'article', view: 'Article', name: { 'zh-CN': 'Article', 'en-US': 'Article' } },
  { id: 'missing', view: 'Missing', name: { 'zh-CN': '404', 'en-US': '404' } },
]);

/** @typedef {(typeof pageTemplates)[number]['id']} PageTemplateId */

export const sectionTemplates = pageTemplates.filter(template => 'nav' in template);

/** @param {PageTemplateId} id */
export function getPageTemplate(id) {
  const template = pageTemplates.find(template => template.id === id);
  if (!template) throw new Error(`Unknown page template: ${id}`);
  return template;
}
