import type { AstroUserConfig } from 'astro';
import { satteri } from '@astrojs/markdown-satteri';
import { designStyles } from './src/design-system/build/vite.mjs';
import { defaultLocale, localeEntries, validateLocales } from './src/config/i18n/locales.mjs';
import { validateMessages } from './src/config/i18n/messages.mjs';
import { angularRipple } from './src/lib/angular-ripple-build.mjs';
import { createMermaidFigures } from './src/lib/mermaid-build.mjs';

validateLocales();
validateMessages();

const siteUrl: unknown = Reflect.get(process.env, 'SITE_URL');

export default {
  output: 'static',
  site: typeof siteUrl === 'string' && siteUrl ? siteUrl : undefined,
  trailingSlash: 'always',
  prerenderConflictBehavior: 'error',
  i18n: {
    defaultLocale,
    locales: localeEntries.map(([locale, { prefix }]) => prefix ? { path: prefix, codes: [locale] } : locale),
    routing: 'manual',
  },
  markdown: {
    syntaxHighlight: { type: 'shiki', excludeLangs: ['math', 'mermaid'] },
    shikiConfig: {
      themes: { light: 'github-light', dark: 'github-dark' },
    },
  },
  integrations: [{
    name: 'design-system',
    hooks: {
      'astro:config:setup': ({ addWatchFile }) => {
        addWatchFile(new URL('./src/config/design.ts', import.meta.url));
      },
    },
  }, {
    name: 'mermaid-figures',
    hooks: {
      'astro:config:setup': async ({ command, updateConfig }) => {
        const mode = process.env.BLOG_GENERATE_MERMAID === '1' ? 'generate' :
          command === 'dev' ? 'dev' : 'prebuilt';
        const figures = await createMermaidFigures(mode);
        updateConfig({ markdown: { processor: satteri({ hastPlugins: [figures] }) } });
      },
    },
  }],
  vite: { plugins: [designStyles(), angularRipple()] },
} satisfies AstroUserConfig;
