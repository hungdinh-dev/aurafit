import { Redirect } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useSurvey } from '@/features/onboarding/hooks';
import { isSurveyComplete } from '@/features/onboarding/store';
import { useOnboardingStatus } from '@/features/profile/api';
import { useAuth } from '@/lib/auth';
import { useTheme } from '@/ui';

/**
 * Entry URL "/" (also where /auth/callback lands after Google on the web):
 * signed out → Welcome · signed in without a plan → the survey (resumes, or its save screen when
 * the answers are complete) · a finished survey waiting to be saved (sign-in started on the save
 * screen) → the save screen, which asks before replacing an existing plan · otherwise Today.
 */
export default function Index() {
  const { colors } = useTheme();
  const { isSignedIn } = useAuth();
  const { ready, completed } = useOnboardingStatus();
  const { questions, s, today } = useSurvey();
  if (!isSignedIn) return <Redirect href="/welcome" />;
  if (!ready) {
    // Right after signing in: wait for the profile before choosing survey or Today.
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.tint} />
      </View>
    );
  }
  if (!completed) return <Redirect href="/survey" />;
  if (s.mode === 'onboarding' && s.pendingSave && isSurveyComplete(questions, s, today)) {
    return <Redirect href="/survey/save" />;
  }
  return <Redirect href="/today" />;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
