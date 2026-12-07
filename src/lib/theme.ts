import { type TransitionBeforeSwapEvent } from 'astro:transitions/client';
import { theme as behavior } from '../config/behavior';
import { media, theme as palette } from '../design-system/index.mjs';
import { connectControlRipple } from './control-ripple';

export type ThemePreference = 'auto' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

const darkQuery = matchMedia('(prefers-color-scheme: dark)');
const reduced = matchMedia(media.reduceMotion);
const boundControls = new WeakSet<HTMLElement>();
let transitionTimer: number | undefined;

export function readThemePreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(behavior.storageKey);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // Ignore restricted storage environments.
  }
  return 'auto';
}

function writeThemePreference(pref: ThemePreference) {
  try {
    if (pref === 'auto') localStorage.removeItem(behavior.storageKey);
    else localStorage.setItem(behavior.storageKey, pref);
  } catch {
    // Ignore restricted storage environments.
  }
}

export function resolveTheme(pref: ThemePreference): ResolvedTheme {
  if (pref === 'light' || pref === 'dark') return pref;
  return darkQuery.matches ? 'dark' : 'light';
}

function menuLabelFor(trigger: HTMLElement, pref: ThemePreference) {
  if (pref === 'light') return trigger.dataset.labelLight;
  if (pref === 'dark') return trigger.dataset.labelDark;
  return trigger.dataset.labelAuto;
}

function paintTheme(doc: Document, pref: ThemePreference) {
  const resolved = resolveTheme(pref);
  const root = doc.documentElement;
  root.dataset.themePreference = pref;
  root.dataset.theme = resolved;
  doc.querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', resolved === 'dark' ? palette.dark.paper : palette.paper);

  for (const trigger of doc.querySelectorAll<HTMLElement>('[data-theme-menu-trigger]')) {
    const label = menuLabelFor(trigger, pref);
    if (label) {
      trigger.setAttribute('aria-label', label);
      const tip = trigger.querySelector<HTMLElement>('[data-theme-tip]');
      if (tip) tip.textContent = label;
    }
  }

  for (const choice of doc.querySelectorAll<HTMLButtonElement>('[data-theme-choice]')) {
    const active = choice.dataset.themeChoice === pref;
    choice.setAttribute('aria-pressed', String(active));
    choice.classList.toggle('is-current', active);
  }
}

function scheduleSmoothTransition() {
  if (reduced.matches) return;
  const root = document.documentElement;
  window.clearTimeout(transitionTimer);
  root.dataset.themeTransition = '';
  transitionTimer = window.setTimeout(() => {
    delete root.dataset.themeTransition;
    transitionTimer = undefined;
  }, behavior.transitionDurationMs);
}

export function applyTheme(pref: ThemePreference, animate = true) {
  const prevResolved = document.documentElement.dataset.theme;
  const nextResolved = resolveTheme(pref);
  writeThemePreference(pref);
  if (animate && prevResolved !== nextResolved) scheduleSmoothTransition();
  paintTheme(document, pref);
}

function bindThemeControls() {
  for (const choice of document.querySelectorAll<HTMLButtonElement>('[data-theme-choice]')) {
    if (boundControls.has(choice)) continue;
    boundControls.add(choice);
    void connectControlRipple(choice, choice);
    choice.addEventListener('click', () => {
      const value = choice.dataset.themeChoice;
      if (value === 'auto' || value === 'light' || value === 'dark') {
        applyTheme(value, true);
      }
    });
  }
}

function syncCurrentDocument() {
  paintTheme(document, readThemePreference());
  bindThemeControls();
}

darkQuery.addEventListener('change', () => {
  if (readThemePreference() === 'auto') {
    scheduleSmoothTransition();
    paintTheme(document, 'auto');
  }
});

window.addEventListener('storage', (event) => {
  if (event.key === behavior.storageKey || event.key === null) {
    paintTheme(document, readThemePreference());
  }
});

document.addEventListener('astro:before-swap', (event) => {
  const swapEvent = event as TransitionBeforeSwapEvent;
  paintTheme(swapEvent.newDocument, readThemePreference());
});
document.addEventListener('astro:after-swap', syncCurrentDocument);
document.addEventListener('astro:page-load', syncCurrentDocument);

syncCurrentDocument();
