import { defaultLocale, localeEntries } from './locales.mjs';
import zhCN from './messages/zh-CN.mjs';
import enUS from './messages/en-US.mjs';

/** @typedef {keyof typeof import('./locales.mjs').locales} Locale */

/** @type {Record<Locale, typeof zhCN>} */
const messages = { 'zh-CN': zhCN, 'en-US': enUS };

/** @param {Locale} locale */
export const getMessages = (locale = defaultLocale) => messages[locale];

export function validateMessages() {
  /** @param {unknown} reference @param {unknown} translation @param {string} path */
  function check(reference, translation, path) {
    if (typeof reference !== typeof translation || !translation) throw new Error(`Missing or invalid UI message: ${path}`);
    if (typeof reference !== 'object' || reference === null || typeof translation !== 'object') return;

    for (const [key, value] of Object.entries(reference)) {
      check(value, Reflect.get(translation, key), `${path}.${key}`);
    }
    for (const key of Object.keys(translation)) {
      if (!Object.hasOwn(reference, key)) throw new Error(`Unknown UI message: ${path}.${key}`);
    }
  }

  for (const [locale] of localeEntries) check(messages[defaultLocale], messages[locale], locale);
}
