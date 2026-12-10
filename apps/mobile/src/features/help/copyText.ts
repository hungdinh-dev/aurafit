/**
 * Copies text to the clipboard. Native has no clipboard module installed (expo-clipboard is not a
 * dependency), so this returns `false` and the Help screen offers the system share sheet instead.
 * Web: see copyText.web.ts.
 */
export async function copyText(_text: string): Promise<boolean> {
  return false;
}

/** Whether `copyText` can work on this platform (decides which fallback button to show). */
export const canCopyText = false;
