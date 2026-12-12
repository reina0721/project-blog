import design from '../config/design.ts';

export const iconSizes = {
  xs: 13, sm: 15, arrow: 16, action: 17, default: 18, gallery: 20,
  entry: 21, entryLarge: 22, md: 24, lockup: 30, lg: 32, mark: 34,
};

export const iconStroke = { standard: 1.75, navigation: 1.7, drawer: 2, gallery: 1.8 };
export const avatarSizes = { portrait: 720, profile: 94, directory: 384 };

export const breakpoints = {
  navigation: design.navigation.mobileBreakpointPx,
  narrowHome: 720,
  profileColumns: 720,
  compactPage: 650,
  narrowPage: 365,
  shortHome: 520,
  compactGallery: 600,
  shortGallery: 500,
  narrowGallery: 360,
};

export const media = {
  navigation: `(max-width: ${breakpoints.navigation}px)`,
  desktop: `(width > ${breakpoints.navigation}px)`,
  narrowHome: `(max-width: ${breakpoints.narrowHome}px)`,
  wideHome: `(width > ${breakpoints.narrowHome}px)`,
  profileColumns: `(min-width: ${breakpoints.profileColumns}px)`,
  compactPage: `(max-width: ${breakpoints.compactPage}px)`,
  narrowPage: `(max-width: ${breakpoints.narrowPage}px)`,
  shortHome: `(max-height: ${breakpoints.shortHome}px)`,
  compactGallery: `(max-width: ${breakpoints.compactGallery}px)`,
  shortGallery: `(max-height: ${breakpoints.shortGallery}px)`,
  narrowGallery: `(max-width: ${breakpoints.narrowGallery}px)`,
  reduceMotion: '(prefers-reduced-motion: reduce)',
};

export const drawer = {
  viewportRatio: design.navigation.drawer.viewportWidthPercent / 100,
  maxWidth: design.navigation.drawer.maxWidthPx,
};
