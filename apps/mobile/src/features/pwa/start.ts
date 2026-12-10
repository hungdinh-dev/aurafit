import { startInstallPromptCapture } from './installPrompt';
import { startNetworkWatch } from './network';
import { startServiceWorker } from './serviceWorker';

/**
 * Web app shell (screens 37, 39): connection state for TanStack Query, the install prompt, the
 * service worker and chunk-error recovery. Call once at startup (app/_layout.tsx). No-op on iOS.
 */
export function startPwa(): void {
  startNetworkWatch();
  startInstallPromptCapture();
  startServiceWorker();
}
