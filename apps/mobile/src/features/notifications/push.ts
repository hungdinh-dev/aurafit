import type { EnablePushResult, PushStatus, TestPushResult } from './pushLogic';

/**
 * Web Push (NTF-03) – native build: nothing to do. The iOS app uses local notifications
 * (expo-notifications); server push for it would go through APNs, which is not built.
 * The web build is push.web.ts (same exports).
 */
export type PushClientHandlers = {
  /** A tapped notification asks the open app to go to this route (already checked). */
  onNavigate: (path: string) => void;
  /** A push arrived while the app is open: refresh the inbox. */
  onPush: () => void;
};

export async function getPushStatus(): Promise<PushStatus> {
  return 'unsupported';
}

/** True when this device is registered for push (read synchronously; timers check it). */
export function isPushActive(): boolean {
  return false;
}

export async function enablePush(): Promise<EnablePushResult> {
  return 'unsupported';
}

/** Re-registers this device after app start / sign-in when push is on. */
export async function syncPush(_userId: string | null): Promise<void> {}

/** Stops push on this device. `remember`: the user switched it off (do not turn it back on). */
export async function disablePush(_options: { remember: boolean }): Promise<void> {}

export async function sendTestPush(): Promise<TestPushResult> {
  return 'not_registered';
}

/** Listens to the service worker (navigate, refresh, re-register). Returns the unsubscribe. */
export function startPushClient(_handlers: PushClientHandlers): () => void {
  return () => {};
}

/** Number on the app icon (unread notifications); 0 clears it. */
export function setAppBadge(_count: number): void {}
