import { health, time } from '@aurafit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { LocalAI } from '@/features/ai/LocalAI';
import { PreviewNote } from '@/features/workout/components/common';
import { BottomSheet, Button, GlassButton, MIN_TOUCH, SegmentedControl, Text, haptics, radii, spacing, typography, useTheme } from '@/ui';

import { useLogWeight } from '../api';
import { MIN_TREND_WEIGH_INS, checkEntry, parseWeightInput, trendAfter } from '../weightTrendView';

import { Glyph, useWeightFormat } from './weightBits';

const MIN_KG = 25;
const MAX_KG = 350;
const STEP = 0.1;

type Day = 'today' | 'yesterday';
type Saved = { kg: number; day: Day; date: string; prevTrend: number | null; newTrend: number | null; count: number };

export type WeightLogSheetProps = {
  visible: boolean;
  onClose: () => void;
  /** Weigh-ins already loaded by the page (trend, last reading, same-day check). */
  weighIns: readonly health.WeighIn[];
  today: string;
  /** Signed in with sync: saving is possible. */
  canSave: boolean;
};

/**
 * "Ghi cân nặng" bottom sheet (PRG-08, WeightLogSheet board): today / yesterday, a big number with
 * ±0.1 kg steppers (tap the number to type it), the last reading and a comparison with the trend
 * that warns past 1.5 kg (likely a typo). Saves through the health log's `useLogWeight`.
 * Mount it with a new `key` per opening so the form starts fresh.
 */
