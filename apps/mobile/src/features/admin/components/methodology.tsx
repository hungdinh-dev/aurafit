import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { pickText, type Lang } from '@/features/appConfig/survey';
import { Chip, SymbolIcon, Text, radii, spacing, useTheme } from '@/ui';

import { gridColumns, splitColumns, type MethodItem, type MethodStatus } from '../methodology';
import { Pill, type PillTone } from './common';

const BULLET = '•';

const STATUS_TONE: Record<MethodStatus, PillTone> = {
  sourced: 'accent',
  rule: 'neutral',
  missing: 'warning',
};

export const METHOD_STATUSES: readonly MethodStatus[] = ['sourced', 'rule', 'missing'];

export function StatusPill({ status }: { status: MethodStatus }) {
  const { t } = useTranslation('admin');
  return (
    <Pill
      tone={STATUS_TONE[status]}
      symbol={status === 'sourced' ? 'checkmark.seal.fill' : status === 'missing' ? 'exclamationmark.triangle.fill' : undefined}
      label={t(`sources.status.${status}`)}
    />
  );
}

// --- Summary tiles (also the status filter) -------------------------------------------------

/** Three tiles – sourced / AuraFit rule / no source – with counts; pressing one filters. */
export function StatusTiles({
  counts,
  selected,
  onSelect,
  compact = false,
}: {
  counts: Record<MethodStatus, number>;
  selected: MethodStatus | null;
  onSelect: (status: MethodStatus | null) => void;
  /** Phone: one line per tile (label + count); the explanation stays in the accessibility hint. */
  compact?: boolean;
}) {
  return (
    <View style={styles.tiles}>
      {METHOD_STATUSES.map((s) => (
        <StatusTile
          key={s}
          status={s}
          count={counts[s]}
          selected={selected === s}
          compact={compact}
          onPress={() => onSelect(selected === s ? null : s)}
        />
      ))}
    </View>
  );
}

function StatusTile({
  status,
  count,
  selected,
  compact,
  onPress,
}: {
  status: MethodStatus;
  count: number;
  selected: boolean;
  compact: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation('admin');
  const { colors } = useTheme();
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityHint={compact ? `${t(`sources.statusHelp.${status}`)} ${t('sources.tileHint')}` : t('sources.tileHint')}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        styles.tile,
        compact ? styles.tileCompact : null,
        {
          backgroundColor: selected ? colors.tintSoft : hovered ? colors.fill : colors.surface,
          borderColor: selected ? colors.tint : colors.separator,
          opacity: pressed ? 0.8 : 1,
        },
      ]}>
      <View style={styles.tileHead}>
        <StatusPill status={status} />
        <Text variant="metric" accessibilityLabel={t('sources.itemCount', { count })}>
          {count}
        </Text>
      </View>
      {compact ? null : (
        <Text variant="footnote" color="secondary">
          {t(`sources.statusHelp.${status}`)}
        </Text>
      )}
    </Pressable>
  );
}

// --- Group tabs -------------------------------------------------------------------------------

export type GroupTab = { id: string; label: string; count: number };

/** One chip per group (+ "All"); scrolls sideways on a phone. */
export function GroupTabs({ tabs, selected, onSelect }: { tabs: GroupTab[]; selected: string; onSelect: (id: string) => void }) {
  const { t } = useTranslation('admin');
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs} accessibilityRole="tablist">
      {tabs.map((tab) => (
        <Chip
          key={tab.id}
          label={t('sources.tab', { name: tab.label, count: tab.count })}
          selected={selected === tab.id}
          disabled={tab.count === 0 && selected !== tab.id}
          onPress={() => onSelect(tab.id)}
        />
      ))}
    </ScrollView>
  );
}

// --- Section: group heading + card grid -------------------------------------------------------

/** `groupOf`: item id → group name, shown above each card when one grid mixes groups. */
export function MethodSection({
  title,
  note,
  items,
  lang,
  groupOf,
}: {
  title: string;
  note?: string;
  items: MethodItem[];
  lang: Lang;
  groupOf?: Record<string, string>;
}) {
  const { t } = useTranslation('admin');
  const count = t('sources.itemCount', { count: items.length });
  const subtitle = note ? `${count} · ${note}` : count;
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text variant="headline" accessibilityRole="header">
          {title}
        </Text>
        <Text variant="footnote" color="secondary">
          {subtitle}
        </Text>
      </View>
      <MethodGrid items={items} lang={lang} groupOf={groupOf} />
    </View>
  );
}

