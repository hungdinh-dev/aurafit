import { type Dispatch } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { PreviewNote } from '@/features/workout/components/common';
import { Button, Text, spacing } from '@/ui';

import { partsWith, statusOf, type CheckinForm as Form, type CheckinPart, type FormAction } from '../form';
import { hintOf, weightNoteOf } from '../hints';
import type { CheckinStart } from '../useCheckinData';
import { usePartsText, useTextScale } from '../useCheckinText';
import { FeelingCard } from './FeelingCard';
import { FirstLine } from './FirstLine';
import { SheetBody } from './SheetBody';
import { SleepCard } from './SleepCard';
import { WeightCard } from './WeightCard';

/** Narrower than this, the names of all three parts do not fit on the button (at the default text size). */
const NARROW = 360;

/** Weight, sleep and how the user feels; "Lưu" names exactly what it will save (board CI1a). */
export function CheckinForm({ start, form, dispatch, morning, returned, busy, waiting, failed, message, onSave, onReview, onClose }: {
  start: CheckinStart;
  form: Form;
  dispatch: Dispatch<FormAction>;
  morning: boolean;
  /** The user came back from the reply. */
  returned: boolean;
  busy: boolean;
  /** Offline: the save goes out later. */
  waiting: boolean;
  /** Parts the last try could not save. */
  failed: readonly CheckinPart[];
  /** What went wrong, or why it waits. */
  message: string | null;
  onSave: () => void;
  onReview: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation(['checkin', 'common']);
  const { width } = useWindowDimensions();
  const partsText = usePartsText();
  const scale = useTextScale();
  const status = statusOf(form);
  const marked = partsWith(form, 'marked');
  // With the numbers hidden, the sleep times are the only dim ones on screen.
  const hint = hintOf(form, start.hideNumbers ? 'suggested' : start.weight.note);
  const narrow = width < NARROW * scale;

  const action = () => {
    // Without an account nothing can be saved, and offline the save goes out by itself.
    if (start.guest || waiting) return <Button title={t('common:actions.close')} variant="gray" onPress={onClose} />;
    if (marked.length === 0) {
      return partsWith(form, 'saved').length > 0 ? (
        <Button title={t('save.again')} variant="tinted" onPress={onReview} />
      ) : (
        <Button title={t('save.none')} disabled />
      );
    }
    const onlyFailed = marked.every((part) => failed.includes(part));
    const title = onlyFailed
      ? t('common:actions.retry')
      : marked.length === 3 && narrow
        ? t('save.all')
        : t('save.parts', { parts: partsText(marked) });
    return <Button title={title} loading={busy} onPress={onSave} style={styles.save} />;
  };

  return (
    <SheetBody
      footer={
        <>
          <View aria-live="polite">
            {message ? (
              <Text variant="footnote" color={waiting ? 'secondary' : 'destructive'} align="center" style={styles.message}>
                {message}
              </Text>
            ) : null}
          </View>
          {action()}
        </>
      }>
      <FirstLine takesFocus={returned} variant="footnote" color="secondary" style={styles.hint}>
        {t(`hint.${hint}`)}
      </FirstLine>
      <View style={[styles.cards, busy ? styles.still : null]}>
        {start.guest ? <PreviewNote text={t('guest')} /> : null}
        <WeightCard
          kg={form.weight.value}
          status={status.weight}
          note={t(`weight.note.${weightNoteOf(start.weight.note, status.weight, morning)}`, { count: start.weight.daysAgo })}
          hidden={start.hideNumbers}
          onStep={(kg) => dispatch({ type: 'weightBy', kg })}
          onTick={() => dispatch({ type: 'tick', part: 'weight' })}
        />
        <SleepCard
          times={form.sleep.value}
          status={status.sleep}
          source={start.sleep.note}
          onStep={(end, min) => dispatch({ type: 'sleepBy', end, min })}
          onTick={() => dispatch({ type: 'tick', part: 'sleep' })}
        />
        <FeelingCard value={form.feeling.value} onPick={(value) => dispatch({ type: 'feel', value })} />
      </View>
    </SheetBody>
  );
}

const styles = StyleSheet.create({
  hint: { marginBottom: spacing.md },
  cards: { gap: 10 },
  // What is being saved must not change meanwhile.
  still: { pointerEvents: 'none' },
  message: { marginBottom: spacing.sm },
  save: { paddingHorizontal: spacing.md },
});
