/**
 * Native (iOS): no connection watching – the app has no NetInfo, TanStack's `onlineManager` stays
 * "online" and failed requests show their own errors. The web build is network.web.ts.
 */
export function startNetworkWatch(): void {}

/** Web: re-checks the connection after a network-looking error. Native: nothing. */
export function reportNetworkError(_error: unknown): void {}
