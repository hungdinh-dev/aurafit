import { useSegments } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { useConsents } from '@/features/account/api';
import { consentStates } from '@/features/account/consents';
import { currentBuild } from '@/features/pwa/serviceWorker';

import { useAuth } from './auth';
import { supabase } from './supabase';
import { createUsageLog, routePattern } from './usage';

/** Limit of `usage_events.app_version`. */
const MAX_VERSION = 40;

const log = createUsageLog((events) => {
  const app_version = (currentBuild() ?? '').slice(0, MAX_VERSION);
  return supabase.from('usage_events').insert(events.map((event) => ({ ...event, app_version })));
});

/** For the life of the app: a crash unmounts the root layout, and that error must still go out. */
function listen(): void {
  AppState.addEventListener('change', (state) => {
    if (state !== 'active') log.flush();
  });
  if (Platform.OS !== 'web') return;
  window.addEventListener('error', (event) => log.error(event.error ?? event));
  window.addEventListener('unhandledrejection', (event) => log.error(event.reason));
}

/**
 * Records opened screens and errors of an account that agreed on the privacy page (ACC-07,
 * `analytics`, off by default). Mounted once in the root layout; renders nothing.
 */
export function UsageLog(): null {
  const { user, initialized } = useAuth();
  const consents = useConsents().data;
  const pattern = routePattern(useSegments());

  const id = user?.id ?? null;
  const analytics = consents ? consentStates(consents).analytics : null;
  const agreed = user ? analytics && analytics.granted && !analytics.outdated : initialized ? false : null;

  useEffect(listen, []);
  useEffect(() => log.account(id, agreed), [id, agreed]);
  useEffect(() => log.screen(pattern), [pattern]);
  return null;
}
