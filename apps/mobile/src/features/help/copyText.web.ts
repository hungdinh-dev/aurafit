/** Web: async Clipboard API (secure contexts – the PWA is served over HTTPS / localhost). */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return false;
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export const canCopyText = typeof navigator !== 'undefined' && !!navigator.clipboard;