export function WeightLogSheet({ visible, onClose, weighIns, today, canSave }: WeightLogSheetProps) {
  const { t } = useTranslation(['health', 'common']);
  const { colors } = useTheme();
  const fmt = useWeightFormat();
  const logWeight = useLogWeight();

  const daily = health.dailyWeights(weighIns).filter((d) => d.date <= today);
  const last = daily.at(-1) ?? null;
  const yesterday = time.addDays(today, -1);

  const [day, setDay] = useState<Day>('today');
  const [value, setValue] = useState<number>(last ? Math.round(last.weightKg * 10) / 10 : 65);
  const [draft, setDraft] = useState<string | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);

  const date = day === 'today' ? today : yesterday;
  const series = health.weightTrend(daily, { until: today });
  const hasTrend = daily.length >= MIN_TREND_WEIGH_INS;
  const trendKg = hasTrend ? health.trendOn(series, date) : null;
  const existing = daily.find((d) => d.date === date) ?? null;
  const shown = draft != null ? (parseWeightInput(draft, MIN_KG, MAX_KG) ?? value) : value;
  const check = checkEntry(shown, trendKg);

  const commitDraft = () => {
    if (draft == null) return value;
    const parsed = parseWeightInput(draft, MIN_KG, MAX_KG);
    const next = parsed ?? value;
    setValue(next);
    setDraft(null);
    return next;
  };
  const step = (dir: 1 | -1) => {
    const base = commitDraft();
    haptics.selection();
    setValue(Math.min(MAX_KG, Math.max(MIN_KG, Math.round((base + dir * STEP) * 10) / 10)));
  };

  const save = () => {
    const kg = commitDraft();
    logWeight.mutate(
      { weightKg: kg, localDate: date },
      {
        onSuccess: () => {
          haptics.success();
          const prevTrend = hasTrend ? health.trendOn(series, today) : null;
          const count = new Set([...daily.map((d) => d.date), date]).size;
          const newTrend = count >= MIN_TREND_WEIGH_INS ? trendAfter(daily, date, kg, today) : null;
          setSaved({ kg, day, date, prevTrend, newTrend, count });
        },
        onError: () => haptics.error(),
      },
    );
  };

  const dateLabel = fmt.longDate(date);
  const dateLine = existing
    ? t('health:weightTrend.sheet.existing', { date: dateLabel, kg: fmt.one(existing.weightKg) })
    : day === 'yesterday'
      ? t('health:weightTrend.sheet.backfill', { date: dateLabel })
      : dateLabel;

  const diffText =
    check == null
      ? t('health:weightTrend.sheet.noTrend')
      : check.level === 'same'
        ? t('health:weightTrend.sheet.same')
        : t(`health:weightTrend.sheet.${check.level}`, { diff: fmt.signed(check.diffKg) });
  const warn = check != null && (check.level === 'off' || check.level === 'typo');

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={saved ? undefined : t('health:weightTrend.sheet.title')}
      accessibilityLabel={t('health:weightTrend.sheet.title')}
      maxHeight={0.92}
      headerRight={
        saved ? undefined : <GlassButton symbol="xmark" size={36} accessibilityLabel={t('common:actions.cancel')} onPress={onClose} />
      }>
      {saved ? (
        <View style={styles.saved}>
          <View style={[styles.savedIcon, { backgroundColor: colors.tintSoft }]}>
            <Glyph name="check" size={30} color={colors.tintText} strokeWidth={2.4} />
          </View>
          <Text variant="title" align="center" accessibilityRole="header">
            {t('health:weightTrend.sheet.saved', { kg: fmt.one(saved.kg) })}
          </Text>
          <Text variant="subheadline" align="center" style={styles.savedText}>
            {saved.day === 'yesterday'
              ? t('health:weightTrend.sheet.savedPast', { date: fmt.longDate(saved.date) })
              : saved.newTrend == null
                ? t('health:weightTrend.sheet.savedFew', { n: Math.min(3, saved.count) })
                : saved.prevTrend != null && fmt.one(saved.newTrend) === fmt.one(saved.prevTrend)
                  ? t('health:weightTrend.sheet.savedSame', { kg: fmt.one(saved.newTrend) })
                  : saved.prevTrend != null
                    ? t('health:weightTrend.sheet.savedNew', { kg: fmt.one(saved.newTrend), prev: fmt.one(saved.prevTrend) })
                    : t('health:weightTrend.sheet.savedFirst', { kg: fmt.one(saved.newTrend) })}
          </Text>
          <Text variant="footnote" color="secondary" align="center" style={styles.savedText}>
            {t('health:weightTrend.sheet.savedNote')}
          </Text>
          <Button title={t('health:weightTrend.sheet.done')} onPress={onClose} style={styles.stretch} />
        </View>
      ) : (
        <View style={styles.body}>
            {canSave ? <LocalAI onWeight={(kg) => { setDraft(null); setValue(kg); }} /> : null}
          {!canSave ? <PreviewNote text={t('health:weightTrend.sheet.preview')} /> : null}
          <View style={{ gap: spacing.sm }}>
            <SegmentedControl
              accessibilityLabel={t('health:weightTrend.sheet.dateA11y')}
              options={[
                { value: 'today', label: t('health:weightTrend.sheet.today') },
                { value: 'yesterday', label: t('health:weightTrend.sheet.yesterday') },
              ]}
              value={day}
              onChange={setDay}
            />
            <Text variant="footnote" color="secondary" align="center">
              {dateLine}
            </Text>
          </View>

          <View style={styles.stepRow}>
            <StepButton dir={-1} label={t('health:weightTrend.sheet.dec')} onPress={() => step(-1)} />
            <View style={styles.center}>
              <View style={styles.valueRow}>
                <TextInput
                  value={draft ?? fmt.one(value)}
                  onFocus={() => setDraft(fmt.one(value))}
                  onChangeText={setDraft}
                  onBlur={commitDraft}
                  onSubmitEditing={commitDraft}
                  keyboardType="decimal-pad"
                  returnKeyType="done"
                  selectTextOnFocus
                  maxLength={6}
                  accessibilityLabel={t('health:weightTrend.sheet.inputA11y')}
                  style={[styles.input, { color: colors.label, width: numberWidth(draft ?? fmt.one(value)) }]}
                />
                <Text variant="headline" color="secondary">
                  {t('health:weightTrend.unit')}
                </Text>
              </View>
              <Text variant="caption" color="tertiary" weight="400" align="center">
                {t('health:weightTrend.sheet.stepHint')}
              </Text>
            </View>
            <StepButton dir={1} label={t('health:weightTrend.sheet.inc')} onPress={() => step(1)} />
          </View>

          <View style={[styles.compare, { backgroundColor: colors.surfaceNested }]}>
            <View style={styles.compareCell}>
              <Text variant="caption" color="secondary" weight="400">
                {t('health:weightTrend.sheet.last')}
              </Text>
              <Text variant="subheadline" weight="600" style={styles.tabular}>
                {last
                  ? t('health:weightTrend.sheet.lastValue', { kg: fmt.one(last.weightKg), date: fmt.dayLabel(last.date) })
                  : t('health:weightTrend.sheet.lastNone')}
              </Text>
            </View>
            <View style={[styles.divider, { backgroundColor: colors.separator }]} />
            <View style={styles.compareCell} accessible accessibilityLiveRegion="polite">
              <Text variant="caption" color="secondary" weight="400">
                {trendKg != null ? t('health:weightTrend.sheet.vsTrend', { kg: fmt.one(trendKg) }) : t('health:weightTrend.sheet.vsTrendNone')}
              </Text>
              <Text variant="subheadline" weight="600" color={warn ? colors.warning : 'label'} style={styles.tabular}>
                {diffText}
              </Text>
            </View>
          </View>

          <View style={styles.hint}>
            <Glyph name="info" size={18} color={check?.level === 'typo' ? colors.warning : colors.secondaryLabel} strokeWidth={1.8} />
            <Text variant="subheadline" color={check?.level === 'typo' ? colors.warning : 'label'} style={styles.flex}>
              {check?.level === 'typo' ? t('health:weightTrend.sheet.typoWarn') : t('health:weightTrend.sheet.hint')}
            </Text>
          </View>

          {logWeight.isError ? (
            <Text variant="footnote" color="destructive">
              {t('health:weightTrend.sheet.error')}
            </Text>
          ) : null}
          <Button
            title={t('health:weightTrend.sheet.save', { kg: fmt.one(shown) })}
            loading={logWeight.isPending}
            disabled={!canSave}
            onPress={save}
          />
        </View>
      )}
    </BottomSheet>
  );
}

