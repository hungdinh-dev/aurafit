import { isRecord } from '@/features/coach/lib/json';

export type CardioErrorKind = 'server_outdated' | 'not_signed_in' | 'generic';

/**
 * Classifies a cardio insert error. A Postgres check violation (23514) means the server does not
 * know the 'cardio_session' type yet – migration `20261211000000_cardio_sessions` is not applied
 * (the old `health_samples` type / (type, unit) checks reject it). The migration's own range
 * checks (`…_range_check`) also raise 23514, but the form validates those limits first.
 */
export function cardioErrorKind(error: unknown): CardioErrorKind {
  if (error instanceof Error && error.message === 'not_signed_in') return 'not_signed_in';
  if (isRecord(error) && error.code === '23514') {
    const message = typeof error.message === 'string' ? error.message : '';
    return /_range_check/.test(message) ? 'generic' : 'server_outdated';
  }
  return 'generic';
}
