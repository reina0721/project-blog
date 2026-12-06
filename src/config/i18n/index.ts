import { navigation, type Section } from '../site/navigation';
import { defaultLocale, localeEntries, locales } from './locales.mjs';

export { defaultLocale, localeEntries, locales };
export { getMessages } from './messages.mjs';

export type Locale = keyof typeof locales;
export type { Section };
export type LocaleLink = { locale: Locale; href: string };
export type LocaleOption = {
  locale: Locale;
  label: string;
  href: string;
  current: boolean;
  fallback: boolean;
};
export type LocalizedText = string | Partial<Record<Locale, string>>;

export function localizedValue(value: LocalizedText | undefined, locale: Locale) {
  return typeof value === 'string' ? value : value?.[locale] ?? value?.[defaultLocale];
}

function resolveLocale(pathname: string) {
  const segments = pathname.split('/');
  const match = localeEntries.find(([, { prefix }]) => prefix && prefix === segments[1]);
  if (!match) return { locale: defaultLocale, pathname } as const;
  return { locale: match[0], pathname: '/' + segments.slice(2).join('/') };
}

export const getLocaleFromPath = (pathname: string) => resolveLocale(pathname).locale;

export function localizeHref(href: string, locale: Locale): string {
  if (!href.startsWith('/') || href.startsWith('//')) return href;
  const { prefix } = locales[locale];
  const boundary = href.search(/[?#]/);
  const pathname = boundary < 0 ? href : href.slice(0, boundary);
  const suffix = boundary < 0 ? '' : href.slice(boundary);
  const base = resolveLocale(pathname).pathname;
  return (prefix ? `/${prefix}${base}` : base) + suffix;
}

export function sectionHref(section: Section, locale: Locale): string {
  const navItem = navigation.find((item) => item.key === section);
  if (!navItem) throw new Error(`Unknown site section: ${section}`);
  return localizeHref(navItem.href, locale);
}

export const missingHref = (locale: Locale) => locale === defaultLocale ? '/404.html' : localizeHref('/404/', locale);

export function localizedPostHref(slug: string, locale: Locale): string {
  return sectionHref('blog', locale) + slug.split('/').map(encodeURIComponent).join('/') + '/';
}

export function buildLocaleOptions(
  currentLocale: Locale,
  localeLinks: LocaleLink[],
  fallbackSection: Section = 'blog',
): LocaleOption[] {
  const byLocale = new Map(localeLinks.map((link) => [link.locale, link.href]));
  return localeEntries.map(([language, meta]) => {
    const directHref = byLocale.get(language);
    return {
      locale: language,
      label: meta.label,
      href: directHref ?? sectionHref(fallbackSection, language),
      current: language === currentLocale,
      fallback: !directHref,
    };
  });
}

export type SiteRoute = { locale: Locale; section?: Section; slug?: string };

export function getRoute(pathname: string): SiteRoute {
  const { locale, pathname: base } = resolveLocale(pathname);
  const route = base.replace(/\/+$/, '') + '/';
  const section = navigation.find((item) => item.href === route)?.key;
  if (section) return { locale, section };
  const blog = sectionHref('blog', defaultLocale);
  if (route.startsWith(blog)) {
    try {
      const slug = route.slice(blog.length, -1).split('/').map(decodeURIComponent).join('/');
      return { locale, section: 'blog', slug };
    } catch {
      return { locale };
    }
  }
  return { locale };
}
