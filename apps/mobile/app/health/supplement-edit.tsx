import { health } from '@aurafit/core';
import { useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type TextInput } from 'react-native';

import { ThemedSwitch } from '@/features/appearance/components';
import { BackHeader } from '@/features/coach/components/BackHeader';
import { remindersAvailable } from '@/features/health/reminders';
import { unitLabel } from '@/features/health/supplementFormat';
import { useArchiveSupplement, useSaveSupplement, useSupplements, type SupplementRow } from '@/features/health/tracking';
import { toJson } from '@/features/coach/lib/json';
import { useAuth } from '@/lib/auth';
import { useGoBack } from '@/lib/useGoBack';
import { useUnsavedChangesGuard } from '@/lib/useUnsavedChangesGuard';
import {
  Button,
  Card,
  Chip,
  GroupedList,
  ListRow,
  Screen,
  SegmentedControl,
  SkeletonRows,
  Text,
  TextField,
  dialog,
  haptics,
  spacing,
} from '@/ui';

type IngredientDraft = { name: string; amount: string; unit: health.SupplementIngredient['unit'] };

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const parseNum = (s: string): number | null => {
  const v = Number(s.trim().replace(',', '.'));
  return s.trim() && Number.isFinite(v) ? v : null;
};
const numText = (n: number | null | undefined) => (n == null ? '' : String(n));

/** Thêm / sửa thực phẩm chức năng: waits for the row (edit), then the form starts from it. */
export default function SupplementEditScreen() {
  const { t } = useTranslation('health');
  const { id } = useLocalSearchParams<{ id?: string }>();
  const list = useSupplements();
  const existing = id ? (list.data ?? []).find((r) => r.id === id) : undefined;

  if (id && !existing) {
    return (
      <>
        <BackHeader />
        <Screen title={t('supp.form.editTitle')}>
          {list.isPending ? (
            <SkeletonRows rows={3} />
          ) : (
            <Text variant="subheadline" color="secondary">
              {t('supp.form.notFound')}
            </Text>
          )}
        </Screen>
      </>
    );
  }
  return <SupplementForm key={existing?.id ?? 'new'} existing={existing} />;
}

