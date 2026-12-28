import type { Session, SupabaseClient, User, UserIdentity } from '@supabase/supabase-js';
import { useMutation, useQuery } from '@tanstack/react-query';
import { makeRedirectUri } from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { create } from 'zustand';

// store.ts only imports lib/storage + types, so this adds no import cycle.
import { disablePush } from '@/features/notifications/push';
import { useSetupStore } from '@/features/workout/setup/store';
import { useWorkoutStore } from '@/features/workout/store';

import { clearAuthReturn, saveAuthReturn, type AuthReturnRequest } from './authReturn';
import { env } from './env';
import { queryClient } from './queryClient';
import { AUTH_CALLBACK_PATH, assertSupabase, isSupabaseConfigured, supabase } from './supabase';
import { z } from './zod';

const isWeb = Platform.OS === 'web';

type AuthState = {
  session: Session | null;
  /** false until the persisted session has been read from SecureStore. */
  initialized: boolean;
  /** __DEV__ only: browse the app without an account (no Supabase configured). */
  devPreview: boolean;
  /** A sign-out is running – the root layout covers the app with "Signing out…" until it ends. */
  signingOut: boolean;
};

export const useAuthStore = create<AuthState>(() => ({
  session: null,
  initialized: false,
  devPreview: false,
  signingOut: false,
}));

let listening = false;

/** Call once at startup (root layout). Restores the session and keeps the store in sync. */
export function startAuthListener(): void {
  if (listening) return;
  listening = true;
  supabase.auth
    .getSession()
    .then(({ data }) => useAuthStore.setState({ session: data.session, initialized: true }))
    .catch(() => useAuthStore.setState({ session: null, initialized: true }));
  supabase.auth.onAuthStateChange((event, session) => {
    useAuthStore.setState({ session, initialized: true });
    if (event === 'SIGNED_OUT') queryClient.clear();
    // Deferred: Supabase calls made inside this callback would wait on the auth lock it holds.
    if (event === 'SIGNED_IN' && session) setTimeout(() => void recordSignIn(session), 0);
  });
}

/** `session_id` claim of a Supabase access token (= the auth.sessions row), or null. */
export function sessionIdFromAccessToken(token: string | null | undefined): string | null {
  const payload = token?.split('.')[1];
  if (!payload) return null;
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))) as { session_id?: unknown };
    return typeof claims.session_id === 'string' ? claims.session_id : null;
  } catch {
    return null;
  }
}

let recordedSessionId: string | null = null;

/**
 * Adds this sign-in to the user's history (Settings → Sessions, public.record_sign_in) and – after a
 * deletion request – restores the account (signing in again during the grace period cancels it).
 * Best effort and once per session: SIGNED_IN also fires when a stored session is restored.
 * Works only once supabase/migrations/20261210060000_account_privacy.sql is applied; until then
 * the call fails quietly.
 */
async function recordSignIn(session: Session): Promise<void> {
  if (!isSupabaseConfigured) return;
  const id = sessionIdFromAccessToken(session.access_token);
  if (!id || id === recordedSessionId) return;
  recordedSessionId = id;
  // record_sign_in is newer than the generated @aurafit/db types.
  const { error } = await (supabase as unknown as SupabaseClient).rpc('record_sign_in');
  if (error && __DEV__ && process.env.NODE_ENV !== 'test') console.info('[AuraFit] record_sign_in:', error.message);
}

// ---------------------------------------------------------------------------------------------
// Hooks

export function useSession(): Session | null {
  return useAuthStore((s) => s.session);
}

export function useUser(): User | null {
  return useAuthStore((s) => s.session?.user ?? null);
}

/** Everything the navigation guard needs. */
export function useAuth() {
  const session = useAuthStore((s) => s.session);
  const initialized = useAuthStore((s) => s.initialized);
  const devPreview = useAuthStore((s) => s.devPreview);
  return {
    session,
    user: session?.user ?? null,
    initialized,
    devPreview,
    isSignedIn: !!session || devPreview,
  };
}

// ---------------------------------------------------------------------------------------------
// Actions

/**
 * Email codes are off: Google is the only way in (ONB-01, 28/12/2026). The code flow below stays so it
 * can come back, but the hosted project must then send codes: Supabase Free locks the email templates
 * (link only) until a custom SMTP is set, and a link can never sign in an installed iPhone web app.
 */
