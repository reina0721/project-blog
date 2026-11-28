import { getCollection, getEntry, type CollectionEntry } from 'astro:content';
import { collectionName, contentDirectory, defaultLocale } from '../config/i18n/locales.mjs';
import type { Locale } from '../config/i18n';

export { formatDate } from '../config/i18n/formats';

export type Post = CollectionEntry<ReturnType<typeof collectionName<Locale, 'posts'>>>;

export async function getPosts(locale: Locale = defaultLocale): Promise<Post[]> {
  return (await getCollection(collectionName(locale, 'posts'))).sort((a, b) =>
    b.data.date.localeCompare(a.data.date) || a.id.localeCompare(b.id, locale),
  );
}

export function postTranslationKey(post: Post, locale: Locale) {
  const directory = `${contentDirectory(locale, 'posts')}/`;
  if (!post.filePath?.startsWith(directory)) {
    throw new Error(`Missing localized Markdown path for ${locale} post: ${post.id}`);
  }
  return post.filePath.slice(directory.length);
}

export const getPages = (locale: Locale) => getCollection(collectionName(locale, 'pages'));
export const getContentPage = (locale: Locale, id: string) => getEntry(collectionName(locale, 'pages'), id);

export function titleTransition(id: string) {
  const safeId = id.replace(/[^a-z0-9-]/giu, (char) => '_' + char.codePointAt(0)!.toString(16) + '_');
  return 'a-title-' + safeId;
}
