import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Switch, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import {
  Card,
  GroupedList,
  ListRow,
  SegmentedControl,
  Skeleton,
  SkeletonText,
  Text,
  TextField,
  radii,
  spacing,
  useTheme,
} from '@/ui';

import { computeDraft, type MealDraft } from '../analysis';
import { useMealDraft } from '../draft';
import { useItemLabels } from './itemLabels';
import { ListSkeleton } from './loading';

/**
 * Editing state of the draft in `useMealDraft`: clarifying answers live in the store (so the item
 * editor, screen 62, starts from the same numbers); "save to My foods" is local.
 */
export function useDraftEditing(draft: MealDraft | null) {
  const answers = useMealDraft((s) => s.answers);
  const setAnswer = useMealDraft((s) => s.setAnswer);
  const [saveToLibrary, setSaveToLibrary] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [prevDraft, setPrevDraft] = useState(draft);
  if (draft !== prevDraft) {
    // New analysis → default name (render-time state sync, no effect). Item edits keep a typed name.
    const fresh = !prevDraft || draft?.aiRequestId !== prevDraft.aiRequestId;
    setPrevDraft(draft);
    if (fresh) setSaveName(draft?.items[0]?.name ?? '');
  }
  const computed = useMemo(() => (draft ? computeDraft(draft, answers) : null), [draft, answers]);
  return { answers, setAnswer, saveToLibrary, setSaveToLibrary, saveName, setSaveName, computed };
}

export type DraftEditing = ReturnType<typeof useDraftEditing>;

const signed = (n: number) => (n === 0 ? '±0' : `${n > 0 ? '+' : '−'}${Math.abs(n)}`);

/**
 * Totals, clarifying questions (≤ 3), items and "save to My foods" (NUT-03 / NUT-05). Tapping an
 * item opens "Sửa món" (screen 62) for its name, portion and cooking method.
 */
export function DraftEditor({ draft, editing }: { draft: MealDraft; editing: DraftEditing }) {
  const { t } = useTranslation(['nutrition', 'common', 'today']);
  const router = useRouter();
  const { colors } = useTheme();
  const f = useFormat();
  const labels = useItemLabels();
  const totals = editing.computed?.totals;

  return (
    <View style={styles.gap}>
      {totals ? (
        <Card>
          <View style={styles.totalsRow}>
            <Text variant="metricLarge">{f.num(totals.kcal)}</Text>
            <Text variant="headline" color="secondary">
              {t('nutrition:kcal')}
            </Text>
          </View>
          <View style={styles.macros}>
            <Text variant="subheadline" color={colors.data.protein} weight="600">
              {t('nutrition:macroShort.protein', { g: f.num(totals.protein_g, 1) })}
            </Text>
            <Text variant="subheadline" color={colors.data.carb} weight="600">
              {t('nutrition:macroShort.carb', { g: f.num(totals.carb_g, 1) })}
            </Text>
            <Text variant="subheadline" color={colors.data.fat} weight="600">
              {t('nutrition:macroShort.fat', { g: f.num(totals.fat_g, 1) })}
            </Text>
            <Text variant="subheadline" color={colors.data.sugar} weight="600">
              {t('nutrition:macroShort.sugar', { g: f.num(totals.sugar_g, 1) })}
            </Text>
          </View>
        </Card>
      ) : null}

      {draft.questions.map((q) => (
        <View key={q.id} style={styles.question}>
          <Text variant="footnote" color="secondary" style={styles.caption}>
            {q.question}
          </Text>
          <SegmentedControl
            accessibilityLabel={q.question}
            value={editing.answers[q.id] ?? ''}
            onChange={(v) => editing.setAnswer(q.id, v)}
            options={q.labels.map((o) => ({
              value: o.id,
              label: `${o.label} ${signed(o.kcalDelta)}`,
              accessibilityLabel: t('nutrition:confirm.optionA11y', { label: o.label, delta: signed(o.kcalDelta) }),
            }))}
          />
        </View>
      ))}

      <GroupedList header={t('nutrition:confirm.items')} footer={t('nutrition:confirm.itemsHint')}>
        {(editing.computed?.items ?? []).map((item, i) => {
          const badge = labels.badge({
            confidence: item.confidence,
            clarifications: item.clarifications,
            saved_food_id: item.savedFoodId,
            barcode: item.barcode,
          });
          return (
            <ListRow
              key={`${item.name}-${i}`}
              title={item.name}
              subtitle={[item.portionText, badge].filter(Boolean).join(' · ') || undefined}
              value={t('nutrition:kcalValue', { kcal: f.num(item.final.kcal) })}
              accessibilityLabel={t('nutrition:confirm.editItemA11y', {
                name: item.name,
                kcal: f.num(item.final.kcal),
              })}
              onPress={() => router.push({ pathname: '/food/edit-item', params: { mode: 'draft', index: String(i) } })}
            />
          );
        })}
      </GroupedList>

      <GroupedList>
        <ListRow
          title={t('nutrition:confirm.saveToLibrary')}
          trailing={
            <Switch
              value={editing.saveToLibrary}
              onValueChange={editing.setSaveToLibrary}
              trackColor={{ true: colors.success, false: colors.fill }}
              accessibilityLabel={t('nutrition:confirm.saveToLibrary')}
            />
          }
        />
      </GroupedList>
      {editing.saveToLibrary ? (
        <TextField
          value={editing.saveName}
          onChangeText={editing.setSaveName}
          maxLength={120}
          accessibilityLabel={t('nutrition:confirm.saveToLibrary')}
          placeholder={draft.items[0]?.name}
        />
      ) : null}
    </View>
  );
}

/**
 * The result `DraftEditor` will show, pulsing while the AI works (static captions real). Put it
 * in a `SkeletonGroup` with the screen's own heading placeholder.
 */
export function DraftEditorSkeleton() {
  const { t } = useTranslation('nutrition');
  return (
    <View style={styles.gap}>
      <Card>
        <View style={styles.totalsSkeleton}>
          <SkeletonText variant="metricLarge" width={112} />
          <Text variant="headline" color="secondary">
            {t('kcal')}
          </Text>
        </View>
        <View style={styles.macros}>
          {[0, 1, 2, 3].map((i) => (
            <SkeletonText key={i} variant="subheadline" width={56} />
          ))}
        </View>
      </Card>
      <ListSkeleton header={t('confirm.items')} footer={t('confirm.itemsHint')} rows={2} subtitle value />
      <GroupedList>
        <ListRow
          title={t('confirm.saveToLibrary')}
          trailing={<Skeleton width={51} height={31} radius={radii.pill} />}
        />
      </GroupedList>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.lg },
  totalsRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  totalsSkeleton: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  macros: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginTop: spacing.xs },
  question: { gap: 6 },
  caption: { paddingHorizontal: spacing.lg },
});
