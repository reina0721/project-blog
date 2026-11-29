import type { AstroComponentFactory } from 'astro/runtime/server/index.js';
import { getPageTemplate, type PageTemplateId } from '../config/site/page-templates.mjs';

const views = import.meta.glob<AstroComponentFactory>('../views/*.astro', { eager: true, import: 'default' });

export function getPageView(id: PageTemplateId) {
  const { view } = getPageTemplate(id);
  const file = `../views/${view}.astro`;
  if (!views[file]) throw new Error(`Could not find ${file} for page template ${id}.`);
  return views[file];
}
