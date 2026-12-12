import design from '../../config/design.ts';
import { drawer, iconSizes, media, motion, theme, typography } from '../index.mjs';

const px = value => `${value}px`;
const ms = value => `${value}ms`;
const rem = defaultPixels => `${defaultPixels / 16}rem`;

const { global: appearance, home, article, links, gallery } = design;
const { titleHover, blogList, body } = article;
const titleHoverColors = { theme: 'var(--display-ink)', inherit: 'var(--action-ink)' };
const { min: proseMin, max: proseMax } = body.fontSizePx;
const proseRange = proseMax - proseMin;
// 在配置的最小和最大字号之间，按视口宽度平滑调整字号。
const proseFluidSize = `clamp(${rem(proseMin)}, ${rem(proseMin - proseRange * .4)} + ${proseRange * .11}vw, ${rem(proseMax)})`;
const dark = theme.dark;

const variables = {
  'blue': theme.seed,
  'section-icon-color': appearance.sectionIconColor,
  'strong-blue': `color-mix(in srgb, var(--blue) ${theme.accentSeedPercent}%, ${theme.accentShade})`,
  'action-ink': theme.interactionInk === 'theme' ? 'var(--strong-blue)' : theme.interactionInk,
  'ink': theme.ink,
  'muted': theme.muted,
  'paper': theme.paper,
  'surface': theme.surface,
  'surface-elevated': 'var(--surface)',
  'line': `color-mix(in srgb, var(--blue) 15%, ${theme.outlineBase})`,
  'card-line': `color-mix(in srgb, var(--blue) 12%, ${theme.cardOutlineBase})`,
  'muted-ink': `color-mix(in srgb, var(--ink) 54%, ${theme.subduedTextBase})`,
  'copy': `color-mix(in srgb, var(--ink) 86%, ${theme.bodyTextBase})`,
  'shadow-ink': theme.shadow,
  'tooltip-surface': theme.tooltip,
  'tooltip-ink': theme.tooltipInk,
  'friend-alt-surface': theme.friendAltSurface,
  'friend-alt-ink': theme.friendAltInk,
  'grid-line-color': theme.gridLine,
  'drawer-scrim-rgb': theme.drawerScrimRgb,
  'drawer-scrim-opacity': theme.drawerScrimOpacity,
  'gallery-bg': theme.gallery.backdrop,
  'gallery-surface': theme.gallery.surface,
  'gallery-foreground': theme.gallery.foreground,
  'gallery-focus': theme.gallery.focus,
  'gallery-control-surface': theme.gallery.control,
  'state-hover-opacity': theme.stateHoverOpacity,
  'state-press-opacity': theme.statePressOpacity,
  'sans': typography.sans,
  'icon-default': px(iconSizes.default),
  'icon-control': px(iconSizes.md),
  'icon-gallery': px(iconSizes.gallery),
  'drawer-width': `min(${drawer.viewportRatio * 100}vw, ${px(drawer.maxWidth)})`,
  'motion-state-duration': ms(motion.state.duration),
  'motion-state-easing': motion.state.easing,
  'motion-press-duration': ms(motion.press.duration),
  'motion-press-easing': motion.press.easing,
  'motion-header-duration': ms(motion.headerDuration),
  'drawer-duration': ms(motion.drawerDuration),
  'drawer-ease': motion.drawerEasing,
  'reading-return-duration': ms(motion.readingReturnDuration),
  'route-plane-delay': ms(motion.routePlaneDelay),
  'route-title-open-delay': ms(motion.routeTitleOpenDelay),
  'route-title-open-duration': ms(motion.routeTitleOpenDuration),
  'route-entry-stagger': ms(motion.routeEntryStagger),
  'route-entry-duration': ms(motion.routeEntryDuration),
  'route-leading-out': ms(motion.routeLeadingOut),
  'route-leading-in': ms(motion.routeLeadingIn),
  'route-fallback-duration': ms(motion.routeFallbackDuration),
  'motion-gallery-backdrop-open': ms(motion.gallery.backdropOpen),
  'motion-gallery-backdrop-open-easing': motion.gallery.backdropOpenEasing,
  'motion-gallery-close': ms(motion.gallery.close),
  'motion-gallery-backdrop-close-easing': motion.gallery.backdropCloseEasing,
  'shell-site-viewport-background-image': appearance.showBackgroundGrid ? 'var(--shell-grid-image)' : 'none',
  'home-portrait-max-width': px(home.avatarMaxWidthPx),
  'home-portrait-decoration-display': home.showAvatarDecoration ? 'block' : 'none',
  'article-title-highlight': titleHoverColors[titleHover.color] ?? titleHover.color,
  'article-title-transition-duration': titleHover.durationMs === 'inherit'
    ? 'var(--motion-state-duration)' : ms(titleHover.durationMs),
  'pages-post-list-gap': `clamp(${px(blogList.cardGapPx.min)}, 1.6vw, ${px(blogList.cardGapPx.max)})`,
  'pages-blog-card-padding-block-compact': px(blogList.compactCardPaddingPx.vertical),
  'pages-blog-card-padding-inline-compact': px(blogList.compactCardPaddingPx.horizontal),
  'pages-reading-page-max-width': px(body.maxWidthPx),
  'pages-directory-page-max-width': px(links.maxWidthPx),
  'pages-friend-grid-min-card': px(links.cardMinWidthPx),
  'article-prose-font-size': proseFluidSize,
  'article-prose-line-height': body.lineHeight,
  'gallery-thumbnail-size': px(gallery.thumbnailSizePx.regular),
  'gallery-thumbnail-size-compact': px(gallery.thumbnailSizePx.compact),
  'md-sys-typescale-label-large-size': typography.label.size,
  'md-sys-typescale-label-large-line-height': typography.label.lineHeight,
  'md-sys-typescale-label-large-weight': typography.label.weight,
};

