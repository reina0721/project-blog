/** @satisfies {typeof import('./zh-CN.mjs').default} */
const messages = {
  site: { motto: 'Beyond the End' },
  common: {
    skip: 'Skip to content',
    brandHome: (brand) => `${brand} home`,
    mainNavigation: 'Main navigation', siteNavigation: 'Site navigation',
    openNavigation: 'Open navigation', closeNavigation: 'Close navigation',
    siteControls: 'Site controls',
    appearance: 'Appearance',
    appearanceMenu: (mode) => `Appearance · ${mode}`,
    themeAuto: 'Auto',
    themeLight: 'Light',
    themeDark: 'Dark',
    language: 'Language',
    languageMenu: (current) => `Language · ${current}`,
    languageFallbackHint: 'Blog index',
    switchLanguage: (language) => `Switch language to ${language}`,
    switchLanguageFallback: (language) => `No ${language} translation for this post; open ${language} blog`,
    routeProgress: 'Opening page',
    readingBack: { home: 'Back to recent posts', blog: 'Back to blog', archive: 'Back to archive' },
    socialAccounts: 'Social accounts', sampleSocials: 'Sample social links',
    sampleAccountLabel: (label) => `${label} homepage `,
    sampleAccountText: (label) => `${label} `,
  },
  nav: { home: 'Home', blog: 'Blog', archive: 'Archive', links: 'Links', about: 'About' },
  home: {
    knowOwner: (name) => `About ${name}`,
    visitBlog: 'Visit the blog', scrollLabel: 'Scroll', scrollToRecent: 'Scroll to recent posts', recent: 'Recent posts',
  },
  blog: {
    description: 'Browse posts, summaries, and categories by publication date.', heading: 'Browse posts',
    browseArchive: 'Browse by year', listLabel: 'Posts', empty: 'There are no posts yet.', sample: 'Sample',
    count: (count) => `${count} ${count === 1 ? 'post' : 'posts'}`,
  },
  archive: {
    description: 'Find posts by year and date.', heading: 'Browse by year', browseSummaries: 'Browse post summaries',
    count: (years, posts) => `${years} ${years === 1 ? 'year' : 'years'} · ${posts} ${posts === 1 ? 'post' : 'posts'}`,
  },
  links: {
    description: 'Browse personal sites from friends and the references that inspired this site.', heading: 'Site directory',
    empty: 'There are no sites listed here yet.',
    close: 'Back', visit: 'Visit Website', dialogLabel: 'Site details',
    count: (count) => `${count} ${count === 1 ? 'site' : 'sites'}`,
    openDetail: (name) => `View details for ${name}`,
  },
  about: { heading: 'Get to know me', identity: 'Profile' },
  article: {
    sample: 'Sample post', adjacent: 'Adjacent posts', newer: 'Newer post', older: 'Older post',
    newerLabel: (title) => `Newer post: ${title}`,
    olderLabel: (title) => `Older post: ${title}`,
    defaultCategory: 'Notes',
  },
  missing: {
    title: 'Page not found', heading: 'This page could not be found',
    description: 'There is no page at this address. Return home or look for the post in the archive.',
    home: 'Back home', archive: 'Browse the archive',
  },
  gallery: {
    title: 'Article gallery', toolbar: 'Image controls', preview: 'Original image preview', close: 'Close',
    expandImage: 'Enlarge image', diagram: 'Mermaid diagram',
    expand: (title) => `Enlarge image: ${title}`,
    controls: {
      'zoom-in': 'Zoom in', 'zoom-out': 'Zoom out', 'one-to-one': 'Actual size',
      'rotate-left': 'Rotate counterclockwise', 'rotate-right': 'Rotate clockwise',
      'flip-horizontal': 'Flip horizontally', 'flip-vertical': 'Flip vertically',
      reset: 'Reset', play: 'Autoplay', fullscreen: 'Full screen', thumbs: 'Thumbnails',
      close: 'Close', prev: 'Previous image', next: 'Next image',
    },
  },
};

export default messages;
