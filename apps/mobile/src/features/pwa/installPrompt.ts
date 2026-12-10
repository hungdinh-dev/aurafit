/**
 * Native (iOS): the app is already installed – no install prompt. The web build is
 * installPrompt.web.ts (Chromium `beforeinstallprompt`).
 */
export type InstallOutcome = 'accepted' | 'dismissed' | 'unavailable';

export type InstallPromptState = {
  /** The browser can show its own install dialog (Chrome / Edge / Samsung Internet). */
  canPrompt: boolean;
  /** `appinstalled` fired, or the user accepted the dialog in this page. */
  installed: boolean;
};

const STATE: InstallPromptState = { canPrompt: false, installed: false };

export function startInstallPromptCapture(): void {}

export function useInstallPrompt(): InstallPromptState {
  return STATE;
}

export async function promptInstall(): Promise<InstallOutcome> {
  return 'unavailable';
}
