import '../global.css';

import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useRouter, type Theme as NavigationTheme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';

import { SigningOutOverlay } from '@/features/auth/SigningOutOverlay';
import { useOnboardingStatus } from '@/features/profile/api';
import { PwaBanners } from '@/features/pwa/components/PwaBanners';
import { SafeAreaFix } from '@/features/pwa/components/SafeAreaFix';
import { startPwa } from '@/features/pwa/start';
import { useLanguageReady } from '@/i18n';
import { startAuthListener, useAuth } from '@/lib/auth';
import { queryClient } from '@/lib/queryClient';
import { DialogHost, GestureRoot, sheetOptions, useTheme } from '@/ui';

void SplashScreen.preventAutoHideAsync();
startAuthListener();
// Web: connection state for TanStack Query, install prompt, service worker (production only).
startPwa();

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
 * Auth guard: (auth) when signed out → (onboarding) until profile.onboarding_completed_at → (tabs).
 * Stack.Protected removes unreachable groups and redirects automatically when state changes.
 */
function RootNavigator() {
  const { colors } = useTheme();
  const { initialized, isSignedIn } = useAuth();
  const onboarding = useOnboardingStatus();
  // English (not bundled) loads at startup when it is the saved / device language – no flash of keys.
  const languageReady = useLanguageReady();
  const ready = initialized && languageReady && (!isSignedIn || onboarding.ready);
  useLeaveOnSignOut(isSignedIn);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  const onboarded = isSignedIn && onboarding.completed;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="index" />
      <Stack.Protected guard={!isSignedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={isSignedIn && !onboarded}>
        <Stack.Screen name="(onboarding)" />
      </Stack.Protected>
      <Stack.Protected guard={onboarded}>
        {/* Title = back label of screens pushed over the tabs (otherwise "(tabs), back" for screen readers). */}
        <Stack.Screen name="(tabs)" options={{ title: 'AuraFit' }} />
        <Stack.Screen
          name="food/add"
          options={sheetOptions({ detents: [0.6, 1], backgroundColor: colors.surface })}
        />
      </Stack.Protected>
      <Stack.Screen name="auth/callback" />
    </Stack>
  );
}
