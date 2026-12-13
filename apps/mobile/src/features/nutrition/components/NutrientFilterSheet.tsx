import { useTranslation } from 'react-i18next';
import { Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { BottomSheet, Button, GlassButton, RangeSlider, Text, haptics, spacing, useTheme } from '@/ui';

import {
  NUTRIENT_FILTERS,
  NUTRIENT_FILTER_KEYS,
  activeFilterCount,
  hasUpperLimit,
  withRange,
  withRangeOn,
  type FoodFilters,
  type NutrientFilterKey,
} from '../foodFilters';

/** Switch knob: white in both themes (iOS); react-native-web needs it set for the "on" state. */
const KNOB = '#FFFFFF';
const WEB_SWITCH_PROPS = Platform.OS === 'web' ? ({ activeThumbColor: KNOB } as object) : null;

export type NutrientFilterSheetProps = {
  visible: boolean;
  onClose: () => void;
  filters: FoodFilters;
  /** Changes apply at once (the list behind updates live). */
  onChange: (next: FoodFilters) => void;
  /** Resets every filter (ranges, quick tags, food group). */
  onClear: () => void;
  /** Foods the list shows with the current filters ("Xem 42 món"). */
  resultCount: number;
};

/**
 * "Lọc theo dinh dưỡng": one row per nutrient (per serving) – label, range text, on/off switch and
 * a two-thumb slider (dimmed while off; moving it turns the row on, turning a row back on keeps its
 * last range). Footer: "Xoá lọc" and "Xem N món", which only closes – changes are already live.
 */
export function NutrientFilterSheet({ visible, onClose, filters, onChange, onClear, resultCount }: NutrientFilterSheetProps) {
  const { t } = useTranslation(['nutrition', 'common']);
  const { colors } = useTheme();
  const f = useFormat();
  const active = activeFilterCount(filters);

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t('nutrition:filter.title')}
      maxHeight={0.9}
      scroll={false}
      headerRight={<GlassButton symbol="xmark" size={36} accessibilityLabel={t('common:actions.close')} onPress={onClose} />}>
      <Text variant="footnote" color="secondary" style={styles.subtitle}>
        {t('nutrition:filter.subtitle')}
      </Text>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.rows} keyboardShouldPersistTaps="handled">
        {NUTRIENT_FILTER_KEYS.map((key, i) => (
          <FilterRow
            key={key}
            nutrient={key}
            first={i === 0}
            filters={filters}
            onChange={onChange}
            format={(v) => f.num(v, NUTRIENT_FILTERS[key].step < 1 ? 1 : 0)}
            separator={colors.separator}
          />
        ))}
      </ScrollView>
      <View style={styles.footer}>
        <Button
          title={t('nutrition:add.clearFilters')}
          variant="gray"
          size="medium"
          disabled={active === 0}
          onPress={onClear}
          style={styles.footerButton}
        />
        <Button
          title={resultCount > 0 ? t('nutrition:filter.show', { count: resultCount }) : t('common:actions.done')}
          size="medium"
          onPress={onClose}
          style={styles.footerButton}
        />
      </View>
    </BottomSheet>
  );
}

function FilterRow({
  nutrient,
  first,
  filters,
  onChange,
  format,
  separator,
}: {
  nutrient: NutrientFilterKey;
  first: boolean;
  filters: FoodFilters;
  onChange: (next: FoodFilters) => void;
  format: (value: number) => string;
  separator: string;
}) {
  const { t } = useTranslation('nutrition');
  const { colors } = useTheme();
  const def = NUTRIENT_FILTERS[nutrient];
  const range = filters.ranges[nutrient];
  const name = t(`filter.nutrients.${nutrient}`);
  const unit = t(`filter.units.${def.unit}`);
  const rangeText = t(hasUpperLimit(nutrient, range.high) ? 'filter.range' : 'filter.rangeOpen', {
    low: format(range.low),
    high: format(range.high),
    unit,
  });
  return (
    <View style={[styles.row, first ? null : { borderTopColor: separator, borderTopWidth: StyleSheet.hairlineWidth }]}>
      <View style={styles.rowHead}>
        <Text variant="body" weight="600" numberOfLines={1} style={styles.rowLabel}>
          {t('filter.rowLabel', { name, unit })}
        </Text>
        <Text variant="subheadline" color={range.on ? 'label' : 'secondary'} style={styles.rangeText}>
          {rangeText}
        </Text>
        <Switch
          value={range.on}
          onValueChange={(on) => {
            haptics.selection();
            onChange(withRangeOn(filters, nutrient, on));
          }}
          accessibilityLabel={t('filter.toggleA11y', { name })}
          trackColor={{ true: colors.tint, false: colors.fill }}
          ios_backgroundColor={colors.fill}
          thumbColor={KNOB}
          {...WEB_SWITCH_PROPS}
        />
      </View>
      <RangeSlider
        min={def.min}
        max={def.max}
        step={def.step}
        low={range.low}
        high={range.high}
        dimmed={!range.on}
        onChange={(low, high) => onChange(withRange(filters, nutrient, low, high))}
        lowLabel={t('filter.minA11y', { name })}
        highLabel={t('filter.maxA11y', { name })}
        formatValue={(v) => t('filter.value', { value: format(v), unit })}
      />
      {nutrient === 'sat_fat_g' ? (
        <Text variant="footnote" color="secondary">
          {t('filter.satFatNote')}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  subtitle: { marginTop: -spacing.md },
  // Edge to edge, so the web scroll bar runs along the sheet's edge, not over the switches.
  scroll: { flexGrow: 0, flexShrink: 1, marginHorizontal: -spacing.gutter },
  rows: { paddingHorizontal: spacing.gutter, paddingBottom: spacing.xs },
  row: { paddingVertical: spacing.md, gap: spacing.xs },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  rowLabel: { flex: 1 },
  rangeText: { fontVariant: ['tabular-nums'] },
  footer: { flexDirection: 'row', gap: spacing.md, paddingTop: spacing.sm },
  footerButton: { flex: 1 },
});
