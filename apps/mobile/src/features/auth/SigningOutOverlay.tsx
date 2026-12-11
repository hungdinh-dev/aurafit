import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Animated, Platform, StyleSheet } from 'react-native';

import { useAuthStore } from '@/lib/auth';
import { Text, motion, spacing, useReducedMotion, useTheme } from '@/ui';

/** Long enough to read, so a quick sign-out doesn't just flash. */
const MIN_VISIBLE_MS = 600;
const useNativeDriver = Platform.OS !== 'web';

type AuthSnapshot = ReturnType<typeof useAuthStore.getState>;
/**
 * Up while a sign-out runs AND this device still has a session. A local sign-out drops the session
 * before it asks the server to revoke the token, so the cover lifts as soon as Welcome is showing
 * instead of waiting on a slow network.
 */
const covering = (s: AuthSnapshot) => s.signingOut && !!s.session;

/**
 * Covers the app with "Signing out…" from the moment a sign-out starts (signOut() in lib/auth)
 * until this device is signed out, then fades away over the Welcome screen. Without it the tap
 * seemed to do nothing while Supabase ended the session. Mounted once in the root layout.
 */
export function SigningOutOverlay() {
  const { t } = useTranslation('common');
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState<'hidden' | 'in' | 'out'>(() =>
    covering(useAuthStore.getState()) ? 'in' : 'hidden',
  );
  const [opacity] = useState(() => new Animated.Value(0));
  const shownAt = useRef(0);
  // True once the cover has actually been drawn and started fading in.
  const drawn = useRef(false);

  useEffect(
    () =>
      useAuthStore.subscribe((state, prev) => {
        const now = covering(state);
        if (now === covering(prev)) return;
        if (now) shownAt.current = Date.now();
        // A sign-out that finished before the cover was even drawn needs none: Welcome is the feedback.
        setPhase(now ? 'in' : drawn.current ? 'out' : 'hidden');
      }),
    [],
  );

  useEffect(() => {
    if (phase === 'hidden') {
      drawn.current = false;
      opacity.setValue(0);
      return;
    }
    if (phase === 'in') {
      drawn.current = true;
      const fade = Animated.timing(opacity, { toValue: 1, duration: reduced ? 0 : 160, useNativeDriver });
      fade.start();
      return () => fade.stop();
    }
    if (phase !== 'out') return;
    let fade: Animated.CompositeAnimation | undefined;
    const timer = setTimeout(
      () => {
        fade = Animated.timing(opacity, { toValue: 0, duration: reduced ? 0 : motion.duration, useNativeDriver });
        fade.start(({ finished }) => {
          if (finished) setPhase('hidden');
        });
      },
      Math.max(0, MIN_VISIBLE_MS - (Date.now() - shownAt.current)),
    );
    return () => {
      clearTimeout(timer);
      fade?.stop();
    };
  }, [phase, opacity, reduced]);

  if (phase === 'hidden') return null;
  return (
    <Animated.View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('signingOut')}
      accessibilityState={{ busy: true }}
      accessibilityLiveRegion="polite"
      // Blocks taps on the screen underneath while it is up.
      pointerEvents="auto"
      style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: colors.background, opacity }]}>
      <ActivityIndicator size="large" color={colors.tint} />
      <Text variant="headline" color="secondary">
        {t('signingOut')}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', gap: spacing.md, zIndex: 1000 },
});