function MethodGrid({ items, lang, groupOf }: { items: MethodItem[]; lang: Lang; groupOf?: Record<string, string> }) {
  const [width, setWidth] = useState(0);
  const columns = splitColumns(items, gridColumns(width), lang);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));
  return (
    <View style={styles.grid} onLayout={onLayout}>
      {columns.map((col, i) => (
        <View key={i} style={styles.column}>
          {col.map((item) => (
            <MethodCard key={item.id} item={item} lang={lang} group={groupOf?.[item.id]} />
          ))}
        </View>
      ))}
    </View>
  );
}

// --- One item ---------------------------------------------------------------------------------

export function MethodCard({ item, lang, group }: { item: MethodItem; lang: Lang; group?: string }) {
  const { t } = useTranslation('admin');
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.separator }]}>
      {group ? (
        <Text variant="caption" color="secondary" weight="600">
          {group}
        </Text>
      ) : null}
      <View style={styles.cardHead}>
        <Text variant="headline" style={styles.flex}>
          {pickText(item.title, lang)}
        </Text>
        <StatusPill status={item.status} />
      </View>
      <Text variant="subheadline" color="secondary">
        {pickText(item.summary, lang)}
      </Text>

      {item.formula?.length ? (
        <View style={[styles.formula, { backgroundColor: colors.background }]}>
          {item.formula.map((line) => (
            <Text key={line} variant="footnote" style={styles.mono} selectable>
              {line}
            </Text>
          ))}
        </View>
      ) : null}

      {item.details?.length ? (
        <View style={styles.bullets}>
          {item.details.map((d) => {
            const text = pickText(d, lang);
            return (
              <View key={text} style={styles.bullet}>
                <Text variant="footnote" color="secondary">
                  {BULLET}
                </Text>
                <Text variant="footnote" style={styles.flex}>
                  {text}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}

      <View style={[styles.meta, { borderTopColor: colors.separator }]}>
        <Field label={t('sources.usedIn')}>
          <Text variant="footnote">{pickText(item.usedIn, lang)}</Text>
        </Field>
        <Field label={t('sources.source')}>
          {item.sources.length === 0 ? (
            <Text variant="footnote" color="secondary">
              {t('sources.noSource')}
            </Text>
          ) : (
            item.sources.map((s) => <SourceLink key={s.label} label={s.label} url={s.url} />)
          )}
        </Field>
        <Field label={t('sources.code')}>
          {item.code.map((path) => (
            <Text key={path} variant="caption" color="secondary" style={styles.mono} selectable>
              {path}
            </Text>
          ))}
        </Field>
      </View>
    </View>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <Text variant="caption" color="secondary" weight="600">
        {label}
      </Text>
      {children}
    </View>
  );
}

function SourceLink({ label, url }: { label: string; url?: string }) {
  const { colors } = useTheme();
  if (!url) {
    return <Text variant="footnote">{label}</Text>;
  }
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityHint={url}
      onPress={() => void WebBrowser.openBrowserAsync(url)}
      style={styles.link}>
      <Text variant="footnote" color={colors.tintText} style={styles.flex}>
        {label}
      </Text>
      <SymbolIcon name="chevron.right" size={11} color={colors.tintText} weight="semibold" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  tile: {
    flexGrow: 1,
    flexBasis: 220,
    gap: spacing.xs,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  tileCompact: { flexBasis: '100%', paddingVertical: spacing.sm },
  tileHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  tabs: { flexDirection: 'row', gap: spacing.sm, paddingVertical: 2 },
  section: { gap: spacing.md },
  sectionHead: { gap: 2, paddingHorizontal: spacing.xs },
  grid: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.lg },
  column: { flex: 1, minWidth: 0, gap: spacing.lg },
  card: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    gap: spacing.sm,
  },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  formula: {
    borderRadius: radii.tile,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    gap: 4,
  },
  mono: {
    fontFamily: Platform.select({
      ios: 'Menlo',
      android: 'monospace',
      default: 'ui-monospace, Menlo, Consolas, monospace',
    }),
  },
  bullets: { gap: 4 },
  bullet: { flexDirection: 'row', gap: 6 },
  meta: {
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.md,
    marginTop: spacing.xs,
  },
  field: { gap: 2 },
  link: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 4,
    alignSelf: 'flex-start',
    paddingVertical: 2,
  },
});
