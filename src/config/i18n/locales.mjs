export const locales = /** @type {const} */ ({
  'zh-CN': { prefix: '', contentDirectory: '', label: '简体中文' },
  'en-US': { prefix: 'us', contentDirectory: 'us', label: 'English' },
});

export const defaultLocale = /** @type {const} */ ('zh-CN');
export const timeZone = 'UTC';

/** @typedef {keyof typeof locales} Locale */

export const localeEntries = /** @type {[Locale, (typeof locales)[Locale]][]} */ (Object.entries(locales));

export function validateLocales() {
  const prefixes = new Set();
  const directories = new Set();
  const slug = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/u;
  const reservedPrefixes = new Set(['404', 'diagrams']);
  const reservedDirectories = new Set(['posts', 'pages']);
  if (!Object.hasOwn(locales, defaultLocale)) throw new Error(`Default locale is not registered: ${defaultLocale}`);

  for (const [locale, { prefix, contentDirectory: directory, label }] of localeEntries) {
    if (Intl.getCanonicalLocales(locale)[0] !== locale || !label.trim()) {
      throw new Error(`Invalid locale registration: ${locale}`);
    }
    if ((locale === defaultLocale ? prefix !== '' : !slug.test(prefix)) || reservedPrefixes.has(prefix) || prefixes.has(prefix)) {
      throw new Error(`Invalid or duplicate URL prefix for ${locale}: ${prefix}`);
    }
    if ((directory && !slug.test(directory)) || reservedDirectories.has(directory) || directories.has(directory)) {
      throw new Error(`Invalid or duplicate content directory for ${locale}: ${directory}`);
    }
    prefixes.add(prefix);
    directories.add(directory);
  }
}

/** @param {string} path - A path relative to src/content, without a leading slash. */
export function localeForContentPath(path) {
  return localeEntries.find(([, { contentDirectory }]) => contentDirectory && path.startsWith(`${contentDirectory}/`))?.[0]
    ?? localeEntries.find(([, { contentDirectory }]) => !contentDirectory)?.[0]
    ?? defaultLocale;
}

/** @param {Locale} locale @param {'posts' | 'pages'} collection */
export function contentDirectory(locale, collection) {
  const directory = locales[locale].contentDirectory;
  return `src/content/${directory ? `${directory}/` : ''}${collection}`;
}

/** @template {Locale} L @template {'posts' | 'pages'} C @param {L} locale @param {C} collection */
export function collectionName(locale, collection) {
  return /** @type {const} */ (`${collection}-${locale}`);
}
