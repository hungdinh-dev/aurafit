import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { ResolvedQuestion } from '@/features/appConfig/survey';
import { localToday } from '@/features/coach/lib/clock';
import { isRecord, toJsonValue } from '@/features/coach/lib/json';
import { useCompleteOnboarding } from '@/features/profile/api';
import { useLanguage } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { deviceTimeZone } from '@/lib/locale';
import { assertSupabase, isSupabaseConfigured, supabase } from '@/lib/supabase';

import type { SurveyDraft, SurveyMode } from './draft';
import { buildFinishPayload } from './finish';

export const onboardingKeys = {
  all: ['onboarding'] as const,
  lastAnswers: (uid: string) => ['onboarding', 'lastAnswers', uid] as const,
};

/** The draft could not be turned into a plan (a question is missing or the body data is invalid). */
export class SurveyIncompleteError extends Error {
  constructor(readonly reason: 'incomplete' | 'invalid_body_profile') {
    super(reason);
    this.name = 'SurveyIncompleteError';
  }
}

export type FinishVars = {
  draft: SurveyDraft;
  questions: readonly ResolvedQuestion[];
  surveyVersion: number;
  /** May differ from `draft.mode`: an already onboarded account that keeps the new plan saves as `redo`. */
  mode: SurveyMode;
};

export type FinishResult = {
  /** Strictness changes are limited to one per 7 days (DB guard): the current level was kept. */
  strictnessKept: boolean;
};

const isStrictnessLock = (error: { code?: string; message?: string }) =>
  error.code === 'P0001' && /strictness/i.test(error.message ?? '');

/**
 * Saves the survey as the account's plan (OnbSave.dc.html, board 81): profile, a new goal row,
 * today's weight, a `manual` nutrition_targets row (RLS only lets clients insert `manual`),
 * coach settings and the raw answers (survey_responses). Onboarding mode then marks onboarding
 * complete; redo keeps onboarding_completed_at, the companion and the coach voice.
 * Navigation is up to the caller: survey/* sits outside the guarded groups.
 */
export function useFinishSurvey() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [language] = useLanguage();
  const complete = useCompleteOnboarding();
  return useMutation({
    mutationKey: ['onboarding', 'finish'],
    mutationFn: async (vars: FinishVars): Promise<FinishResult> => {
      const built = buildFinishPayload({
        ...vars,
        today: localToday(),
        nowIso: new Date().toISOString(),
        language,
        timeZone: deviceTimeZone(),
      });
      if (!built.ok) throw new SurveyIncompleteError(built.error);
      let strictnessKept = false;

      if (user) {
        assertSupabase();
        const p = built.payload;

        const { error: pErr } = await supabase.from('profiles').update(p.profile).eq('user_id', user.id);
        if (pErr) throw pErr;

        const { error: gErr } = await supabase.from('goals').insert({ user_id: user.id, ...p.goal });
        if (gErr) throw gErr;

        const { error: wErr } = await supabase.from('health_samples').insert({
          user_id: user.id,
          type: 'weight',
          unit: 'kg',
          value: p.weight.value,
          source: 'manual',
          start_at: p.weight.start_at,
          local_date: p.weight.local_date,
          metadata: { origin: 'survey' },
        });
        if (wErr) throw wErr;

        const { explanation, ...targets } = p.targets;
        const { error: tErr } = await supabase.from('nutrition_targets').insert({
          user_id: user.id,
          reason: 'manual',
          effective_from: p.goal.effective_from,
          ...targets,
          explanation: toJsonValue(explanation),
        });
        if (tErr) throw tErr;

        const { error: cErr } = await supabase.from('coach_settings').update(p.coach).eq('user_id', user.id);
        if (cErr) {
          if (!isStrictnessLock(cErr)) throw cErr;
          // Changed strictness less than 7 days ago: keep it, save the rest.
          const { strictness: _kept, ...rest } = p.coach;
          const { error: retryErr } = await supabase.from('coach_settings').update(rest).eq('user_id', user.id);
          if (retryErr) throw retryErr;
          strictnessKept = true;
        }

        // Raw answers last and best effort: a missing table (migration not applied yet) must not
        // block anyone from finishing onboarding.
        const { error: rErr } = await supabase.from('survey_responses').insert({
          mode: p.response.mode,
          survey_version: p.response.survey_version,
          answers: toJsonValue(p.response.answers),
        });
        if (rErr && __DEV__ && process.env.NODE_ENV !== 'test') console.warn('[AuraFit] survey_responses:', rErr.message);
      }

      if (vars.mode === 'onboarding') await complete.mutateAsync();
      return { strictnessKept };
    },
    onSuccess: () => qc.invalidateQueries(),
  });
}

/** Answers of the account's last saved survey (pre-fills "redo"); null when there are none. */
export function useLastSurveyAnswers(enabled: boolean) {
  const { user } = useAuth();
  return useQuery({
    queryKey: onboardingKeys.lastAnswers(user?.id ?? 'anonymous'),
    enabled: enabled && !!user && isSupabaseConfigured,
    retry: false,
    queryFn: async (): Promise<Record<string, unknown> | null> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('survey_responses')
        .select('answers')
        .eq('user_id', user!.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return isRecord(data?.answers) ? data.answers : null;
    },
  });
}
