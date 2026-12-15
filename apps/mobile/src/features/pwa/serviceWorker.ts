import type { ManualCheck } from './updateLogic';

/**
 * Native (iOS): no service worker – app updates come from the App Store / EAS Update.
 * The web build is serviceWorker.web.ts.
 */
export function startServiceWorker(): void {}

/** "Tải lại" on the update banner. */
export function applyUpdate(): void {}

/** Build id of the running web page – none on native. */
export function currentBuild(): string | null {
  return null;
}

/** "Kiểm tra cập nhật" – native updates come from the store. */
export async function checkForUpdateNow(): Promise<ManualCheck> {
  return 'unsupported';
}
