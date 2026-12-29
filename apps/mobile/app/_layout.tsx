import '../global.css';

import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useRouter, type Theme as NavigationTheme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';

import { startClientConfig } from '@/features/appConfig/api';
import { useAccountAccentSync } from '@/features/appearance/accountAccent';
import { SigningOutOverlay } from '@/features/auth/SigningOutOverlay';
import { PushBridge } from '@/features/notifications/PushBridge';
import { useOnboardingStatus } from '@/features/profile/api';
import { BootScreen } from '@/features/pwa/components/BootScreen';
import { PwaBanners } from '@/features/pwa/components/PwaBanners';
import { SafeAreaFix } from '@/features/pwa/components/SafeAreaFix';
import { startPwa } from '@/features/pwa/start';
import { SessionEndSync } from '@/features/workout/components/SessionEndSync';
import { useLanguageReady } from '@/i18n';
import { startAuthListener, useAuth } from '@/lib/auth';
import { queryClient } from '@/lib/queryClient';
import { sfx } from '@/lib/sfx';
import { UsageLog } from '@/lib/UsageLog';
import { DialogHost, GestureRoot, sheetOptions, useTheme } from '@/ui';

void SplashScreen.preventAutoHideAsync();
startAuthListener();
// Web: connection state for TanStack Query, install prompt, service worker (production only).
startPwa();
// Published accent (cached) + live survey/theme config (features/appConfig, admin A23/A24).
startClientConfig();
// Sound effects that mix with the user's music (web opens its audio on the first tap).
sfx.start();

export default function RootLayout() {
  return (
    // Web only: iPhone Home Screen app can report a 0 top inset on iOS 26 (features/pwa/safeArea.ts).
    <SafeAreaFix>
      <GestureRoot style={{ flex: 1 }}>
        <QueryClientProvider client={queryClient}>
          <AppTheme>
            <RootNavigator />
            {/* "Signing out…" cover while a sign-out runs (lib/auth signOut). */}
            <SigningOutOverlay />
            {/* Web only: offline / sync / "new version" banners (screen 39). Native renders nothing. */}
            <PwaBanners />
            {/* Web only: keeps this device registered for push, follows tapped notifications, app icon badge. */}
            <PushBridge />
            {/* A workout the server ended by itself: leaves this device, with a short notice (WRK-26). */}
            <SessionEndSync />
            {/* Opened screens and errors, for accounts that agreed (ADM-02). Off in development. */}
            {__DEV__ ? null : <UsageLog />}
            {/* Web only: draws `dialog.confirm/choose/notify` (native uses system alerts, renders nothing). */}
            <DialogHost />
          </AppTheme>
        </QueryClientProvider>
      </GestureRoot>
    </SafeAreaFix>
  );
}

/**
 * Signed in → signed out (Sign out, account deleted, session revoked elsewhere): back to Welcome.
 * The guard below only covers the groups; pushed screens such as /settings sit outside it, so without
 * this the app stayed on Settings after signing out and the tap looked like it did nothing.
 */
function useLeaveOnSignOut(isSignedIn: boolean) {
  const router = useRouter();
  const wasSignedIn = useRef(isSignedIn);
  useEffect(() => {
    const leaving = wasSignedIn.current && !isSignedIn;
    wasSignedIn.current = isSignedIn;
    if (!leaving) return;
    if (router.canDismiss()) router.dismissAll();
    router.replace('/welcome');
  }, [isSignedIn, router]);
}

/** React Navigation theme derived from our tokens (native headers, sheets, backgrounds). */
function AppTheme({ children }: { children: React.ReactNode }) {
  // The signed-in account's own colour (UI-05); the default again after signing out.
  useAccountAccentSync();
  const { isDark, colors } = useTheme();
  const base = isDark ? DarkTheme : DefaultTheme;
  const theme: NavigationTheme = {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.tint,
      background: colors.background,
      card: colors.surface,
      text: colors.label,
      border: colors.separator,
    },
  };
  return (
    <ThemeProvider value={theme}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {children}
    </ThemeProvider>
  );
}

/**
 * Auth guard: (auth) when signed out, (tabs) once profile.onboarding_completed_at is set.
 * Stack.Protected removes unreachable groups and redirects automatically when state changes.
 * The entry survey (survey/*) is outside every guard: it runs before the account exists, for a
 * signed-in account without a plan (app/index.tsx sends it there) and for "redo my plan"; its save
 * screen opens Today itself.
 */
function RootNavigator() {
  const { colors } = useTheme();
  const { initialized, isSignedIn } = useAuth();
  const onboarding = useOnboardingStatus();
  // English (not bundled) loads at startup when it is the saved / device language – no flash of keys.
  const languageReady = useLanguageReady();
  const ready = initialized && languageReady && (!isSignedIn || onboarding.ready);
  // Only the first start waits (splash). Later onboarding-status fetches – right after signing in on
  // the survey's save screen – keep the navigator mounted, so that screen stays and saves the plan.
  const [started, setStarted] = useState(false);
  if (ready && !started) setStarted(true);
  useLeaveOnSignOut(isSignedIn);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  // Web: name + spinner (native: the splash screen is still up and this renders nothing).
  if (!ready && !started) return <BootScreen />;

  const onboarded = isSignedIn && onboarding.completed;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="index" />
      <Stack.Protected guard={!isSignedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={onboarded}>
        {/* Title = back label of screens pushed over the tabs (otherwise "(tabs), back" for screen readers). */}
        <Stack.Screen name="(tabs)" options={{ title: 'AuraFit' }} />
        <Stack.Screen
          name="food/add"
          options={sheetOptions({ detents: [0.6, 1], backgroundColor: colors.surface })}
        />
      </Stack.Protected>
      <Stack.Screen name="survey" />
      <Stack.Screen name="auth/callback" />
    </Stack>
  );
}
