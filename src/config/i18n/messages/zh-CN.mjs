export default {
  site: { motto: 'Beyond the End' },
  common: {
    skip: '跳到正文',
    /** @param {string} brand */
    brandHome: (brand) => `${brand}主页`,
    mainNavigation: '主导航', siteNavigation: '站点导航',
    openNavigation: '打开导航', closeNavigation: '关闭导航',
    siteControls: '站点功能',
    appearance: '外观',
    /** @param {string} mode */
    appearanceMenu: (mode) => `外观 · ${mode}`,
    themeAuto: '自动',
    themeLight: '浅色',
    themeDark: '深色',
    language: '语言',
    /** @param {string} current */
    languageMenu: (current) => `语言 · ${current}`,
    languageFallbackHint: '前往博客',
    /** @param {string} language */
    switchLanguage: (language) => `切换语言至${language}`,
    /** @param {string} language */
    switchLanguageFallback: (language) => `当前文章暂无${language}译稿，前往${language}博客`,
    routeProgress: '正在打开页面',
    readingBack: { home: '返回最近文章', blog: '返回博客', archive: '返回归档' },
    socialAccounts: '社区账号', sampleSocials: '示例社区入口',
    /** @param {string} label */
    sampleAccountLabel: (label) => `${label} 平台首页`,
    /** @param {string} label */
    sampleAccountText: (label) => `${label}`,
  },
  nav: { home: 'Home', blog: 'Blog', archive: 'Archive', links: 'Links', about: 'About' },
  home: {
    /** @param {string} name */
    knowOwner: (name) => `了解${name}`,
    visitBlog: '进入博客', scrollLabel: 'SCROLL', scrollToRecent: '向下查看最近文章', recent: '最近文章',
  },
  blog: {
    description: '按发表时间浏览文章、摘要与分类。', heading: '浏览文章',
    browseArchive: '按年份查找', listLabel: '文章列表', empty: '这里还没有文章。', sample: '样稿',
    /** @param {number} count */
    count: (count) => `${count} 篇`,
  },
  archive: {
    description: '按年份和日期查找文章。', heading: '按年份查找', browseSummaries: '浏览文章摘要',
    /** @param {number} years @param {number} posts */
    count: (years, posts) => `${years} 个年份 · ${posts} 篇`,
  },
  links: {
    description: '浏览好友的个人站点与本站的设计参考。', heading: '站点目录',
    empty: '没有一个朋友，好可怜。',
    close: '返回', visit: '访问站点', dialogLabel: '站点详情',
    /** @param {number} count */
    count: (count) => `${count} 个站点`,
    /** @param {string} name */
    openDetail: (name) => `查看 ${name} 的站点详情`,
  },
  about: { heading: '认识我', identity: '身份' },
  article: {
    sample: '示范文章', adjacent: '相邻文章', newer: '较新一篇', older: '较早一篇',
    /** @param {string} title */
    newerLabel: (title) => `较新一篇，${title}`,
    /** @param {string} title */
    olderLabel: (title) => `较早一篇，${title}`,
    defaultCategory: '手记',
  },
  missing: {
    title: '页面未找到', heading: '找不到这一页',
    description: '这个地址没有对应的页面。可以回到主页，或在归档里查找文章。',
    home: '返回主页', archive: '查看归档',
  },
  gallery: {
    title: '文章图廊', toolbar: '图片工具', preview: '原图预览', close: '关闭',
    expandImage: '放大查看图片', diagram: 'Mermaid 图表',
    /** @param {string} title */
    expand: (title) => `放大查看，${title}`,
    controls: {
      'zoom-in': '放大', 'zoom-out': '缩小', 'one-to-one': '原始比例',
      'rotate-left': '逆时针旋转', 'rotate-right': '顺时针旋转',
      'flip-horizontal': '水平翻转', 'flip-vertical': '垂直翻转',
      reset: '重置', play: '自动播放', fullscreen: '全屏', thumbs: '缩略图',
      close: '关闭', prev: '上一张', next: '下一张',
    },
  },
};
