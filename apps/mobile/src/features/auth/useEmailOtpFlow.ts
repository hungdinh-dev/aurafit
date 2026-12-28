import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  EMAIL_CODE_SIGN_IN,
  OTP_RESEND_SECONDS,
  OTP_TTL_SECONDS,
  emailSchema,
  useSendEmailOtp,
  useVerifyEmailOtp,
} from '@/lib/auth';
import { haptics } from '@/ui';

import { classifyAuthError } from './errors';
import {
  OTP_LENGTH,
  clearPendingOtp,
  loadPendingOtp,
  savePendingOtp,
  secondsLeft,
  useNow,
  type PendingOtp,
} from './otp';
import { dismissInstallFirst, shouldSuggestInstallFirst } from './platform';

/** Screen 64 states. `wrong` / `expired` are variants of `code`. */
export type SignInStep = 'install' | 'email' | 'code' | 'notInvited';

const sameEmail = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Email OTP sign-in state machine (LoginOtp.dc.html): install hint (iPhone Safari) → email →
 * 6-digit code (wrong / expired / resend countdown) or "not invited". Verifying signs in; the root
 * layout guard then routes to onboarding or the tabs.
 */
export function useEmailOtpFlow() {
  const { t } = useTranslation('auth');
  const send = useSendEmailOtp();
  const verify = useVerifyEmailOtp();

  const [initial] = useState(() => {
    const pending = EMAIL_CODE_SIGN_IN ? loadPendingOtp() : null;
    const step: SignInStep = pending ? 'code' : shouldSuggestInstallFirst() ? 'install' : 'email';
    return { pending, step };
  });
  const [step, setStep] = useState<SignInStep>(initial.step);
  const [email, setEmail] = useState(initial.pending?.email ?? '');
  const [sent, setSent] = useState<PendingOtp | null>(initial.pending);
  const [code, setCode] = useState('');
  const [failedCode, setFailedCode] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const now = useNow(step === 'code');
  const expired = step === 'code' && !!sent && now - sent.sentAt >= OTP_TTL_SECONDS * 1000;
  const resendIn = sent ? secondsLeft(sent.sentAt, OTP_RESEND_SECONDS, now) : 0;
  const wrong = !expired && failedCode !== null && code === failedCode;

  // "New code sent" status disappears after a few seconds.
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(id);
  }, [notice]);

  const toEmail = () => {
    clearPendingOtp();
    setStep('email');
    setCode('');
    setFailedCode(null);
    setNotice(null);
    send.reset();
    verify.reset();
  };

  const continueFromInstall = () => {
    dismissInstallFirst();
    setStep('email');
  };

  /** Email step "Send code" (`resend` = false) or code step "Resend" / "Send a new code". */
  const requestCode = (resend: boolean) => {
    if (send.isPending) return;
    const target = resend && sent ? sent.email : email.trim();
    // Same address again within the resend window: the code already sent is still the newest one.
    if (!resend && sent && sameEmail(sent.email, target) && secondsLeft(sent.sentAt, OTP_RESEND_SECONDS, Date.now()) > 0) {
      savePendingOtp(sent);
      setStep('code');
      return;
    }
    send.mutate(target, {
      onSuccess: () => {
        const next: PendingOtp = { email: target, sentAt: Date.now() };
        savePendingOtp(next);
        setSent(next);
        setCode('');
        setFailedCode(null);
        verify.reset();
        setStep('code');
        if (resend) setNotice(t('signIn.resent', { email: target }));
      },
      onError: (error) => {
        haptics.warning();
        if (classifyAuthError(error) === 'notInvited') setStep('notInvited');
      },
    });
  };

  const submitCode = (value: string) => {
    if (!sent || value.length !== OTP_LENGTH || verify.isPending || expired) return;
    verify.mutate(
      { email: sent.email, token: value },
      {
        onSuccess: () => {
          clearPendingOtp();
          haptics.success();
        },
        onError: (error) => {
          haptics.warning();
          if (classifyAuthError(error, 'code') === 'wrongCode') setFailedCode(value);
        },
      }
    );
  };

  /** Typing, paste or autofill: verify as soon as six new digits are in. */
  const changeCode = (value: string) => {
    setCode(value);
    if (verify.isError) verify.reset();
    if (value.length === OTP_LENGTH && value !== failedCode) submitCode(value);
  };

  const verifyError =
    verify.isError && classifyAuthError(verify.error, 'code') !== 'wrongCode' ? verify.error : null;

  return {
    step,
    email,
    setEmail,
    emailValid: emailSchema.safeParse(email.trim()).success,
    /** Address + time of the last code sent (code step). */
    sent,
    code,
    changeCode,
    submitCode,
    requestCode,
    toEmail,
    continueFromInstall,
    sending: send.isPending,
    sendError: send.isError ? send.error : null,
    verifying: verify.isPending,
    /** Verify failures other than a wrong code (network, rate limit…). */
    verifyError,
    wrong,
    expired,
    /** Seconds until "Resend" is allowed. */
    resendIn,
    notice,
    codeMinutes: Math.round(OTP_TTL_SECONDS / 60),
  };
}

export type EmailOtpFlow = ReturnType<typeof useEmailOtpFlow>;