function SupplementForm({ existing }: { existing?: SupplementRow }) {
  const { t } = useTranslation(['health', 'common', 'nutrition']);
  const goBack = useGoBack();
  const { user } = useAuth();
  const save = useSaveSupplement();
  const archive = useArchiveSupplement();
  const doses0 = existing ? health.parseDoses(existing.doses) : null;

  const [name, setName] = useState(existing?.name ?? '');
  const [kind, setKind] = useState<'supplement' | 'medicine'>(existing?.kind === 'medicine' ? 'medicine' : 'supplement');
  const [doseAmount, setDoseAmount] = useState(existing ? numText(existing.dose_amount) : '1');
  const [doseUnit, setDoseUnit] = useState<health.SupplementDoseUnit>(() =>
    !existing
      ? 'capsule'
      : (health.SUPPLEMENT_DOSE_UNITS as readonly string[]).includes(existing.dose_unit)
        ? (existing.dose_unit as health.SupplementDoseUnit)
        : 'other',
  );
  const [anchors, setAnchors] = useState<health.DoseAnchor[]>(
    doses0 ? doses0.map((d) => d.anchor) : ['after_breakfast', 'after_dinner'],
  );
  const [times, setTimes] = useState<Partial<Record<health.DoseAnchor, string>>>(() =>
    doses0 ? Object.fromEntries(doses0.map((d) => [d.anchor, d.time])) : {},
  );
  const [weekdays, setWeekdays] = useState<number[] | null>(existing ? health.normalizeWeekdays(existing.weekdays) : null);
  const [ingredients, setIngredients] = useState<IngredientDraft[]>(() =>
    existing
      ? health.parseIngredients(existing.ingredients).map((i) => ({ name: i.name, amount: numText(i.amount), unit: i.unit }))
      : [],
  );
  const [stock, setStock] = useState(existing ? numText(existing.stock_count) : '');
  const [remind, setRemind] = useState(existing?.remind ?? true);
  const [note, setNote] = useState(existing?.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const [nameMissing, setNameMissing] = useState(false);
  const nameInput = useRef<ComponentRef<typeof TextInput>>(null);

  // Unsaved changes: compare with the values the form opened with.
  const snapshot = JSON.stringify([name, kind, doseAmount, doseUnit, anchors, times, weekdays, ingredients, stock, remind, note]);
  const [initial] = useState(snapshot);
  const { allowLeave } = useUnsavedChangesGuard(snapshot !== initial);

  const toggleAnchor = (a: health.DoseAnchor) =>
    setAnchors((cur) => (cur.includes(a) ? cur.filter((x) => x !== a) : cur.length >= 6 ? cur : [...cur, a]));
  const toggleDay = (d: number) =>
    setWeekdays((cur) => {
      const base = cur ?? [1, 2, 3, 4, 5, 6, 7];
      const next = base.includes(d) ? base.filter((x) => x !== d) : [...base, d];
      return next.length === 0 ? cur : health.normalizeWeekdays(next);
    });

  const timeOf = (a: health.DoseAnchor) => times[a] ?? health.DOSE_ANCHORS[a];
  const badTime = anchors.some((a) => !TIME_RE.test(timeOf(a)));

  const onSave = () => {
    const amount = parseNum(doseAmount);
    if (!name.trim()) {
      setError(null);
      setNameMissing(true);
      haptics.error();
      nameInput.current?.focus();
      return;
    }
    if (anchors.length === 0) return setError(t('health:supp.form.doseRequired'));
    if (badTime) return setError(t('health:supp.form.timeInvalid'));
    const stockNum = parseNum(stock);
    const ingr = ingredients
      .map((i) => ({ name: i.name.trim(), amount: parseNum(i.amount) ?? 0, unit: i.unit }))
      .filter((i) => i.name && i.amount > 0);
    const input = {
      name: name.trim().slice(0, 80),
      kind,
      dose_amount: amount != null && amount > 0 ? Math.min(100, amount) : 1,
      dose_unit: doseUnit,
      doses: toJson(health.buildDoses(anchors.map((a) => ({ anchor: a, time: timeOf(a) })))),
      ingredients: toJson(ingr),
      weekdays,
      stock_count: stockNum != null && stockNum >= 0 ? Math.round(stockNum * 10) / 10 : null,
      remind,
      note: note.trim() ? note.trim().slice(0, 300) : null,
    };
    const stockChanged = !existing || existing.stock_count !== input.stock_count;
    setError(null);
    save.mutate(
      { id: existing?.id ?? null, input, stockChanged },
      {
        onSuccess: () => {
          haptics.success();
          allowLeave();
          goBack();
        },
        onError: () => {
          haptics.error();
          setError(t('health:supp.saveError'));
        },
      },
    );
  };

  const onStop = async () => {
    if (!existing) return;
    const ok = await dialog.confirm({
      title: t('health:supp.form.stopTitle', { name: existing.name }),
      message: t('health:supp.form.stopBody'),
      confirmLabel: t('health:supp.form.stop'),
      cancelLabel: t('common:actions.cancel'),
      destructive: true,
    });
    if (!ok) return;
    archive.mutate(existing.id, {
      onSuccess: () => {
        haptics.success();
        allowLeave();
        goBack();
      },
      onError: () => haptics.error(),
    });
  };

  const unitAmount = parseNum(doseAmount) ?? 1;

  return (
    <>
      <BackHeader />
      <Screen title={existing ? t('health:supp.form.editTitle') : t('health:supp.form.newTitle')}>
        <>
          <Card style={styles.stack}>
            <TextField
              label={t('health:supp.form.name')}
              placeholder={t('health:supp.form.namePlaceholder')}
              value={name}
              onChangeText={(v) => {
                setNameMissing(false);
                setName(v);
              }}
              maxLength={80}
              ref={nameInput}
              error={nameMissing}
              message={nameMissing ? t('health:supp.form.nameRequired') : undefined}
            />
            <Text variant="footnote" color="secondary">
              {t('health:supp.form.kind')}
            </Text>
            <SegmentedControl
              accessibilityLabel={t('health:supp.form.kind')}
              value={kind}
              onChange={setKind}
              options={[
                { value: 'supplement', label: t('health:supp.kind.supplement') },
                { value: 'medicine', label: t('health:supp.kind.medicine') },
              ]}
            />
            <TextField
              label={t('health:supp.form.dose')}
              value={doseAmount}
              onChangeText={setDoseAmount}
              keyboardType="decimal-pad"
              maxLength={6}
            />
            <View style={styles.chips}>
              {health.SUPPLEMENT_DOSE_UNITS.map((u) => (
                <Chip key={u} label={unitLabel(t, u, unitAmount)} selected={doseUnit === u} onPress={() => setDoseUnit(u)} />
              ))}
            </View>
          </Card>

          <Card style={styles.stack}>
            <Text variant="headline" accessibilityRole="header">
              {t('health:supp.form.when')}
            </Text>
            <Text variant="footnote" color="secondary">
              {t('health:supp.form.whenHint')}
            </Text>
            <View style={styles.chips}>
              {health.DOSE_ANCHOR_KEYS.map((a) => (
                <Chip
                  key={a}
                  label={t(`health:supp.anchor.${a}`)}
                  selected={anchors.includes(a)}
                  onPress={() => toggleAnchor(a)}
                />
              ))}
            </View>
            {[...anchors]
              .sort((a, b) => health.DOSE_ANCHOR_KEYS.indexOf(a) - health.DOSE_ANCHOR_KEYS.indexOf(b))
              .map((a) => (
                <TextField
                  key={a}
                  label={t('health:supp.form.time', { anchor: t(`health:supp.anchor.${a}`) })}
                  value={timeOf(a)}
                  onChangeText={(v) => setTimes((cur) => ({ ...cur, [a]: v }))}
                  maxLength={5}
                  keyboardType="numbers-and-punctuation"
                  error={!TIME_RE.test(timeOf(a))}
                  message={!TIME_RE.test(timeOf(a)) ? t('health:supp.form.timeInvalid') : undefined}
                />
              ))}
            <Text variant="footnote" color="secondary">
              {t('health:supp.form.days')}
            </Text>
            <View style={styles.chips}>
              <Chip label={t('health:supp.form.everyDay')} selected={weekdays == null} onPress={() => setWeekdays(null)} />
              {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                <Chip
                  key={d}
                  label={t(`nutrition:weekdays.${d as 1 | 2 | 3 | 4 | 5 | 6 | 7}`)}
                  selected={weekdays != null && weekdays.includes(d)}
                  onPress={() => toggleDay(d)}
                />
              ))}
            </View>
          </Card>

          <Card style={styles.stack}>
            <Text variant="headline" accessibilityRole="header">
              {t('health:supp.form.ingredients')}
            </Text>
            <Text variant="footnote" color="secondary">
              {t('health:supp.form.ingredientsHint')}
            </Text>
            {ingredients.map((ing, idx) => (
              <View key={idx} style={styles.ingredient}>
                <View style={styles.ingName}>
                  <TextField
                    label={t('health:supp.form.ingredientName')}
                    value={ing.name}
                    onChangeText={(v) => setIngredients((cur) => cur.map((x, i) => (i === idx ? { ...x, name: v } : x)))}
                    maxLength={40}
                  />
                </View>
                <View style={styles.ingAmount}>
                  <TextField
                    label={t('health:supp.form.ingredientAmount')}
                    value={ing.amount}
                    onChangeText={(v) => setIngredients((cur) => cur.map((x, i) => (i === idx ? { ...x, amount: v } : x)))}
                    keyboardType="decimal-pad"
                    maxLength={8}
                  />
                </View>
                <View style={styles.chips}>
                  {health.INGREDIENT_UNITS.map((u) => (
                    <Chip
                      key={u}
                      label={u}
                      selected={ing.unit === u}
                      onPress={() => setIngredients((cur) => cur.map((x, i) => (i === idx ? { ...x, unit: u } : x)))}
                    />
                  ))}
                  <Chip
                    symbol="trash.fill"
                    label={t('common:actions.delete')}
                    onPress={() => setIngredients((cur) => cur.filter((_, i) => i !== idx))}
                  />
                </View>
              </View>
            ))}
            {ingredients.length < 12 ? (
              <Button
                title={t('health:supp.form.addIngredient')}
                variant="gray"
                size="medium"
                symbol="plus.circle.fill"
                onPress={() => setIngredients((cur) => [...cur, { name: '', amount: '', unit: 'mg' }])}
              />
            ) : null}
          </Card>

          <Card style={styles.stack}>
            <TextField
              label={t('health:supp.form.stock')}
              message={t('health:supp.form.stockHint')}
              value={stock}
              onChangeText={setStock}
              keyboardType="decimal-pad"
              maxLength={7}
            />
            <TextField label={t('health:supp.form.note')} value={note} onChangeText={setNote} maxLength={300} multiline />
          </Card>

          <GroupedList footer={remindersAvailable ? undefined : t('health:supp.remindWeb')}>
            <ListRow
              title={t('health:supp.form.remind')}
              value={remindersAvailable ? undefined : t('health:supp.form.remindWebOff')}
              trailing={
                <ThemedSwitch
                  value={remind}
                  onValueChange={setRemind}
                  accessibilityLabel={t('health:supp.form.remind')}
                  unavailable={!remindersAvailable}
                />
              }
            />
          </GroupedList>

          {error ? (
            <Text variant="subheadline" color="destructive" accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
          <Button title={t('health:supp.form.save')} onPress={onSave} loading={save.isPending} disabled={!user} />
          {existing ? (
            <Button
              title={t('health:supp.form.stop')}
              variant="gray"
              destructive
              onPress={() => void onStop()}
              disabled={archive.isPending}
            />
          ) : null}
          <Text variant="caption" color="secondary">
            {t('health:supp.disclaimer')}
          </Text>
        </>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  ingredient: { gap: spacing.xs, paddingBottom: spacing.sm },
  ingName: {},
  ingAmount: {},
});