export const EMAIL_CODE_SIGN_IN: boolean = false;

export const emailSchema = z.email();
export const otpSchema = z.string().regex(/^\d{6}$/);

/** Supabase Auth → Email → "Email OTP expiration" (backend-config-plan.md §0: 10 minutes). */
export const OTP_TTL_SECONDS = 600;
/** Supabase Auth → Rate limits → minimum interval between emails to one address (default 60 s). */
export const OTP_RESEND_SECONDS = 60;

/**
 * Redirect URI registered in Supabase Auth → URL Configuration.
 * Native: aurafit://auth/callback in builds. Web: `<origin>/auth/callback` of the current site.
 */
export function authRedirectUri(): string {
  if (isWeb) return `${window.location.origin}${AUTH_CALLBACK_PATH}`;
  return makeRedirectUri({ scheme: 'aurafit', path: 'auth/callback' });
}

/** Read `code` / tokens / errors from both the query string and the hash of a redirect URL. */
export function parseAuthParams(url: string): Record<string, string> {
  const out: Record<string, string> = {};
  const [, afterQuery = ''] = url.split('?');
  const [query = '', hashFromQuery = ''] = afterQuery.split('#');
  const hash = hashFromQuery || (url.includes('#') ? (url.split('#')[1] ?? '') : '');
  for (const part of [query, hash]) {
    for (const [k, v] of new URLSearchParams(part)) out[k] = v;
  }
  return out;
}

/** Finish an OAuth redirect (PKCE `code` or implicit tokens). Also used by app/auth/callback.tsx. */
export async function completeAuthFromUrl(url: string): Promise<void> {
  const params = parseAuthParams(url);
  if (params.error) throw new Error(params.error_description ?? params.error);
  if (params.code) {
    const { error } = await supabase.auth.exchangeCodeForSession(params.code);
    if (error) throw error;
    return;
  }
  if (params.access_token && params.refresh_token) {
    const { error } = await supabase.auth.setSession({
      access_token: params.access_token,
      refresh_token: params.refresh_token,
    });
    if (error) throw error;
  }
}

/**
 * The redirect landed on /auth/callback with a PKCE `code`, but this browser storage has no matching
 * code verifier: the flow was started in another browser or app (typical for an iPhone home-screen
 * app whose Google redirect opens in Safari, or an email link opened in another browser).
 */
export class AuthCallbackElsewhereError extends Error {
  constructor() {
    super('The sign-in redirect was opened in a different browser or app.');
    this.name = 'AuthCallbackElsewhereError';
  }
}

/**
 * Error params Google / Supabase put on the callback URL, e.g. `?error=access_denied` (user
 * cancelled) or `#error=access_denied&error_code=otp_expired` (old email link).
 */
export class AuthRedirectError extends Error {
  constructor(
    message: string,
    readonly error: string | undefined,
    readonly errorCode: string | undefined
  ) {
    super(message);
    this.name = 'AuthRedirectError';
  }
}

const definedOnly = (o: Record<string, string | string[] | undefined>) =>
  Object.fromEntries(Object.entries(o).filter((e): e is [string, string] => typeof e[1] === 'string'));

/**
 * Web: finish the redirect that opened /auth/callback. The Supabase client already handled the URL
 * while initialising (`detectSessionInUrl`, lib/supabase.ts), so this only reads the outcome.
 * `params` = the route's search params (`code`, `error`, `error_description`); the live URL (incl. a
 * `#error=…` hash) is read too.
 * Resolves 'signed-in' (session ready) or 'none' (nothing to finish, e.g. a reload after success);
 * throws AuthRedirectError / AuthCallbackElsewhereError / the exchange error otherwise.
 */
export async function completeWebAuthRedirect(
  params: Record<string, string | string[] | undefined>
): Promise<'signed-in' | 'none'> {
  assertSupabase();
  const { error } = await supabase.auth.initialize();
  const url = { ...parseAuthParams(window.location.href), ...definedOnly(params) };
  if (url.error || url.error_description || url.error_code) {
    throw new AuthRedirectError(url.error_description ?? url.error ?? 'error', url.error, url.error_code);
  }
  if (error) throw error;
  const { data } = await supabase.auth.getSession();
  if (data.session) return 'signed-in';
  if (url.code) throw new AuthCallbackElsewhereError();
  return 'none';
}

