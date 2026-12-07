export const header = {
  hideAfterPx: 350,
  hideTravelPx: 16,
  revealTravelPx: 12,
  anchorScrollTimeoutMs: 1200,
};

export const navigationFeedback = {
  progressDelayMs: 240,
  minRipplePlaybackMs: 105,
  titleEntryOverlapMs: 115,
  maxEntryGroups: 4,
  cleanupBufferMs: 60,
  fallbackCleanupBufferMs: 180,
  fullyVisibleTolerancePx: 0.5,
};

export const drawerGesture = {
  edgeStartPx: 24,
  edgeEndPx: 54,
  dragSlopPx: 10,
  horizontalIntentRatio: 1.4,
  openProgress: 0.3,
  keepOpenProgress: 0.7,
  cleanupBufferMs: 15,
};

export const reading = {
  historyKey: 'blueNotesReading',
  sources: ['home', 'blog', 'archive'] as const,
  recentAnchor: 'recent',
  scrollTolerancePx: 1,
};

export const pressFeedback = {
  touchSlopPx: 10,
  touchHoldDelayMs: 80,
};

export const gallery = {
  autoplayMs: 4000,
  initialCoverage: 0.96,
  maxZoomRatio: 3,
};

export const theme = {
  storageKey: 'blueNotesTheme',
  transitionDurationMs: 220,
};
