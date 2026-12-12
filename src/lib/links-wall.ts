import { media } from '../design-system/index.mjs';
import { connectControlRipple } from './control-ripple';

const root = document.documentElement;
const reduced = matchMedia(media.reduceMotion);
const fineHover = matchMedia('(hover: hover) and (pointer: fine)');

const CHIP_OFFSET_X = 14;
const CHIP_OFFSET_Y = 16;
const CHIP_EDGE_MARGIN = 12;
const DIALOG_CLOSE_FALLBACK_MS = 180;

let disposeWall: (() => void) | undefined;

function installLinksWall() {
  disposeWall?.();

  const wall = document.querySelector<HTMLElement>('[data-friend-wall]');
  const dialog = document.querySelector<HTMLDialogElement>('[data-friend-dialog]');
  if (!wall || !dialog || typeof dialog.showModal !== 'function') return;

  const panel = dialog.querySelector<HTMLElement>('.friend-dialog-panel');
  const titleEl = dialog.querySelector<HTMLElement>('[data-friend-dialog-title]');
  const descEl = dialog.querySelector<HTMLElement>('[data-friend-dialog-desc]');
  const noteEl = dialog.querySelector<HTMLElement>('[data-friend-dialog-note]');
  const mediaEl = dialog.querySelector<HTMLElement>('[data-friend-dialog-media]');
  const fallbackEl = dialog.querySelector<HTMLElement>('[data-friend-dialog-fallback]');
  const avatarEl = dialog.querySelector<HTMLImageElement>('[data-friend-dialog-avatar]');
  const closeBtn = dialog.querySelector<HTMLButtonElement>('[data-friend-dialog-close]');
  const visitLink = dialog.querySelector<HTMLAnchorElement>('[data-friend-dialog-visit]');
  if (!panel || !titleEl || !descEl || !noteEl || !mediaEl || !fallbackEl || !avatarEl || !closeBtn || !visitLink) {
    return;
  }

  const controller = new AbortController();
  const listeners = { signal: controller.signal };
  const passiveListeners = { ...listeners, passive: true };

  root.dataset.linksWallReady = '';

  const chip = document.createElement('div');
  chip.className = 'friend-chip';
  chip.setAttribute('aria-hidden', 'true');
  chip.dataset.visible = 'false';

  const chipBody = document.createElement('div');
  chipBody.className = 'friend-chip-body';

  const chipTitle = document.createElement('p');
  chipTitle.className = 'friend-chip-title';

  const chipDesc = document.createElement('p');
  chipDesc.className = 'friend-chip-desc';
  chipDesc.hidden = true;

  chipBody.append(chipTitle, chipDesc);
  chip.append(chipBody);
  document.body.append(chip);

  let activeCard: HTMLAnchorElement | null = null;
  let triggerCard: HTMLAnchorElement | null = null;
  let pointerX = 0;
  let pointerY = 0;
  let rafId: number | undefined;
  let closeTimer: number | undefined;
  let pendingRestoreFocus = false;
  let pointerDownOnBackdrop = false;

  function placeChip(clientX: number, clientY: number) {
    const rect = chipBody.getBoundingClientRect();
    const width = rect.width || 220;
    const height = rect.height || 64;

    let x = clientX + CHIP_OFFSET_X;
    let y = clientY + CHIP_OFFSET_Y;

    if (x + width + CHIP_EDGE_MARGIN > window.innerWidth) {
      x = Math.max(CHIP_EDGE_MARGIN, clientX - width - CHIP_OFFSET_X);
    }
    if (y + height + CHIP_EDGE_MARGIN > window.innerHeight) {
      y = Math.max(CHIP_EDGE_MARGIN, clientY - height - CHIP_OFFSET_Y);
    }

    chip.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
  }

  function schedulePlace() {
    if (rafId !== undefined) return;
    rafId = requestAnimationFrame(() => {
      rafId = undefined;
      if (activeCard && chip.dataset.visible === 'true') {
        placeChip(pointerX, pointerY);
      }
    });
  }

  function hideChip() {
    if (rafId !== undefined) {
      cancelAnimationFrame(rafId);
      rafId = undefined;
    }
    activeCard = null;
    chip.dataset.visible = 'false';
  }

  function showChip(card: HTMLAnchorElement, clientX: number, clientY: number) {
    const title = card.dataset.friendTitle || card.dataset.friendName || '';
    const desc = card.dataset.friendDesc || '';
    chipTitle.textContent = title;
    chipDesc.textContent = desc;
    chipDesc.hidden = !desc;
    activeCard = card;
    pointerX = clientX;
    pointerY = clientY;
    placeChip(clientX, clientY);
    chip.dataset.visible = 'true';
  }

  function cancelClose() {
    if (closeTimer !== undefined) {
      clearTimeout(closeTimer);
      closeTimer = undefined;
    }
    delete dialog!.dataset.closing;
  }

  function finishClose(restoreFocus: boolean) {
    cancelClose();
    if (dialog!.open) dialog!.close();
    delete root.dataset.friendDialogOpen;
    const target = triggerCard;
    triggerCard = null;
    pendingRestoreFocus = false;
    if (restoreFocus && target?.isConnected) {
      target.focus({ preventScroll: true });
    }
  }

  function closeDialog(options?: { immediate?: boolean; restoreFocus?: boolean }) {
    if (!dialog!.open) {
      delete root.dataset.friendDialogOpen;
      return;
    }
    const restoreFocus = options?.restoreFocus ?? true;
    if (options?.immediate || reduced.matches) {
      finishClose(restoreFocus);
      return;
    }
    if (dialog!.hasAttribute('data-closing')) return;
    pendingRestoreFocus = restoreFocus;
    dialog!.dataset.closing = '';
    closeTimer = window.setTimeout(() => finishClose(pendingRestoreFocus), DIALOG_CLOSE_FALLBACK_MS);
  }

  function openDialog(card: HTMLAnchorElement) {
    hideChip();
    cancelClose();

    const title = card.dataset.friendTitle || card.dataset.friendName || '';
    const desc = card.dataset.friendDesc || '';
    const note = card.dataset.friendNote || '';
    const initial = card.dataset.friendInitial || Array.from(title.trim())[0] || '';
    const tone = card.dataset.friendTone || 'primary';
    const avatar = card.dataset.friendAvatarBroken === 'true' ? '' : (card.dataset.friendAvatar || '');

    titleEl!.textContent = title;
    descEl!.textContent = desc;
    descEl!.hidden = !desc;
    noteEl!.textContent = note;
    noteEl!.hidden = !note;

    mediaEl!.dataset.tone = tone;
    fallbackEl!.textContent = initial;
    if (avatar) {
      avatarEl!.src = avatar;
      avatarEl!.hidden = false;
    } else {
      avatarEl!.hidden = true;
      avatarEl!.removeAttribute('src');
    }

    visitLink!.href = card.href;
    triggerCard = card;
    root.dataset.friendDialogOpen = '';

    if (!dialog!.open) dialog!.showModal();
    panel!.scrollTop = 0;
    closeBtn!.focus({ preventScroll: true });
  }

  avatarEl.addEventListener('error', () => {
    avatarEl.hidden = true;
    avatarEl.removeAttribute('src');
    if (triggerCard) triggerCard.dataset.friendAvatarBroken = 'true';
  }, listeners);

  void connectControlRipple(closeBtn, closeBtn);
  void connectControlRipple(visitLink, visitLink);

  const cards = wall.querySelectorAll<HTMLAnchorElement>('[data-friend-card]');
  for (const card of cards) {
    const cover = card.querySelector<HTMLElement>('.friend-cover');
    if (cover) void connectControlRipple(cover, card);

    const coverImage = card.querySelector<HTMLImageElement>('.friend-cover-image');
    if (coverImage) {
      const markBroken = () => {
        coverImage.hidden = true;
        card.dataset.friendAvatarBroken = 'true';
      };
      if (coverImage.complete && coverImage.naturalWidth === 0) {
        markBroken();
      } else {
        coverImage.addEventListener('error', markBroken, listeners);
      }
    }

    card.addEventListener('pointerenter', (event) => {
      if (event.pointerType !== 'mouse' || !fineHover.matches || dialog.open) return;
      showChip(card, event.clientX, event.clientY);
    }, passiveListeners);

    card.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse' || !fineHover.matches || dialog.open) return;
      if (activeCard !== card) {
        showChip(card, event.clientX, event.clientY);
        return;
      }
      pointerX = event.clientX;
      pointerY = event.clientY;
      schedulePlace();
    }, passiveListeners);

    card.addEventListener('pointerleave', () => {
      if (activeCard === card) hideChip();
    }, passiveListeners);

    card.addEventListener('click', (event) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      event.preventDefault();
      openDialog(card);
    }, listeners);
  }

  closeBtn.addEventListener('click', () => closeDialog({ restoreFocus: true }), listeners);

  dialog.addEventListener('pointerdown', (event) => {
    pointerDownOnBackdrop = event.target === dialog;
  }, listeners);

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog && pointerDownOnBackdrop) {
      closeDialog({ restoreFocus: true });
    }
    pointerDownOnBackdrop = false;
  }, listeners);

  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeDialog({ restoreFocus: true });
  }, listeners);

  dialog.addEventListener('close', () => {
    cancelClose();
    delete root.dataset.friendDialogOpen;
  }, listeners);

  panel.addEventListener('transitionend', (event) => {
    if (event.target === panel && event.propertyName === 'opacity' && dialog.hasAttribute('data-closing')) {
      finishClose(pendingRestoreFocus);
    }
  }, listeners);

  window.addEventListener('scroll', hideChip, passiveListeners);
  window.addEventListener('blur', hideChip, listeners);
  document.addEventListener('pointerdown', hideChip, passiveListeners);
  document.addEventListener('blue:route-snapshot', () => {
    hideChip();
    closeDialog({ immediate: true, restoreFocus: false });
  }, listeners);
  window.addEventListener('pagehide', () => {
    hideChip();
    closeDialog({ immediate: true, restoreFocus: false });
  }, listeners);

  disposeWall = () => {
    controller.abort();
    hideChip();
    finishClose(false);
    chip.remove();
    delete root.dataset.linksWallReady;
    disposeWall = undefined;
  };
}

document.addEventListener('astro:before-swap', () => disposeWall?.());
document.addEventListener('astro:after-swap', installLinksWall);
installLinksWall();
