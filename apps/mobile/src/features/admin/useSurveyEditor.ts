import { create } from 'zustand';

import { defaultSurveyConfig, type SurveyConfig } from '@/features/appConfig/survey';
import { useAuth } from '@/lib/auth';

import { useAdminConfig } from './api';
import {
  cleanSurveyConfig,
  countSurveyChanges,
  normalizeSurveyConfig,
  reduceSurvey,
  surveyIssues,
  type SurveyEditAction,
} from './surveyEditor';

/**
 * Unsaved survey edits, shared by the list (/admin/survey) and the question editor
 * (/admin/survey-question) – memory only, so going back and forth never loses them. Tied to the
 * account that made them.
 */
const useEdits = create<{ userId: string | null; edits: SurveyConfig | null }>(() => ({ userId: null, edits: null }));

/**
 * The survey being edited. Starting point: the saved draft, else the live version, else the
 * built-in questions (`defaultSurveyConfig()`).
 */
export function useSurveyEditor(enabled = true) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const query = useAdminConfig('survey', enabled);
  const stored = useEdits();
  const edits = stored.userId === userId ? stored.edits : null;

  const data = query.data;
  const liveBody = data?.live?.body ?? null;
  const live = normalizeSurveyConfig(liveBody ?? defaultSurveyConfig());
  /** What the server has for this editor (draft or live). */
  const saved = normalizeSurveyConfig(data?.draft?.body ?? liveBody ?? defaultSurveyConfig());
  const current = edits ?? saved;

  const dispatch = (action: SurveyEditAction) =>
    useEdits.setState((s) => {
      const base = (s.userId === userId ? s.edits : null) ?? saved;
      const next = reduceSurvey(base, action);
      return next === base ? s : { userId, edits: next };
    });

  return {
    query,
    data,
    /** Normalized config in the editor. */
    current,
    /** The body to save / publish. */
    body: cleanSurveyConfig(current),
    unsavedCount: edits ? countSurveyChanges(saved, current) : 0,
    /** Changes against the live version – what publishing would change. */
    publishCount: countSurveyChanges(live, current),
    issues: surveyIssues(current),
    /** The live (or draft) body failed its schema: the editor started from the defaults. */
    unreadable: !!data && ((!!data.live && !data.live.body) || (!!data.draft && !data.draft.body)),
    dispatch,
    /** Puts back edits carried across the Google confirmation (web). */
    restore: (config: SurveyConfig) => useEdits.setState({ userId, edits: normalizeSurveyConfig(config) }),
    /** Forget local edits (after saving, publishing or discarding). */
    reset: () => useEdits.setState({ userId, edits: null }),
  };
}

export type SurveyEditor = ReturnType<typeof useSurveyEditor>;