/** `redirecting` (web only): the page is leaving for Google; /auth/callback finishes the sign-in. */
export type GoogleSignInResult = 'success' | 'cancelled' | 'redirecting';

/**
 * Always show Google's account chooser. Without it Google silently reuses the account already
 * signed in to the browser (Safari for an iPhone home-screen app), so after signing out of AuraFit
 * there is no way to pick a different Google account.
 */
export const GOOGLE_QUERY_PARAMS = { prompt: 'select_account' } as const;

export type GoogleSignInOptions = {
  /** Address Google should preselect (confirming the account already signed in). */
  loginHint?: string;
  /** Web: screen to open again afterwards, with its unsaved work (lib/authReturn). */
  returnTicket?: AuthReturnRequest;
};

/**
 * Google sign-in through Supabase OAuth.
 * Native: ASWebAuthenticationSession (expo-web-browser) + aurafit:// deep link.
 * Web: full-page redirect to Google and back to `<origin>/auth/callback` – no popup, popups don't
 * work in installed iPhone web apps.
 */
export async function signInWithGoogle({ loginHint, returnTicket }: GoogleSignInOptions = {}): Promise<GoogleSignInResult> {
  assertSupabase();
  const queryParams = loginHint ? { ...GOOGLE_QUERY_PARAMS, login_hint: loginHint } : GOOGLE_QUERY_PARAMS;
  // A ticket left by an abandoned confirmation must not steer this sign-in.
  clearAuthReturn();
  if (isWeb) {
    if (returnTicket) saveAuthReturn(returnTicket);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: authRedirectUri(), queryParams },
    });
    if (error) throw error;
    return 'redirecting';
  }
  const redirectTo = authRedirectUri();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true, queryParams },
  });
  if (error) throw error;
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return 'cancelled';
  await completeAuthFromUrl(result.url);
  return 'success';
}

/**
 * Sends a 6-digit code. The Supabase "Magic Link" email template must contain `{{ .Token }}`.
 * Web: if the template also has a link, it lands on /auth/callback (works in the same browser).
 */
export async function sendEmailOtp(email: string): Promise<void> {
  assertSupabase();
  const { error } = await supabase.auth.signInWithOtp({
    email: emailSchema.parse(email.trim()),
    options: isWeb ? { shouldCreateUser: true, emailRedirectTo: authRedirectUri() } : { shouldCreateUser: true },
  });
  if (error) throw error;
}

export async function verifyEmailOtp(email: string, token: string): Promise<void> {
  assertSupabase();
  const { error } = await supabase.auth.verifyOtp({
    email: emailSchema.parse(email.trim()),
    token: otpSchema.parse(token),
    type: 'email',
  });
  if (error) throw error;
}

/** Device-local data of the signed-in user that must not carry over to the next account. */
function clearLocalUserData(): void {
  clearAuthReturn();
  // The in-progress workout is persisted (zustand `persist`, key `aurafit.workout`).
  useWorkoutStore.getState().end();
  void useWorkoutStore.persist.clearStorage();
  // The schedule setup draft (`aurafit.scheduleSetup`).
  useSetupStore.getState().clear();
  void useSetupStore.persist.clearStorage();
}

/**
 * `local` (default): this device only – Account.dc.html "Đăng xuất khỏi iPhone này?". The local
 * session is removed even when the server can't be reached.
 * `global`: every device incl. this one ("Sign out everywhere", Settings → Account).
 */
export type SignOutScope = 'local' | 'global';

export async function signOut(scope: SignOutScope = 'local'): Promise<void> {
  useAuthStore.setState({ devPreview: false, signingOut: true });
  try {
    clearLocalUserData();
    if (!isSupabaseConfigured) return;
    // While still signed in: this device must stop getting the account's push notifications.
    // Never holds the sign-out back for long (offline: the subscription is dropped locally anyway).
    await Promise.race([disablePush({ remember: false }).catch(() => {}), new Promise((resolve) => setTimeout(resolve, 3000))]);
    const { error } = await supabase.auth.signOut({ scope });
    if (error) throw error;
  } finally {
    useAuthStore.setState({ signingOut: false });
  }
}

/** Revokes every other session of the user; this device stays signed in (screen 56). */
export async function signOutOtherDevices(): Promise<void> {
  assertSupabase();
  const { error } = await supabase.auth.signOut({ scope: 'others' });
  if (error) throw error;
}

