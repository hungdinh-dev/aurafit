import { Platform } from 'react-native';

import { kv } from '@/lib/storage';

const INSTALL_HINT_DISMISSED = 'aurafit.auth.installHintDismissed';

/** Web page running on an iPhone / iPad (iPadOS reports itself as a Mac with touch). */
export function isIosWeb(): boolean {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent ?? '';
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints ?? 0) > 1);
}

/** Web app opened from the Home Screen (installed PWA) rather than in a browser tab. */
export function isStandaloneWebApp(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  if ((navigator as Navigator & { standalone?: boolean }).standalone === true) return true;
  try {
    return window.matchMedia?.('(display-mode: standalone)').matches === true;
  } catch {
    return false;
  }
}

/**
 * Screen 64 `install-first`: on iPhone Safari (not yet installed) suggest installing before signing
 * in – the installed app has its own storage, so a session made in Safari does not carry over.
 */
export function shouldSuggestInstallFirst(): boolean {
  return isIosWeb() && !isStandaloneWebApp() && !kv.getBoolean(INSTALL_HINT_DISMISSED);
}

export function dismissInstallFirst(): void {
  kv.setBoolean(INSTALL_HINT_DISMISSED, true);
}
