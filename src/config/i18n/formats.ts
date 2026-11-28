import type { Locale } from './index';
import { timeZone } from './locales.mjs';

type DateStyle = 'full' | 'short';
type DateFormatter = (isoDate: string) => string;

const englishDates = {
  full: new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone }),
  short: new Intl.DateTimeFormat('en-US', { month: 'numeric', day: 'numeric', timeZone }),
};

const dates: Record<Locale, Record<DateStyle, DateFormatter>> = {
  'zh-CN': {
    full: (isoDate) => isoDate.replaceAll('-', '.'),
    short: (isoDate) => isoDate.slice(5).replace('-', '.'),
  },
  'en-US': {
    full: (isoDate) => englishDates.full.format(new Date(isoDate)),
    short: (isoDate) => englishDates.short.format(new Date(isoDate)),
  },
};

export const formatDate = (isoDate: string, locale: Locale, style: DateStyle = 'full') => dates[locale][style](isoDate);
