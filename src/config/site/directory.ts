import type { LocalizedText } from '../i18n';

export type Friend = {
  /** 卡片右上角标签显示的短名/昵称；未单独填写 title 时也作为站点主标题。 */
  name: string;
  /** 可选：悬浮信息卡与详情弹窗中展示的完整站点标题。 */
  title?: LocalizedText;
  /** 站点链接。 */
  url: string;
  /** 可选：站点简介或标语（悬浮信息卡与弹窗副标题展示）。 */
  description?: LocalizedText;
  /** 可选：站主个人留言或结识备注（仅在点击打开的详情弹窗引用块中展示）。 */
  note?: LocalizedText;
  /** 可选：站点头像或封面图片路径/链接；留空时展示柔和主题色首字封面。 */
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
    avatar: "https://www.433200.xyz/attach/avatar-220.webp"
  },
];

export const designReferences: Friend[] = [
  {
    name: 'Aira Café',
    url: 'https://aira.cafe/',
    description: { 'zh-CN': '很喜欢的设计站长', 'en-US': 'A site whose design I love.' },
  },
];
