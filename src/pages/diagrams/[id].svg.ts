import type { APIRoute, GetStaticPaths } from 'astro';
import { localeEntries } from '../../config/i18n/locales.mjs';
import { getPages, getPosts } from '../../lib/content';

export const getStaticPaths = (async () => {
  // These content-addressed files can have incoming links from older articles.
  const published = import.meta.glob<string>('../../generated/mermaid/*.svg', {
    eager: true, query: '?raw', import: 'default',
  });
  const assets = new Map<string, string>();
  for (const [path, svg] of Object.entries(published)) {
    const id = path.split('/').pop()!.slice(0, -'.svg'.length);
    assets.set(id, svg);
  }

  if (import.meta.env.DEV) {
    // Preview edits before diagrams:generate has written the SVG to disk.
    const collections = await Promise.all(localeEntries.flatMap(([locale]) => [getPosts(locale), getPages(locale)]));
    for (const entry of collections.flat()) {
      const metadata = entry.rendered?.metadata?.frontmatter as { articleDiagramAssets?: Record<string, string> } | undefined;
      for (const [id, svg] of Object.entries(metadata?.articleDiagramAssets ?? {})) assets.set(id, svg);
    }
  }

  return Array.from(assets, ([id, svg]) => ({ params: { id }, props: { svg } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) => new Response(props.svg, {
  headers: { 'Content-Type': 'image/svg+xml; charset=utf-8' },
});
