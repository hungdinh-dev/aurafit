import { useReducer, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useIsOnline } from '@/features/pwa/useIsOnline';
import { ErrorCard } from '@/features/workout/components/common';
import { haptics } from '@/ui';

import { entryOf, formReducer, initForm, partsWith, savedOf } from '../form';
import { useSaveCheckin, type SaveResult } from '../save';
import { useCheckedDays, useCheckinStart, useReplyFacts, type CheckinStart } from '../useCheckinData';
import { usePartsText } from '../useCheckinText';
import { CheckinForm } from './CheckinForm';
import { CheckinReply } from './CheckinReply';
import { CheckinRules } from './CheckinRules';
import { FormSkeleton } from './CheckinSkeleton';

export type CheckinView = 'form' | 'reply' | 'rules';

interface ViewProps {
  view: CheckinView;
  onView: (view: CheckinView) => void;
  morning: boolean;
  onClose: () => void;
}

/** Everything inside the sheet. Mounted while it is open, so nothing is loaded before. */
export function CheckinContent(props: ViewProps) {
  const { t } = useTranslation('checkin');
  const online = useIsOnline();
  const { start: loaded, isLoading, retry } = useCheckinStart();
  const [start, setStart] = useState<CheckinStart | null>(null);
  // The first numbers stay: a later refresh must not undo what the user is changing.
  if (start === null && loaded !== null) setStart(loaded);

  if (start) return <Visit start={start} {...props} />;
  if (isLoading) return <FormSkeleton />;
  return <ErrorCard message={t(online ? 'load.error' : 'load.offline')} onRetry={retry} />;
}

/** One opening of the sheet: the form, then the reply about what was saved. */
function Visit({ start, view, onView, morning, onClose }: ViewProps & { start: CheckinStart }) {
  const { t } = useTranslation('checkin');
  const partsText = usePartsText();
  const [form, dispatch] = useReducer(formReducer, start, (s) => initForm({ weightKg: s.weight.kg, sleep: s.sleep.times }, s.saved));
  // Another view was open before: the form takes the focus back.
  const [returned, setReturned] = useState(false);
  const [result, setResult] = useState<SaveResult | null>(null);
  const save = useSaveCheckin();
  // Loaded while the user fills in the form, so the reply is there at once.
  const facts = useReplyFacts(start.today);
  const checkedDays = useCheckedDays(start.today);

  const show = (next: CheckinView) => {
    if (next === 'form') setReturned(true);
    onView(next);
  };

  const onSave = () => {
    const entry = entryOf(form);
    save.mutate(
      { day: start.today, now: new Date(), entry },
      {
        onSuccess: (done) => {
          dispatch({ type: 'saved', entry, parts: done.saved });
          setResult(done);
          if (done.failed.length > 0) {
            haptics.error();
            return;
          }
          haptics.success();
          show('reply');
        },
        onError: () => {
          setResult({ saved: [], failed: partsWith(form, 'marked') });
          haptics.error();
        },
      },
    );
  };

  if (view === 'rules') return <CheckinRules onBack={() => show('reply')} />;
  if (view === 'reply') {
    return (
      <CheckinReply
        today={start.today}
        saved={savedOf(form)}
        facts={facts}
        checkedDays={checkedDays}
        hideNumbers={start.hideNumbers}
        onWhy={() => show('rules')}
        onEdit={() => show('form')}
        onClose={onClose}
      />
    );
  }

  const waiting = save.isPending && save.isPaused;
  const marked = partsWith(form, 'marked');
  const failed = save.isPending ? [] : (result?.failed ?? []).filter((part) => marked.includes(part));
  const saved = result?.saved ?? [];
  const message = waiting
    ? t('save.queued')
    : failed.length === 0
      ? null
      : saved.length > 0
        ? t('save.someFailed', { saved: partsText(saved), failed: partsText(failed) })
        : t('save.failed', { parts: partsText(failed) });

  return (
    <CheckinForm
      start={start}
      form={form}
      dispatch={dispatch}
      morning={morning}
      returned={returned}
      busy={save.isPending}
      waiting={waiting}
      failed={failed}
      message={message}
      onSave={onSave}
      onReview={() => show('reply')}
      onClose={onClose}
    />
  );
}
