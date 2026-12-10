/** Account security level (Account.dc.html "Mức an toàn tài khoản") and the delete confirmation. */
import type { Language } from '@/i18n';

export type SecurityCheckKey = 'emailVerified' | 'twoMethods' | 'passkey' | 'twoFactor';
export type SecurityCheck = { key: SecurityCheckKey; done: boolean };
export type SecurityLevel = 'low' | 'medium' | 'good' | 'strong';

export type SecurityInput = {
  emailVerified: boolean;
  /** Ways to sign in: email code (any account with an email) + linked OAuth providers. */
  methodCount: number;
  /** Passkey on the device in use (ACC-04, not built yet). */
  passkey: boolean;
  /** Two-step verification (ACC-04, not built yet). */
  twoFactor: boolean;
};

export function securityChecks(input: SecurityInput): SecurityCheck[] {
  return [
    { key: 'emailVerified', done: input.emailVerified },
    { key: 'twoMethods', done: input.methodCount >= 2 },
    { key: 'passkey', done: input.passkey },
    { key: 'twoFactor', done: input.twoFactor },
  ];
}

export function securityLevel(checks: readonly SecurityCheck[]): { score: number; max: number; level: SecurityLevel } {
  const score = checks.filter((c) => c.done).length;
  const level: SecurityLevel = score <= 1 ? 'low' : score === 2 ? 'medium' : score === 3 ? 'good' : 'strong';
  return { score, max: checks.length, level };
}

/** Word to type before deleting the account (PrivacyData.dc.html "Gõ XOÁ để xác nhận"). */
export function deleteConfirmWord(language: Language): string {
  return language === 'vi' ? 'XOÁ' : 'DELETE';
}

/** Accepted spellings: XOÁ / XÓA (both tone-mark placements) / XOA without diacritics; DELETE. */
const ACCEPTED: Record<Language, readonly string[]> = {
  vi: ['XOÁ', 'XÓA', 'XOA'],
  en: ['DELETE'],
};

export function matchesDeleteConfirmation(typed: string, language: Language): boolean {
  const normalized = typed.normalize('NFC').trim().toLocaleUpperCase(language === 'vi' ? 'vi-VN' : 'en-US');
  return ACCEPTED[language].some((word) => word.normalize('NFC') === normalized);
}
