import { focusManager, MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { AppState, Platform, type AppStateStatus } from 'react-native';

import { reportNetworkError } from '@/features/pwa/network';

/**
 * Offline (web, screen 39): `onlineManager` follows the browser (src/features/pwa/network.web.ts).
 * With the default `networkMode: 'online'`, queries pause while offline and mutations started
 * offline are paused and resumed on reconnect – the sync queue shown by the offline banner. A
 * request failing with a network error makes the web build re-check the connection.
 */
export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: reportNetworkError }),
  mutationCache: new MutationCache({ onError: reportNetworkError }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 24 * 60 * 60 * 1000,
      retry: 2,
    },
    mutations: {
      retry: 0,
    },
  },
});

/** Refetch stale queries when the app returns to the foreground. */
function onAppStateChange(status: AppStateStatus) {
  if (Platform.OS !== 'web') focusManager.setFocused(status === 'active');
}
AppState.addEventListener('change', onAppStateChange);

/** Query-key factory root – each feature adds its own keys under its module name. */
export const queryKeys = {
  profile: (userId: string) => ['profile', userId] as const,
} as const;
