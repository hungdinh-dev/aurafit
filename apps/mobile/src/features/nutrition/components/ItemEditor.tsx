import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import {
  Card,
  Chip,
  GroupedList,
  ListRow,
  MIN_TOUCH,
  SegmentedControl,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  SymbolIcon,
  Text,
  TextField,
  haptics,
  radii,
  spacing,
  useTheme,
  type SFSymbol,
} from '@/ui';

import {
  COOKING_METHODS,
  EXTRAS,
  computeEdited,
  confidenceLevel,
  cookingDelta,
  extraDelta,
  pickCandidate,
  renameTo,
  searchCandidates,
  withManualBase,
  type FoodCandidate,
  type ItemEditState,
} from '../itemEdit';
import {
  amountFor,
  availableUnits,
  canStep,
  factorFor,
  formatAmount,
  gramsFor,
  gramsPerUnit,
  onHalfGrid,
  portionTextFor,
  quickAmounts,
  stepAmount,
} from '../portion';
import { useFocusRing } from './focusRing';
import { useItemLabels } from './itemLabels';

export type ItemEditorProps = {
  /** `saved` = a My-foods entry: no cooking / extras (they could not be told apart later). */
  mode: 'draft' | 'meal' | 'saved';
  value: ItemEditState;
  onChange: (next: ItemEditState) => void;
  /** State when the screen opened (delta, "original" line). */
  initial: ItemEditState;
  originalText: string | null;
  /** AI confidence of the item (null = not an AI guess). */
  confidence: number | null;
  /** The item was already edited / confirmed by the user. */
  wasEdited: boolean;
  /** Dishes to switch to (My foods + recent). */
  candidates: readonly FoodCandidate[];
  /** Parts count when editing a combo (portion only, numbers derived from the parts). */
  comboCount?: number | null;
};

/**
 * Body of "Sửa món" (screen 62 – NUT-02/03/13/16): confidence, dish (search My foods / recent or
 * free text), Vietnamese portion units with stepper and ½·1·1½·2, live nutrition, cooking method,
 * hidden extras and manual numbers. Everything is computed on device.
 */
