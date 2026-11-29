import type { LocalizedText } from '../i18n';

type SocialLink = {
  label: LocalizedText;
  url: string;
  icon: string;
};

export const identity = {
  name: "Kansoku",
  nameLanguage: 'zh-CN',
  romanName: 'Reina',
  romanNameLanguage: 'en',
  brand: "Reina' Blog",
  sample: true,
  favicon: '/favicon.svg',
};

export const profile = {
  avatar: '',
  sampleAvatar: '/images/profile-qwq.jpg',
  socials: [] as SocialLink[],
  sampleSocials: [
    { label: 'GitHub', url: 'https://github.com/reina0721', icon: 'github' },
    { label: { 'zh-CN': '哔哩哔哩', 'en-US': 'Bilibili' }, url: 'https://www.bilibili.com/', icon: 'bilibili' },
  ] satisfies SocialLink[],
};
