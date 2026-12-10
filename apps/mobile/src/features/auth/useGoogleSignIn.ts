import { useEffect } from 'react';
import { Platform } from 'react-native';

import { useGoogleAvailable, useSignInWithGoogle } from '@/lib/auth';
import { haptics } from '@/ui';

/**
 * Google button state for welcome / sign-in.
 * Web: `signInWithGoogle()` resolves 'redirecting' while the page leaves for Google, so the button
 * keeps spinning; if the user comes back with the browser Back button (page restored from the
 * back/forward cache) the spinner is reset.
 */
export function useGoogleSignIn() {
  const mutation = useSignInWithGoogle();
  const available = useGoogleAvailable();
  const { reset } = mutation;

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) reset();
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, [reset]);

  return {
    available,
    loading: mutation.isPending || mutation.data === 'redirecting',
    error: mutation.isError ? mutation.error : null,
    start: () =>
      mutation.mutate(undefined, {
        onSuccess: (result) => {
          if (result === 'success') haptics.success();
        },
      }),
  };
}
