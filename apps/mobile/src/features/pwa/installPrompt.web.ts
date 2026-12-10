/**
 * Chromium install dialog (`beforeinstallprompt`), screen 37 · PWA-01.
 *
 * The event can fire before React mounts, so public/index.html's inline script already listens,
 * calls `preventDefault()` (no mini-infobar – we show our own banner) and parks the event on
 * `window.__afBip`. This module picks it up and keeps listening for later ones.
 * An event can be prompted only once; after "Cancel" Chrome fires a new one later.
 */
import { useSyncExternalStore } from 'react';

import type { InstallOutcome, InstallPromptState } from './installPrompt';

export type { InstallOutcome, InstallPromptState };

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};
type EarlyWindow = Window & { __afBip?: BeforeInstallPromptEvent | null };

let deferred: BeforeInstallPromptEvent | null = null;
let installed = false;
let started = false;
let state: InstallPromptState = { canPrompt: false, installed: false };
const listeners = new Set<() => void>();

function emit() {
  state = { canPrompt: deferred != null, installed };
  listeners.forEach((l) => l());
}

export function startInstallPromptCapture(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  const w = window as EarlyWindow;
  if (w.__afBip) {
    deferred = w.__afBip;
    w.__afBip = null;
  }
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferred = event as BeforeInstallPromptEvent;
    (window as EarlyWindow).__afBip = null;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    deferred = null;
    emit();
  });
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getState = () => state;

export function useInstallPrompt(): InstallPromptState {
  startInstallPromptCapture();
  return useSyncExternalStore(subscribe, getState, getState);
}

/** Shows the browser's install dialog. */
export async function promptInstall(): Promise<InstallOutcome> {
  const event = deferred;
  if (!event) return 'unavailable';
  deferred = null;
  emit();
  try {
    await event.prompt();
    const { outcome } = await event.userChoice;
    if (outcome === 'accepted') {
      installed = true;
      emit();
    }
    return outcome;
  } catch {
    return 'unavailable';
  }
}
