import { onlineManager } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

const subscribe = (listener: () => void) => onlineManager.subscribe(listener);
const snapshot = () => onlineManager.isOnline();
const serverSnapshot = () => true;

/**
 * TanStack Query's view of the connection (web: `navigator.onLine` + a reachability check, see
 * network.web.ts). Always `true` on iOS: the app has no NetInfo, so requests simply fail and show
 * their own errors there. Use it to disable actions that need the network (photo / AI analysis).
 */
export function useIsOnline(): boolean {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}