/**
 * Links a Google account to the signed-in user (Settings → Account → Sign-in methods). Same flow as
 * signInWithGoogle(); needs "Manual linking" enabled in Supabase Auth (else `manual_linking_disabled`).
 * Web: full-page redirect, finished by /auth/callback.
 */
export async function linkGoogle(): Promise<GoogleSignInResult> {
  assertSupabase();
  clearAuthReturn();
  if (isWeb) {
    const { error } = await supabase.auth.linkIdentity({
      provider: 'google',
      options: { redirectTo: authRedirectUri(), queryParams: GOOGLE_QUERY_PARAMS },
    });
    if (error) throw error;
    return 'redirecting';
  }
  const redirectTo = authRedirectUri();
  const { data, error } = await supabase.auth.linkIdentity({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true, queryParams: GOOGLE_QUERY_PARAMS },
  });
  if (error) throw error;
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return 'cancelled';
  await completeAuthFromUrl(result.url);
  return 'success';
}

/** Removes a sign-in method; Supabase refuses to remove the last one. */
export async function unlinkIdentity(identity: UserIdentity): Promise<void> {
  assertSupabase();
  const { error } = await supabase.auth.unlinkIdentity(identity);
  if (error) throw error;
}

/**
 * Starts an email change: Supabase emails a confirmation link to the new address (and, with "Secure
 * email change" on, to the current one too). The email changes once confirmed; until then
 * `user.new_email` holds the pending address.
 */
export async function requestEmailChange(newEmail: string): Promise<void> {
  assertSupabase();
  const email = emailSchema.parse(newEmail.trim());
  const { error } = await supabase.auth.updateUser({ email }, { emailRedirectTo: authRedirectUri() });
  if (error) throw error;
}

export type AuthProviders = { google: boolean; signupDisabled: boolean };

/** Public Auth settings (GET /auth/v1/settings): which providers the project has enabled. */
export async function fetchAuthProviders(): Promise<AuthProviders> {
  assertSupabase();
  const res = await fetch(`${env.supabaseUrl}/auth/v1/settings`, {
    headers: { apikey: env.supabaseAnonKey ?? '' },
  });
  if (!res.ok) throw new Error(`GET /auth/v1/settings ${res.status}`);
  const json = (await res.json()) as { external?: Record<string, unknown>; disable_signup?: unknown };
  return { google: json.external?.google === true, signupDisabled: json.disable_signup === true };
}

/**
 * Whether to offer "Continue with Google". Native: always (unchanged). Web: only once the project
 * reports the provider as enabled (fails open if the settings can't be read), so a disabled
 * provider never sends the page to a raw Supabase JSON error.
 */
export function useGoogleAvailable(): boolean {
  const providers = useQuery({
    queryKey: ['auth', 'providers'],
    queryFn: fetchAuthProviders,
    enabled: isWeb && isSupabaseConfigured,
    staleTime: 10 * 60 * 1000,
    retry: 1,
  });
  if (!isWeb) return true;
  if (providers.isError) return true;
  return providers.data?.google ?? false;
}

/** __DEV__ escape hatch so screens can be browsed in Expo Go before Supabase exists. */
export function setDevPreview(enabled: boolean): void {
  if (!__DEV__) return;
  useAuthStore.setState({ devPreview: enabled });
}

// Mutation hooks (loading/error state for buttons) ------------------------------------------

/**
 * Mutation `meta` for a call that itself takes the page to Google (web). It is still pending when the
 * page unloads, so without this it counts as an unsent change and Chrome asks "Leave site?"
 * (features/pwa/busy.ts).
 */
export const LEAVES_PAGE = { leavesPage: true } as const;

export const useSignInWithGoogle = () =>
  useMutation({ mutationFn: (options: GoogleSignInOptions) => signInWithGoogle(options), meta: LEAVES_PAGE });
export const useSendEmailOtp = () => useMutation({ mutationFn: (email: string) => sendEmailOtp(email) });
export const useVerifyEmailOtp = () =>
  useMutation({ mutationFn: ({ email, token }: { email: string; token: string }) => verifyEmailOtp(email, token) });
/** `mutate('local')` signs out this device, `mutate('global')` every device. */
export const useSignOut = () => useMutation({ mutationFn: (scope: SignOutScope) => signOut(scope) });
