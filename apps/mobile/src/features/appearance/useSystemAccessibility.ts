import { useSyncExternalStore } from 'react';

import { getSystemAccessibility, subscribeSystemAccessibility, type SystemAccessibility } from './systemAccessibility';

/** OS display settings (Reduce Transparency, Increase Contrast, web text size), live. */
export function useSystemAccessibility(): SystemAccessibility {
  return useSyncExternalStore(subscribeSystemAccessibility, getSystemAccessibility, getSystemAccessibility);
}