const darkVariables = {
  'section-icon-color': dark.sectionIconColor,
  'strong-blue': `color-mix(in srgb, var(--blue) ${dark.accentSeedPercent}%, ${dark.accentLift})`,
  'action-ink': 'var(--strong-blue)',
  'ink': dark.ink,
  'muted': dark.muted,
  'paper': dark.paper,
  'surface': dark.surface,
  'surface-elevated': dark.surfaceElevated,
  'line': `color-mix(in srgb, var(--blue) 18%, ${dark.outlineBase})`,
  'card-line': `color-mix(in srgb, var(--blue) 16%, ${dark.cardOutlineBase})`,
  'muted-ink': `color-mix(in srgb, var(--ink) 58%, ${dark.subduedTextBase})`,
  'copy': `color-mix(in srgb, var(--ink) 88%, ${dark.bodyTextBase})`,
  'shadow-ink': dark.shadow,
  'tooltip-surface': dark.tooltip,
  'tooltip-ink': dark.tooltipInk,
  'friend-alt-surface': dark.friendAltSurface,
  'friend-alt-ink': dark.friendAltInk,
  'grid-line-color': dark.gridLine,
  'drawer-scrim-rgb': dark.drawerScrimRgb,
  'drawer-scrim-opacity': dark.drawerScrimOpacity,
  'state-hover-opacity': dark.stateHoverOpacity,
  'state-press-opacity': dark.statePressOpacity,
  'pale': 'color-mix(in srgb, var(--blue) 12%, var(--surface))',
  'quiet-blue': 'color-mix(in srgb, var(--blue) 9%, var(--surface))',
  'state-blue': 'color-mix(in srgb, var(--blue) 16%, var(--surface))',
  'home-recent-surface': dark.surfaceContainer,
  'md-sys-color-on-primary': dark.sectionIconColor,
  'md-sys-color-secondary-container': 'color-mix(in srgb, var(--blue) 22%, var(--surface))',
  'md-sys-color-surface-container': dark.surfaceContainer,
  'card-fallback-shadow': '0 4px 16px color-mix(in srgb, var(--shadow-ink) 38%, transparent)',
  'card-fallback-hover-shadow': '0 6px 22px color-mix(in srgb, var(--shadow-ink) 48%, transparent)',
  'shell-header-menu-shadow': '0 14px 36px color-mix(in srgb, var(--shadow-ink) 52%, transparent), 0 3px 10px color-mix(in srgb, var(--shadow-ink) 32%, transparent)',
  'pages-friend-dialog-shadow': '0 28px 70px color-mix(in srgb, var(--shadow-ink) 62%, transparent), 0 8px 22px color-mix(in srgb, var(--shadow-ink) 38%, transparent)',
  'drawer-nav-box-shadow-mobile': '0 10px 30px color-mix(in srgb, var(--shadow-ink) 48%, transparent)',
  'drawer-panel-box-shadow-mobile': '4px 0 28px color-mix(in srgb, var(--shadow-ink) 44%, transparent)',
  'drawer-segmented-shadow': '0 2px 8px color-mix(in srgb, var(--shadow-ink) 26%, transparent)',
  'mermaid-preview-control-background': `var(--surface) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23b0d1db' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='10' cy='10' r='6.25'/%3E%3Cpath d='m15 15 5 5M7.25 10h5.5M10 7.25v5.5'/%3E%3C/svg%3E") center / 15px no-repeat`,
};

function formatBlock(selector, entries, extraLines = []) {
  const declarations = [
    ...extraLines.map(line => `  ${line}`),
    ...Object.entries(entries).map(([name, value]) => `  --${name}: ${value};`),
  ].join('\n');
  return `${selector} {\n${declarations}\n}`;
}

export function designStyles() {
  return {
    name: 'blog-design-styles',
    enforce: 'pre',
    transform(code, id) {
      const path = id.split('?')[0].replaceAll('\\', '/');
      if (!path.includes('/src/') || !path.endsWith('.css')) return;
      const css = code.replace(/@media\s*([^{}]+)\{/g, (rule, query) => {
        const resolved = query.replace(/\(--(\w+)\)/g, (_, name) => {
          if (!Object.hasOwn(media, name)) this.error(`Unknown design media query: ${name}`);
          return media[name];
        });
        return resolved === query ? rule : `@media ${resolved.trim()} {`;
      });
      if (!path.endsWith('/src/styles/global.css')) return css;
      const lightRoot = formatBlock(':root', variables);
      const darkRoot = formatBlock(':root[data-theme="dark"]', darkVariables, ['color-scheme: dark;']);
      const darkAuto = `@media (prefers-color-scheme: dark) {\n${formatBlock('  :root:not([data-theme="light"])', darkVariables, ['color-scheme: dark;'])}\n}`;
      return css.replace(/^(?:@import [^;]+;\s*)*/, imports => `${imports}${lightRoot}\n\n${darkRoot}\n\n${darkAuto}\n\n`);
    },
  };
}
