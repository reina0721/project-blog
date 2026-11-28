import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import type { Locale } from './config/i18n';
import { collectionName, contentDirectory, localeEntries } from './config/i18n/locales.mjs';

const postSchema = z.object({
  title: z.string().min(1),
  date: z.coerce.date().transform((date) => date.toISOString().slice(0, 10)),
  category: z.string().optional(),
  summary: z.string().optional(),
  sample: z.boolean().default(false),
});
const pageSchema = z.object({ title: z.string() });

const postCollection = (locale: Locale) => defineCollection({
  loader: glob({ base: contentDirectory(locale, 'posts'), pattern: '**/*.md' }),
  schema: postSchema,
});
const pageCollection = (locale: Locale) => defineCollection({
  loader: glob({ base: contentDirectory(locale, 'pages'), pattern: '*.md' }),
  schema: pageSchema,
});

type LocalizedCollections = Record<`posts-${Locale}`, ReturnType<typeof postCollection>>
  & Record<`pages-${Locale}`, ReturnType<typeof pageCollection>>;

export const collections = Object.fromEntries(localeEntries.flatMap(([locale]) => [
  [collectionName(locale, 'posts'), postCollection(locale)],
  [collectionName(locale, 'pages'), pageCollection(locale)],
])) as LocalizedCollections;
