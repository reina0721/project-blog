export const navigation = [
  { key: 'home', href: '/', icon: 'home' },
  { key: 'blog', href: '/blog/', icon: 'book' },
  { key: 'archive', href: '/archive/', icon: 'archive' },
  { key: 'links', href: '/links/', icon: 'link' },
  { key: 'about', href: '/about/', icon: 'user' },
] as const;

export type Section = typeof navigation[number]['key'];
