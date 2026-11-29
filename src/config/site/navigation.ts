import { sectionTemplates } from './page-templates.mjs';

export const navigation = sectionTemplates.map(({ id, nav }) => ({ key: id, ...nav }));

export type Section = typeof navigation[number]['key'];
