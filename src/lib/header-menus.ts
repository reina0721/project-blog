import { media } from '../design-system/index.mjs';
import { connectControlRipple } from './control-ripple';

const root = document.documentElement;
const narrow = matchMedia(media.navigation);
const reduced = matchMedia(media.reduceMotion);
const CLOSE_DURATION_MS = 145;
let disposeMenus: (() => void) | undefined;

function installHeaderMenus() {
  disposeMenus?.();
  const menus = Array.from(document.querySelectorAll<HTMLDetailsElement>('[data-header-menu]'));
  if (!menus.length) return;

  const controller = new AbortController();
  const listeners = { signal: controller.signal };
  const closeTimers = new WeakMap<HTMLDetailsElement, number>();

  function syncOpenState() {
    const anyOpen = menus.some((menu) => menu.open && !menu.hasAttribute('data-closing'));
    root.toggleAttribute('data-header-menu-open', anyOpen);
  }

  function triggerOf(menu: HTMLDetailsElement) {
    return menu.querySelector<HTMLElement>(':scope > summary.header-action-trigger');
  }

  function panelOf(menu: HTMLDetailsElement) {
    return menu.querySelector<HTMLElement>(':scope > .header-menu-panel');
  }

  function focusableItems(menu: HTMLDetailsElement) {
    const panel = panelOf(menu);
    if (!panel) return [];
    return Array.from(
      panel.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), [tabindex]:not([tabindex="-1"])'),
    ).filter((el) => !el.hasAttribute('data-md-preparing'));
  }

  function cancelClose(menu: HTMLDetailsElement) {
    const timer = closeTimers.get(menu);
    if (timer !== undefined) {
      clearTimeout(timer);
      closeTimers.delete(menu);
    }
    delete menu.dataset.closing;
  }

  function finishClose(menu: HTMLDetailsElement) {
    cancelClose(menu);
    menu.open = false;
    triggerOf(menu)?.setAttribute('aria-expanded', 'false');
    syncOpenState();
  }

  function closeMenu(menu: HTMLDetailsElement, options?: { immediate?: boolean; restoreFocus?: boolean }) {
    if (!menu.open) return;
    const trigger = triggerOf(menu);
    const immediate = options?.immediate || reduced.matches;
    if (options?.restoreFocus) trigger?.focus({ preventScroll: true });
    if (immediate) {
      finishClose(menu);
      return;
    }
    if (menu.hasAttribute('data-closing')) return;
    trigger?.setAttribute('aria-expanded', 'false');
    menu.dataset.closing = '';
    syncOpenState();
    const timer = window.setTimeout(() => finishClose(menu), CLOSE_DURATION_MS);
    closeTimers.set(menu, timer);
  }

  function openMenu(menu: HTMLDetailsElement, focusFirst = false) {
    for (const other of menus) {
      if (other !== menu) closeMenu(other, { immediate: true });
    }
    cancelClose(menu);
    menu.open = true;
    triggerOf(menu)?.setAttribute('aria-expanded', 'true');
    syncOpenState();
    if (focusFirst) {
      requestAnimationFrame(() => focusableItems(menu)[0]?.focus({ preventScroll: true }));
    }
  }

  function closeAllImmediate() {
    for (const menu of menus) finishClose(menu);
  }

  for (const menu of menus) {
    const trigger = triggerOf(menu);
    const panel = panelOf(menu);
    if (!trigger) continue;

    trigger.setAttribute('aria-expanded', String(menu.open));
    void connectControlRipple(trigger, trigger);

    trigger.addEventListener('click', (event) => {
      event.preventDefault();
      if (menu.open && !menu.hasAttribute('data-closing')) {
        closeMenu(menu);
      } else {
        openMenu(menu);
      }
    }, listeners);

    trigger.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        if (!menu.open || menu.hasAttribute('data-closing')) {
          openMenu(menu, true);
        } else {
          focusableItems(menu)[0]?.focus({ preventScroll: true });
        }
      } else if (event.key === 'ArrowUp' && menu.open && !menu.hasAttribute('data-closing')) {
        event.preventDefault();
        focusableItems(menu).at(-1)?.focus({ preventScroll: true });
      }
    }, listeners);

    panel?.addEventListener('click', (event) => {
      const target = event.target instanceof Element ? event.target.closest('.header-menu-option') : null;
      if (target?.matches('.is-current, [data-menu-close-on-click]')) {
        closeMenu(menu, { restoreFocus: event.detail === 0 });
      }
    }, listeners);

    panel?.addEventListener('transitionend', (event) => {
      if (event.target === panel && menu.hasAttribute('data-closing')) {
        finishClose(menu);
      }
    }, listeners);

    menu.addEventListener('keydown', (event) => {
      if (!menu.open || menu.hasAttribute('data-closing')) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu(menu, { restoreFocus: true });
        return;
      }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      const items = focusableItems(menu);
      if (!items.length) return;
      const index = items.indexOf(document.activeElement as HTMLElement);
      if (index < 0 && document.activeElement !== trigger) return;
      event.preventDefault();
      let next = 0;
      if (event.key === 'ArrowDown') next = index < 0 ? 0 : (index + 1) % items.length;
      else if (event.key === 'ArrowUp') next = index <= 0 ? items.length - 1 : index - 1;
      else if (event.key === 'End') next = items.length - 1;
      items[next]?.focus({ preventScroll: true });
    }, listeners);

    menu.addEventListener('focusout', (event) => {
      if (!menu.open || menu.hasAttribute('data-closing')) return;
      const next = event.relatedTarget;
      if (next instanceof Node && !menu.contains(next)) {
        closeMenu(menu);
      }
    }, listeners);
  }

  document.addEventListener('pointerdown', (event) => {
    const target = event.target;
    for (const menu of menus) {
      if (menu.open && !menu.hasAttribute('data-closing') && target instanceof Node && !menu.contains(target)) {
        closeMenu(menu);
      }
    }
  }, { ...listeners, passive: true });

  document.addEventListener('blue:route-snapshot', closeAllImmediate, listeners);
  window.addEventListener('pagehide', closeAllImmediate, listeners);
  narrow.addEventListener('change', closeAllImmediate, listeners);

  disposeMenus = () => {
    controller.abort();
    closeAllImmediate();
    disposeMenus = undefined;
  };
}

document.addEventListener('astro:before-swap', () => disposeMenus?.());
document.addEventListener('astro:after-swap', installHeaderMenus);
installHeaderMenus();