export function ItemEditor({
  mode,
  value,
  onChange,
  initial,
  originalText,
  confidence,
  wasEdited,
  candidates,
  comboCount,
}: ItemEditorProps) {
  const { t } = useTranslation(['nutrition', 'today', 'common']);
  const { colors } = useTheme();
  const f = useFormat();
  const labels = useItemLabels();
  const [query, setQuery] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(false);

  const combo = comboCount != null;
  const n = computeEdited(value);
  const initialKcal = computeEdited(initial).kcal;
  const addedKcal =
    (cookingDelta(value.cooking, value.factor).kcal ?? 0) +
    value.extras.reduce((s, id) => s + (extraDelta(id).kcal ?? 0), 0);

  // --- confidence -------------------------------------------------------------------------------
  const changedDish = value.name !== initial.name || value.savedFoodId !== initial.savedFoodId;
  const aiLevel = confidenceLevel(confidence);
  const level = wasEdited || changedDish ? 'user' : (aiLevel ?? 'none');

  // --- dish search --------------------------------------------------------------------------------
  const searching = query != null && query.trim().length > 0;
  const hits = searching ? searchCandidates(query, candidates) : [];

  // --- portion ------------------------------------------------------------------------------------
  const units = availableUnits(value.ref);
  const amount = amountFor(value.unit, value.factor, value.ref);
  const grams = gramsFor(value.factor, value.ref);
  const amountText = `${onHalfGrid(amount) || value.unit === 'gram' ? '' : '≈ '}${formatAmount(amount, value.unit, labels.decimal)}`;
  const setAmount = (next: number) => onChange({ ...value, factor: factorFor(value.unit, next, value.ref) });
  const step = (dir: 1 | -1) => {
    haptics.selection();
    setAmount(stepAmount(value.unit, amount, dir));
  };
  const refAmountText =
    value.unit === 'gram' && value.ref.unit !== 'gram'
      ? t('nutrition:edit.approxIn', {
          amount: formatAmount(amountFor(value.ref.unit, value.factor, value.ref), value.ref.unit, labels.decimal),
          unit: labels.unitLabel(value.ref.unit, amountFor(value.ref.unit, value.factor, value.ref)),
        })
      : grams != null && value.unit !== 'gram'
        ? t('nutrition:edit.approxGrams', { g: f.num(grams) })
        : null;
  const perUnit = value.unit !== value.ref.unit && value.unit !== 'gram' ? gramsPerUnit(value.unit, value.ref) : null;
  const refText = portionTextFor(value.ref.unit, value.ref.count, value.ref, labels.unitLabel, labels.decimal);

  return (
    <View style={styles.gap}>
      {mode !== 'saved' ? <ConfidenceCard level={level} /> : null}

      {/* Dish */}
      <View style={styles.section}>
        <TextField
          label={t('nutrition:edit.name')}
          value={value.name}
          onChangeText={(text) => {
            setQuery(text);
            onChange(renameTo(value, text));
          }}
          placeholder={t('nutrition:edit.searchPlaceholder')}
          maxLength={120}
          autoCorrect={false}
          returnKeyType={mode === 'saved' ? 'done' : 'search'}
          clearButtonMode="while-editing"
        />
        {mode !== 'saved' && searching ? (
          <GroupedList
            header={t('nutrition:edit.results')}
            footer={hits.length === 0 ? t('nutrition:edit.noMatch') : undefined}>
            {/* Free text: the name is already applied; this closes the list and keeps the numbers. */}
            <ListRow
              icon="checkmark"
              iconColor={colors.icon.mint}
              title={t('nutrition:edit.useName', { name: value.name.trim() })}
              subtitle={t('nutrition:edit.useNameHint')}
              onPress={() => setQuery(null)}
              chevron={false}
            />
            {hits.map((c) => {
              const kcal = computeEdited({ ...pickCandidate(value, c), extras: [] }).kcal;
              const source = c.source === 'mine' ? t('nutrition:edit.sourceMine') : t('nutrition:edit.sourceRecent');
              const meta = c.row.portion_text
                ? t('nutrition:edit.candidateMetaPortion', { source, portion: c.row.portion_text, kcal: f.num(kcal) })
                : t('nutrition:edit.candidateMeta', { source, kcal: f.num(kcal) });
              return (
                <ListRow
                  key={c.key}
                  title={c.name}
                  subtitle={meta}
                  accessibilityLabel={t('nutrition:edit.pickA11y', { name: c.name, meta })}
                  onPress={() => {
                    onChange(pickCandidate(value, c));
                    setQuery(null);
                  }}
                  trailing={
                    <Text variant="subheadline" weight="600" color="tint">
                      {t('nutrition:edit.pick')}
                    </Text>
                  }
                />
              );
            })}
          </GroupedList>
        ) : null}
      </View>

      {/* Portion */}
      <View style={styles.section}>
        <Text variant="footnote" color="secondary" style={styles.caption} accessibilityRole="header">
          {t('nutrition:edit.portion')}
        </Text>
        {units.length > 1 ? (
          <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={t('nutrition:edit.unitsA11y')}>
            {units.map((u) => (
              <Chip
                key={u}
                label={t(`nutrition:unitNames.${u}`)}
                selected={u === value.unit}
                onPress={() => onChange({ ...value, unit: u })}
              />
            ))}
          </View>
        ) : null}
        <Card style={styles.portionCard}>
          <View style={styles.stepRow}>
            <StepButton
              symbol="minus"
              label={t('nutrition:edit.less')}
              disabled={!canStep(value.unit, amount, -1)}
              onPress={() => step(-1)}
            />
            <View
              style={styles.amount}
              accessible
              accessibilityLiveRegion="polite"
              accessibilityLabel={t('nutrition:edit.amountA11y', {
                amount: amountText,
                unit: labels.unitLabel(value.unit, amount),
              })}>
              <View style={styles.amountLine}>
                <Text variant="metric">{amountText}</Text>
                <Text variant="headline" color="secondary">
                  {labels.unitLabel(value.unit, amount)}
                </Text>
              </View>
              {refAmountText ? (
                <Text variant="footnote" color="secondary">
                  {refAmountText}
                </Text>
              ) : null}
            </View>
            <StepButton
              symbol="plus"
              label={t('nutrition:edit.more')}
              disabled={!canStep(value.unit, amount, 1)}
              onPress={() => step(1)}
            />
          </View>
          <View style={styles.quick} accessibilityLabel={t('nutrition:edit.quickA11y')}>
            {quickAmounts(value.unit, value.ref).map((q) => {
              const on = value.unit === 'gram' ? Math.abs(amount - q) < 1 : Math.abs(amount - q) < 0.01;
              const label = value.unit === 'gram' ? `${q} g` : formatAmount(q, value.unit, labels.decimal);
              return <Chip key={q} label={label} selected={on} onPress={() => setAmount(q)} style={styles.quickChip} />;
            })}
          </View>
          <Text variant="footnote" color="secondary">
            {[
              originalText ? t('nutrition:edit.original', { text: originalText }) : t('nutrition:edit.originalNone'),
              perUnit != null
                ? t('nutrition:edit.unitWeight', { unit: labels.unitLabel(value.unit, 1), g: f.num(perUnit) })
                : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          {combo ? (
            <Text variant="footnote" color="secondary">
              {t('nutrition:edit.comboHint', { count: comboCount ?? 0 })}
            </Text>
          ) : null}
        </Card>
      </View>

      {/* Nutrition after the change */}
      <Card style={styles.nutrition} accessibilityLabel={t('nutrition:edit.nutritionA11y')}>
        <View style={styles.kcalRow} accessible accessibilityLiveRegion="polite">
          <View style={styles.amountLine}>
            <Text variant="metric">{f.num(n.kcal)}</Text>
            <Text variant="subheadline" color="secondary">
              {t('nutrition:kcal')}
            </Text>
          </View>
          <Text variant="footnote" color="secondary" align="right" style={styles.flex}>
            {addedKcal > 0
              ? t('nutrition:edit.deltaExtras', { kcal: f.num(addedKcal) })
              : n.kcal !== initialKcal
                ? t('nutrition:edit.deltaFrom', { kcal: f.num(initialKcal) })
                : t('nutrition:edit.deltaSame')}
          </Text>
        </View>
        <View style={styles.macros}>
          {(
            [
              ['protein', n.protein_g, colors.data.protein],
              ['carb', n.carb_g, colors.data.carb],
              ['fat', n.fat_g, colors.data.fat],
              ['sugar', n.sugar_g, colors.data.sugar],
            ] as const
          ).map(([key, g, color]) => (
            <View key={key} style={styles.macro}>
              <View style={styles.macroName}>
                <View style={[styles.dot, { backgroundColor: color }]} />
                <Text variant="caption" color="secondary" numberOfLines={1}>
                  {t(`today:macros.${key}`)}
                </Text>
              </View>
              <Text variant="headline">{value.keptMarks.some(m => m.questionId === 'food.missing' && m.optionId.split(',').includes(key + '_g')) ? '—' : t('nutrition:grams', { g: f.num(g, 1) })}</Text>
            </View>
          ))}
        </View>
      </Card>

      {mode !== 'saved' && !combo ? (
        <>
          <View style={styles.section}>
            <Text variant="footnote" color="secondary" style={styles.caption} accessibilityRole="header">
              {t('nutrition:cooking.title')}
            </Text>
            <SegmentedControl
              accessibilityLabel={t('nutrition:cooking.title')}
              value={value.cooking}
              onChange={(c) => onChange({ ...value, cooking: c })}
              options={COOKING_METHODS.map((c) => ({ value: c, label: t(`nutrition:cooking.${c}`) }))}
            />
            <Text variant="footnote" color="secondary" style={styles.caption}>
              {t('nutrition:cooking.hint')}
            </Text>
          </View>

          <View style={styles.section}>
            <Text variant="footnote" color="secondary" style={styles.caption} accessibilityRole="header">
              {t('nutrition:extras.title')}
            </Text>
            <View style={styles.chips}>
              {EXTRAS.map((x) => {
                const on = value.extras.includes(x.id);
                return (
                  <Chip
                    key={x.id}
                    label={`${t(`nutrition:extras.${x.id}`)} +${x.delta.kcal}`}
                    symbol={on ? 'checkmark' : 'plus'}
                    selected={on}
                    onPress={() =>
                      onChange({
                        ...value,
                        extras: on ? value.extras.filter((e) => e !== x.id) : [...value.extras, x.id],
                      })
                    }
                  />
                );
              })}
            </View>
            <Text variant="footnote" color="secondary" style={styles.caption}>
              {t('nutrition:extras.hint')}
            </Text>
          </View>
        </>
      ) : null}

      {!combo ? (
        <View style={styles.section}>
          <GroupedList>
            <ListRow
              title={t('nutrition:edit.manual')}
              onPress={() => setManualOpen((o) => !o)}
              trailing={<SymbolIcon name={manualOpen ? 'chevron.up' : 'chevron.down'} size={13} color="tertiary" />}
            />
          </GroupedList>
          {manualOpen ? (
            <ManualNumbers
              value={value}
              onChange={onChange}
              hint={t('nutrition:edit.manualHint', { portion: refText })}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const MACRO_KEYS = ['protein', 'carb', 'fat', 'sugar'] as const;
const EXTRA_WIDTHS = [96, 80, 112, 72];

/**
 * Loading stand-in for `ItemEditor` (a meal item / saved food opened cold): the same sections and
 * heights, static captions real, values pulsing.
 */
export function ItemEditorSkeleton({ mode }: { mode: ItemEditorProps['mode'] }) {
  const { t } = useTranslation(['nutrition', 'today']);
  const { colors } = useTheme();
  const stepButton = <Skeleton width={MIN_TOUCH + 4} height={MIN_TOUCH + 4} radius={radii.pill} />;
  return (
    <SkeletonGroup style={styles.gap}>
      {mode !== 'saved' ? (
        <Card style={styles.conf}>
          <View style={styles.confHead}>
            <Skeleton width={36} height={36} radius={radii.tile + 2} />
            <View style={styles.flex}>
              <SkeletonText variant="headline" width="50%" />
              <SkeletonText variant="footnote" width="85%" />
            </View>
          </View>
        </Card>
      ) : null}

      {/* Dish – same box as TextField */}
      <View style={styles.field}>
        <Text variant="footnote" color="secondary" style={styles.fieldCaption}>
          {t('nutrition:edit.name')}
        </Text>
        <View style={[styles.fieldBox, { backgroundColor: colors.surface }]}>
          <SkeletonText width="45%" />
        </View>
      </View>

      <View style={styles.section}>
        <Text variant="footnote" color="secondary" style={styles.caption}>
          {t('nutrition:edit.portion')}
        </Text>
        <Card style={styles.portionCard}>
          <View style={styles.stepRow}>
            {stepButton}
            <View style={styles.amount}>
              <SkeletonText variant="metric" width={88} />
              <SkeletonText variant="footnote" width={72} />
            </View>
            {stepButton}
          </View>
          <View style={styles.quick}>
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} width="auto" height={MIN_TOUCH} radius={radii.pill} style={styles.flex} />
            ))}
          </View>
          <SkeletonText variant="footnote" width="60%" />
        </Card>
      </View>

      <Card style={styles.nutrition}>
        <View style={styles.kcalRow}>
          <View style={styles.amountLineSkeleton}>
            <SkeletonText variant="metric" width={72} />
            <Text variant="subheadline" color="secondary">
              {t('nutrition:kcal')}
            </Text>
          </View>
        </View>
        <View style={styles.macros}>
          {MACRO_KEYS.map((key) => (
            <View key={key} style={styles.macro}>
              <View style={styles.macroName}>
                <View style={[styles.dot, { backgroundColor: colors.data[key] }]} />
                <Text variant="caption" color="secondary" numberOfLines={1}>
                  {t(`today:macros.${key}`)}
                </Text>
              </View>
              <SkeletonText variant="headline" width="70%" />
            </View>
          ))}
        </View>
      </Card>

      {mode !== 'saved' ? (
        <>
          <View style={styles.section}>
            <Text variant="footnote" color="secondary" style={styles.caption}>
              {t('nutrition:cooking.title')}
            </Text>
            <Skeleton height={36} radius={10} />
            <Text variant="footnote" color="secondary" style={styles.caption}>
              {t('nutrition:cooking.hint')}
            </Text>
          </View>
          <View style={styles.section}>
            <Text variant="footnote" color="secondary" style={styles.caption}>
              {t('nutrition:extras.title')}
            </Text>
            <View style={styles.chips}>
              {EXTRA_WIDTHS.map((w) => (
                <Skeleton key={w} width={w} height={34} radius={radii.pill} />
              ))}
            </View>
            <Text variant="footnote" color="secondary" style={styles.caption}>
              {t('nutrition:extras.hint')}
            </Text>
          </View>
        </>
      ) : null}
    </SkeletonGroup>
  );
}

function ConfidenceCard({ level }: { level: 'high' | 'mid' | 'low' | 'user' | 'none' }) {
  const { t } = useTranslation('nutrition');
  const { colors } = useTheme();
  const ai = level === 'high' || level === 'mid' || level === 'low';
  const index = level === 'low' ? 0 : level === 'mid' ? 1 : 2;
  const accent = level === 'user' ? colors.tint : level === 'low' ? colors.warning : colors.secondaryLabel;
  const icon: SFSymbol =
    level === 'user' ? 'checkmark.circle.fill' : level === 'low' ? 'exclamationmark.triangle.fill' : 'sparkles';
  return (
    <Card style={[styles.conf, level === 'low' ? { backgroundColor: colors.warningSoft } : null]}>
      <View style={styles.confHead}>
        <View style={[styles.tile, { backgroundColor: colors.fill }]}>
          <SymbolIcon name={icon} size={18} color={level === 'user' ? colors.tintText : accent} />
        </View>
        <View style={styles.flex}>
          <Text variant="headline">{level === 'low' ? t('edit.lowTitle') : t(`edit.conf.${level}`)}</Text>
          <Text variant="footnote" color="secondary">
            {t(`edit.confDesc.${level}`)}
          </Text>
        </View>
      </View>
      {ai ? (
        <View
          style={styles.meter}
          accessible
          accessibilityRole="image"
          accessibilityLabel={t('edit.levelA11y', { level: t(`edit.levels.${level}`) })}>
          {(['low', 'mid', 'high'] as const).map((l, i) => (
            <View key={l} style={styles.meterStep}>
              <View style={[styles.meterBar, { backgroundColor: i <= index ? accent : colors.fill }]} />
              <Text variant="caption" color={i === index ? 'label' : 'secondary'} weight={i === index ? '600' : '400'}>
                {t(`edit.levels.${l}`)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

function StepButton({
  symbol,
  label,
  disabled,
  onPress,
}: {
  symbol: SFSymbol;
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint, 2);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={({ pressed }) => [
        styles.stepBtn,
        { backgroundColor: colors.fill, opacity: disabled ? 0.35 : pressed ? 0.6 : 1 },
        ring.style,
      ]}>
      <SymbolIcon name={symbol} size={18} weight="semibold" />
    </Pressable>
  );
}

type ManualKey = 'kcal' | 'protein_g' | 'carb_g' | 'fat_g';
const MANUAL: readonly { key: ManualKey; label: 'manualKcal' | 'manualProtein' | 'manualCarb' | 'manualFat' }[] = [
  { key: 'kcal', label: 'manualKcal' },
  { key: 'protein_g', label: 'manualProtein' },
  { key: 'carb_g', label: 'manualCarb' },
  { key: 'fat_g', label: 'manualFat' },
];

/** kcal / P / C / F of the reference portion, typed by hand (e.g. from a label). */
function ManualNumbers({
  value,
  onChange,
  hint,
}: {
  value: ItemEditState;
  onChange: (next: ItemEditState) => void;
  hint: string;
}) {
  const { t } = useTranslation('nutrition');
  const f = useFormat();
  const shown = (k: ManualKey) => f.num(value.base[k], k === 'kcal' ? 0 : 1).replace(/\s/g, '');
  const [text, setText] = useState<Record<ManualKey, string>>(() => ({
    kcal: shown('kcal'),
    protein_g: shown('protein_g'),
    carb_g: shown('carb_g'),
    fat_g: shown('fat_g'),
  }));
  const parse = (s: string) => Number(s.replace(/\./g, f.locale === 'vi-VN' ? '' : '.').replace(',', '.'));

  return (
    <View style={styles.section}>
      <Text variant="footnote" color="secondary" style={styles.caption}>
        {hint}
      </Text>
      <View style={styles.manualGrid}>
        {MANUAL.map((m) => (
          <View key={m.key} style={styles.manualField}>
            <TextField
              label={t(`edit.${m.label}`)}
              value={text[m.key]}
              keyboardType="decimal-pad"
              inputMode="decimal"
              maxLength={7}
              onChangeText={(s) => {
                setText((prev) => ({ ...prev, [m.key]: s }));
                const v = parse(s);
                if (s.trim() !== '' && Number.isFinite(v) && v >= 0) onChange(withManualBase(value, { [m.key]: v }));
              }}
            />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.xl },
  section: { gap: spacing.sm },
  caption: { paddingHorizontal: spacing.lg },
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  portionCard: { gap: spacing.md },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  stepBtn: {
    width: MIN_TOUCH + 4,
    height: MIN_TOUCH + 4,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amount: { flex: 1, alignItems: 'center', gap: 2 },
  amountLine: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
  amountLineSkeleton: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs },
  // TextField's label + box (skeleton only).
  field: { gap: 6 },
  fieldCaption: { paddingHorizontal: spacing.xs },
  fieldBox: { minHeight: 52, borderRadius: radii.field, paddingHorizontal: spacing.lg, justifyContent: 'center' },
  quick: { flexDirection: 'row', gap: spacing.sm },
  quickChip: { flex: 1, justifyContent: 'center', minHeight: MIN_TOUCH },
  nutrition: { gap: spacing.md },
  kcalRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  macros: { flexDirection: 'row', gap: spacing.md },
  macro: { flex: 1, gap: 2 },
  macroName: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dot: { width: 8, height: 8, borderRadius: 4 },
  conf: { gap: spacing.md },
  confHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  tile: { width: 36, height: 36, borderRadius: radii.tile + 2, alignItems: 'center', justifyContent: 'center' },
  meter: { flexDirection: 'row', gap: spacing.sm },
  meterStep: { flex: 1, gap: spacing.xs },
  meterBar: { height: 4, borderRadius: 2 },
  manualGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  manualField: { flexBasis: '47%', flexGrow: 1 },
});
