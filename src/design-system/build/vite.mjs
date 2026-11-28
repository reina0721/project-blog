import design from '../../config/design.ts';
import { drawer, iconSizes, media, motion, theme, typography } from '../index.mjs';

const px = value => `${value}px`;
const ms = value => `${value}ms`;
const rem = defaultPixels => `${defaultPixels / 16}rem`;

const { global: appearance, home, article, gallery } = design;
const { titleHover, blogList, body } = article;
const titleHoverColors = { theme: 'var(--display-ink)', inherit: 'var(--action-ink)' };
const { min: proseMin, max: proseMax } = body.fontSizePx;
const proseRange = proseMax - proseMin;
// 在配置的最小和最大字号之间，按视口宽度平滑调整字号。
const proseFluidSize = `clamp(${rem(proseMin)}, ${rem(proseMin - proseRange * .4)} + ${proseRange * .11}vw, ${rem(proseMax)})`;

const variables = {
  'blue': theme.seed,
  'section-icon-color': appearance.sectionIconColor,
  'strong-blue': `color-mix(in srgb, var(--blue) ${theme.accentSeedPercent}%, ${theme.accentShade})`,
  'action-ink': theme.interactionInk === 'theme' ? 'var(--strong-blue)' : theme.interactionInk,
  'ink': theme.ink,
  'muted': theme.muted,
  'paper': theme.paper,
  'surface': theme.surface,
  'line': `color-mix(in srgb, var(--blue) 15%, ${theme.outlineBase})`,
  'card-line': `color-mix(in srgb, var(--blue) 12%, ${theme.cardOutlineBase})`,
  'muted-ink': `color-mix(in srgb, var(--ink) 54%, ${theme.subduedTextBase})`,
  'copy': `color-mix(in srgb, var(--ink) 86%, ${theme.bodyTextBase})`,
  'shadow-ink': theme.shadow,
  'tooltip-surface': theme.tooltip,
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
  'article-prose-font-size': proseFluidSize,
  'article-prose-line-height': body.lineHeight,
  'gallery-thumbnail-size': px(gallery.thumbnailSizePx.regular),
  'gallery-thumbnail-size-compact': px(gallery.thumbnailSizePx.compact),
  'md-sys-typescale-label-large-size': typography.label.size,
  'md-sys-typescale-label-large-line-height': typography.label.lineHeight,
  'md-sys-typescale-label-large-weight': typography.label.weight,
};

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
      const declarations = Object.entries(variables).map(([name, value]) => `  --${name}: ${value};`).join('\n');
      return css.replace(/^(?:@import [^;]+;\s*)*/, imports => `${imports}:root {\n${declarations}\n}\n\n`);
    },
  };
}
