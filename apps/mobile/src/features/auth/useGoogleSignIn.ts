import { useEffect } from 'react';
import { Platform } from 'react-native';

import { useGoogleAvailable, useSignInWithGoogle, type GoogleSignInOptions } from '@/lib/auth';
import { haptics } from '@/ui';

type Options = {
  /** Read when the button is tapped. */
  request?: () => GoogleSignInOptions;
  /** Signed in without leaving the page (native). */
  onSuccess?: () => void;
  /** The page is still here after all: error, cancelled, or restored with the browser Back button. */
  onStay?: () => void;
};

/**
 * Google button state for sign-in, the survey's save screen and the admin confirmation.
 * Web: `signInWithGoogle()` resolves 'redirecting' while the page leaves for Google, so the button
 * keeps spinning; if the user comes back with the browser Back button (page restored from the
 * back/forward cache) the spinner is reset.
 */
export function useGoogleSignIn({ request, onSuccess, onStay }: Options = {}) {
  const mutation = useSignInWithGoogle();
  const available = useGoogleAvailable();
  const { reset } = mutation;

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      reset();
      onStay?.();
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, [reset, onStay]);

  return {
    available,
    loading: mutation.isPending || mutation.data === 'redirecting',
    error: mutation.isError ? mutation.error : null,
    start: () =>
      mutation.mutate(request?.() ?? {}, {
        onSuccess: (result) => {
          if (result === 'success') {
            haptics.success();
            onSuccess?.();
          } else if (result === 'cancelled') onStay?.();
        },
        onError: () => onStay?.(),
      }),
  };
}
