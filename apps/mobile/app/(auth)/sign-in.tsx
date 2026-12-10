import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { AuthHeader } from '@/features/auth/components';
import { CodeStep, EmailStep, InstallFirstStep, NotInvitedStep } from '@/features/auth/SignInSteps';
import { useEmailOtpFlow } from '@/features/auth/useEmailOtpFlow';
import { useGoogleSignIn } from '@/features/auth/useGoogleSignIn';
import { Screen, spacing } from '@/ui';

/**
 * Sign in with an email code (LoginOtp.dc.html – screen 64, ONB-01 / PWA-01). The primary path on
 * the web; verifying signs in and the root guard routes to onboarding or the tabs.
 */
export default function SignInScreen() {
  const { t } = useTranslation('auth');
  const router = useRouter();
  const flow = useEmailOtpFlow();
  const google = useGoogleSignIn();
  const inCodeFlow = flow.step === 'code' || flow.step === 'notInvited';

  const onBack = () => {
    if (inCodeFlow) flow.toEmail();
    else if (router.canGoBack()) router.back();
    else router.replace('/welcome');
  };

  return (
    <Screen contentStyle={styles.content} gap={spacing.xl}>
      <AuthHeader onBack={onBack} backLabel={inCodeFlow ? t('signIn.backToEmail') : t('signIn.backToWelcome')} />
      {flow.step === 'install' ? <InstallFirstStep flow={flow} /> : null}
      {flow.step === 'email' ? <EmailStep flow={flow} google={google} /> : null}
      {flow.step === 'code' ? <CodeStep flow={flow} /> : null}
      {flow.step === 'notInvited' ? <NotInvitedStep flow={flow} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1 },
});
