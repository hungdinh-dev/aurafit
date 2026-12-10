/**
 * Help & feedback configuration (screen 60, HLP-01). Placeholders until the owner decides
 * (docs/03-design/expansion-2026-12.md §7 #12 – legal texts still need a reviewer).
 */

/**
 * Support mailbox for the "Gửi email" fallback when the in-app form cannot reach the server.
 * PLACEHOLDER: no real address has been chosen yet, so it is `null` and the email button is hidden
 * (copy / share stay available). Set it to the real support address before launch.
 */
export const SUPPORT_EMAIL: string | null = null;

export type LegalDoc = 'terms' | 'privacy' | 'licenses';

/**
 * Public URLs of the legal pages. PLACEHOLDER: `null` until the texts are published – the Help
 * screen then shows "Đang soạn" instead of a link.
 */
export const LEGAL_URLS: Readonly<Record<LegalDoc, string | null>> = {
  terms: null,
  privacy: null,
  licenses: null,
};

export const LEGAL_DOCS: readonly LegalDoc[] = ['terms', 'privacy', 'licenses'];
