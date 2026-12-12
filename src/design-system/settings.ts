type HexColor = `#${string}`;
type SizeRange = { min: number; max: number };

export interface DesignSettings {
  global: {
    brandColor: HexColor;
    sectionIconColor: HexColor;
    pageBackground: HexColor;
    cardBackground: HexColor;
    textColor: HexColor;
    interactiveTextColor: 'theme' | HexColor;
    hoverDurationMs: number;
    fontFamilies: string[];
    showBackgroundGrid: boolean;
  };
  home: {
    avatarMaxWidthPx: number;
    showAvatarDecoration: boolean;
  };
  navigation: {
    mobileBreakpointPx: number;
    drawer: {
      viewportWidthPercent: number;
      maxWidthPx: number;
      transitionMs: number;
    };
  };
  article: {
    titleHover: {
      color: 'theme' | 'inherit' | HexColor;
      durationMs: 'inherit' | number;
    };
    blogList: {
      cardGapPx: SizeRange;
      compactCardPaddingPx: { vertical: number; horizontal: number };
    };
    body: {
      maxWidthPx: number;
      fontSizePx: SizeRange;
      lineHeight: number;
    };
    diagram: {
      fontSizePx: number;
      palette: 'theme' | HexColor;
    };
  };
  links: {
    maxWidthPx: number;
    cardMinWidthPx: number;
  };
  gallery: {
    thumbnailSizePx: { regular: number; compact: number };
    openDurationMs: number;
    closeDurationMs: number;
  };
}
