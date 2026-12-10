import type { Database } from '@aurafit/db';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { env, isSupabaseConfigured } from './env';
import { secureStorage } from './secureStorage';

export { isSupabaseConfigured };

/** Thrown by data/auth helpers when EXPO_PUBLIC_SUPABASE_* are missing (dev without .env). */
export class SupabaseNotConfiguredError extends Error {
  constructor() {
    super('Supabase is not configured (EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY).');
    this.name = 'SupabaseNotConfiguredError';
  }
}

/** Path of the OAuth / email-link landing route (app/auth/callback.tsx). */
export const AUTH_CALLBACK_PATH = '/auth/callback';

const isCallbackPath = (pathname: string) => pathname.replace(/\/+$/, '').endsWith(AUTH_CALLBACK_PATH);

/**
 * Web only. While the client initialises it finishes a redirect found in the page URL:
 * - PKCE `?code=` – exchanged on any path, but only when this browser holds the matching code
 *   verifier (supabase-js checks), then removed from the URL;
 * - implicit tokens / `error=` params – only on /auth/callback, so query params of other routes are
 *   never taken for an auth response.
 * app/auth/callback.tsx awaits `supabase.auth.initialize()` to read the outcome.
 * Native keeps it off: deep links are handled by completeAuthFromUrl() in lib/auth.ts.
 */
const detectSessionInUrl =
  Platform.OS === 'web'
    ? (url: URL, params: Record<string, string>) =>
        isCallbackPath(url.pathname) &&
        Boolean(params.access_token || params.error || params.error_description || params.error_code)
    : false;

/**
 * Typed Supabase client (`Database` from @aurafit/db).
 * Without config it points at a dummy URL so imports never crash; call `assertSupabase()` (or check
 * `isSupabaseConfigured`) before network calls.
 * Storage: iOS Keychain (secureStorage.ts) / localStorage on web (secureStorage.web.ts).
 */
export const supabase = createClient<Database>(
  env.supabaseUrl ?? 'https://not-configured.invalid',
  env.supabaseAnonKey ?? 'not-configured',
  {
    auth: {
      storage: secureStorage,
      persistSession: true,
      autoRefreshToken: isSupabaseConfigured,
      detectSessionInUrl,
      flowType: 'pkce',
    },
  }
);

export function assertSupabase(): void {
  if (!isSupabaseConfigured) throw new SupabaseNotConfiguredError();
}

// Refresh tokens only while the app is in the foreground (Supabase React Native guide).
if (isSupabaseConfigured && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      void supabase.auth.startAutoRefresh();
    } else {
      void supabase.auth.stopAutoRefresh();
    }
  });
}
