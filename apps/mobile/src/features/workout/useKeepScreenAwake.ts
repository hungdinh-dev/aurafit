/**
 * Keeps the screen on while `enabled` (active workout, running focus timer).
 *
 * Native: no-op on purpose – iOS delivers the rest / focus notifications on the lock screen, so
 * the app keeps today's behaviour. The web build (`useKeepScreenAwake.web.ts`) holds a Screen Wake
 * Lock instead, because a locked phone pauses the page and there are no local notifications.
 */
export function useKeepScreenAwake(_enabled: boolean): void {}
