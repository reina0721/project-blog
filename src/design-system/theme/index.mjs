import design from '../../config/design.ts';

export const theme = {
  seed: design.global.brandColor,
  interactionInk: design.global.interactiveTextColor,
  accentShade: '#091a4a',
  accentSeedPercent: 52,
  ink: design.global.textColor,
  muted: '#5a667c',
  paper: design.global.pageBackground,
  surface: design.global.cardBackground,
  outlineBase: '#e7ebf2',
  cardOutlineBase: '#e7ebf1',
  subduedTextBase: '#8a96a9',
  bodyTextBase: '#74829b',
  shadow: '#233355',
  tooltip: '#263047',
  stateHoverOpacity: .08,
  statePressOpacity: .12,
  gallery: {
    backdrop: 'rgb(13 16 23 / 96%)',
    surface: '#12151b',
    foreground: '#f4f6fb',
    focus: '#abc8ff',
    control: '#344461',
  },
};

// 通用字体族按 CSS 关键字输出；具体字体名称加引号，以便独立 SVG 也能使用。
const genericFamilies = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy',
  'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded', 'math', 'emoji', 'fangsong']);

function cssFontFamily(name) {
  if (genericFamilies.has(name)) return name;
  return "'" + name.replaceAll('\\', '\\\\').replaceAll("'", "\\'") + "'";
}

export const typography = {
  sans: design.global.fontFamilies.map(cssFontFamily).join(', '),
  label: { size: '14px', lineHeight: '20px', weight: 650 },
};