function StepButton({ dir, label, onPress }: { dir: 1 | -1; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.step, { backgroundColor: colors.surfaceNested, opacity: pressed ? 0.6 : 1 }]}>
      <Glyph name={dir > 0 ? 'plus' : 'minus'} size={24} color={colors.label} strokeWidth={2.2} />
    </Pressable>
  );
}

/**
 * Room for the digits at 60 pt. Without a width a web input is 20 characters wide, which covers the
 * minus button and pushes the unit off the sheet.
 */
const numberWidth = (text: string): number => Math.max(80, text.replace(/\D/g, '').length * 37 + 22);

const styles = StyleSheet.create({
  body: { gap: spacing.lg, paddingBottom: spacing.sm },
  stepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  step: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center' },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  input: {
    ...typography.metricLarge,
    fontSize: 60,
    lineHeight: 70,
    letterSpacing: -1,
    flexShrink: 1,
    minWidth: 0,
    minHeight: MIN_TOUCH,
    textAlign: 'center',
    padding: 0,
  },
  compare: { flexDirection: 'row', borderRadius: radii.inner },
  compareCell: { flex: 1, paddingHorizontal: spacing.md, paddingVertical: 10, gap: 2 },
  divider: { width: StyleSheet.hairlineWidth, marginVertical: 10 },
  hint: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 2 },
  flex: { flex: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
  saved: { alignItems: 'center', gap: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.sm },
  savedIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  savedText: { maxWidth: 320 },
  stretch: { alignSelf: 'stretch', marginTop: spacing.sm },
});
