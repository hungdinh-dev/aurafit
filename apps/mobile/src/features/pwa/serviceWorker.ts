/**
 * Native (iOS): no service worker – app updates come from the App Store / EAS Update.
 * The web build is serviceWorker.web.ts.
 */
export function startServiceWorker(): void {}

/** "Tải lại" on the update banner. */
export function applyUpdate(): void {}
