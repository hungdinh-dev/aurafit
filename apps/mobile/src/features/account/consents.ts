/**
 * Consent purposes (ACC-07, PrivacyData.dc.html + AdminPrivacy.dc.html). `public.consent_records`
 * is an append-only log; the current choice is the newest record per purpose.
 */

/** Purposes the database accepts (consent_records.purpose check). */
export const CONSENT_PURPOSES = [
  'health_data',
  'ai_photo_analysis',
  'ai_quality_research',
  'analytics',
  'story_sharing',
  'marketing',
] as const;
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];

/**
 * Version of the consent text the user sees (digits with up to two dots, consent_records
 * policy_version check). Bump one when its text changes in a way that needs asking again –
 * `outdated` then turns true for records of the older version. Whole numbers on purpose: a quoted
 * dotted number would read as an SF Symbol name to symbolMap.test.ts.
 */
export const CONSENT_VERSIONS: Record<ConsentPurpose, string> = {
  health_data: '1',
  ai_photo_analysis: '1',
  ai_quality_research: '1',
  // 2 (2026-12-29): kept with the account for 180 days; the first text called it anonymous.
  analytics: '2',
  story_sharing: '1',
  marketing: '1',
};

/**
 * Value while nothing is recorded. story_sharing = true keeps today's behaviour (friends see the
 * meals the user marks as shared) – the server applies the same default
 * (private.story_sharing_allowed). The optional purposes are off until the user opts in.
 */
export const CONSENT_DEFAULTS: Record<ConsentPurpose, boolean> = {
  health_data: false,
  ai_photo_analysis: false,
  ai_quality_research: false,
  analytics: false,
  story_sharing: true,
  marketing: false,
};

export type ConsentRecord = {
  purpose: string;
  granted: boolean;
  policy_version: string;
  created_at: string;
};

export type ConsentState = {
  granted: boolean;
  /** A record exists (otherwise `granted` is the default). */
  recorded: boolean;
  /** When the current choice was recorded (ISO). */
  at: string | null;
  version: string | null;
  /** Recorded for an older version of the text. */
  outdated: boolean;
};

const isPurpose = (p: string): p is ConsentPurpose => (CONSENT_PURPOSES as readonly string[]).includes(p);

/** Current state of every purpose from the log (any order). */
export function consentStates(records: readonly ConsentRecord[]): Record<ConsentPurpose, ConsentState> {
  const latest = new Map<ConsentPurpose, ConsentRecord>();
  for (const r of records) {
    if (!isPurpose(r.purpose)) continue;
    const prev = latest.get(r.purpose);
    if (!prev || Date.parse(r.created_at) >= Date.parse(prev.created_at)) latest.set(r.purpose, r);
  }
  return Object.fromEntries(
    CONSENT_PURPOSES.map((purpose) => {
      const r = latest.get(purpose);
      const state: ConsentState = r
        ? {
            granted: r.granted,
            recorded: true,
            at: r.created_at,
            version: r.policy_version,
            outdated: r.policy_version !== CONSENT_VERSIONS[purpose],
          }
        : { granted: CONSENT_DEFAULTS[purpose], recorded: false, at: null, version: null, outdated: false };
      return [purpose, state];
    })
  ) as Record<ConsentPurpose, ConsentState>;
}

/** Newest record of all (for "Last consent 02/10/2026 · version 1"), or null. */
export function latestConsent(records: readonly ConsentRecord[]): ConsentRecord | null {
  let best: ConsentRecord | null = null;
  for (const r of records) {
    if (!best || Date.parse(r.created_at) > Date.parse(best.created_at)) best = r;
  }
  return best;
}

/** Row to insert for a new choice (user_id and created_at are set by the database). */
export function consentInsert(purpose: ConsentPurpose, granted: boolean, source: 'settings' | 'onboarding' | 'prompt' = 'settings') {
  return { purpose, granted, policy_version: CONSENT_VERSIONS[purpose], source };
}
