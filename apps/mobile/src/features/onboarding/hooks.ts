import { useNavigation, useRouter, type Href } from 'expo-router';

import { useSurveyQuestions } from '@/features/appConfig/api';
import { localToday } from '@/features/coach/lib/clock';
import { useLanguage } from '@/i18n';
import { useAuth } from '@/lib/auth';

import { visibleFor } from './draft';
import { useSurveyDraft } from './store';

/** Everything a survey screen needs: live questions, the draft (+ actions), today, the visible list. */
export function useSurvey() {
  const { questions, version, loading } = useSurveyQuestions();
  const s = useSurveyDraft();
  const [lang] = useLanguage();
  const today = localToday();
  return { questions, version, loading, s, today, lang, visible: visibleFor(questions, s) };
}

/**
 * Back/forward between survey screens. Forward pushes (native back gesture and browser Back keep
 * working); back pops when there is history, otherwise (reload, resumed draft) replaces with the
 * previous step. The first question leaves to Welcome (signed out) or Today (redo).
 */
export function useSurveyNav() {
  const router = useRouter();
  const navigation = useNavigation();
  const { isSignedIn } = useAuth();
  const mode = useSurveyDraft((s) => s.mode);
  const exit: Href | null = !isSignedIn ? '/welcome' : mode === 'redo' ? '/today' : null;
  return {
    /** False on the first question of a signed-in onboarding opened without history (nowhere to go). */
    canLeave: (hasPrev: boolean) => hasPrev || navigation.canGoBack() || exit != null,
    back(prev: Href | null) {
      if (router.canGoBack()) router.back();
      else if (prev) router.replace(prev);
      else if (exit) router.replace(exit);
    },
    push: (href: Href) => router.push(href),
    replace: (href: Href) => router.replace(href),
  };
}
