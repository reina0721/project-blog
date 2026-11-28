import type { LocalizedText } from '../i18n';

export type Friend = {
  name: string;
  url: string;
  description?: LocalizedText;
  avatar?: string;
};

export const friends: Friend[] = [
  {
    name: '恬炘的小屋',
    url: 'https://blog.chacewebsite.cn/',
    description: {
      'zh-CN': '这不是一个很热闹的地方，更像一间小屋，灯开着，东西各自安放。',
      'en-US': 'A quiet little house, with the lights on and everything in its place.',
    },
  },
  // https://www.433200.xyz/
  {
    name: "Xiaotan's Blog",
    url: 'https://www.433200.xyz/',
    description: {
      'zh-CN': '24年认识的朋友，相识于QQBot。',
      'en-US': 'A friend I met in 2024, first encountered on QQBot.',
    },
  },
];

export const designReferences: Friend[] = [
  {
    name: 'Aira Café',
    url: 'https://aira.cafe/',
    description: { 'zh-CN': '很喜欢的设计站长', 'en-US': 'A site whose design I love.' },
  },
];
