import design from '../../config/design.ts';

export const motion = {
  state: { duration: design.global.hoverDurationMs, easing: 'cubic-bezier(.2,.8,.3,1)' },
  press: { duration: 65, easing: 'ease-out' },
  solidRipple: { enterDuration: 225, exitDuration: 150 },
  headerDuration: 300,
  drawerDuration: design.navigation.drawer.transitionMs,
  drawerEasing: 'cubic-bezier(.22,.72,.2,1)',
  readingReturnDuration: 850,
  routePlaneDelay: 90,
  routeTitleOpenDelay: 55,
  routeTitleOpenDuration: 245,
  routeEntryStagger: 60,
  routeEntryDuration: 410,
  routeLeadingOut: 380,
  routeLeadingIn: 440,
  routeFallbackDuration: 220,
  gallery: {
    open: design.gallery.openDurationMs,
    close: design.gallery.closeDurationMs,
    backdropOpen: Math.min(220, design.gallery.openDurationMs),
    easingOpen: 'cubic-bezier(.22,.68,.16,1)',
    easingClose: 'cubic-bezier(.22,.68,.16,1)',
    backdropOpenEasing: 'ease-out', backdropCloseEasing: 'ease-in',
  },
};
