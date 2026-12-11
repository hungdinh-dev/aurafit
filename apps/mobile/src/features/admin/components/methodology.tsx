import * as WebBrowser from 'expo-web-browser';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { pickText, type Lang } from '@/features/appConfig/survey';
import { SymbolIcon, Text, radii, spacing, useTheme } from '@/ui';

import type { MethodGroup, MethodItem, MethodStatus } from '../methodology';
import { Pill, type PillTone } from './common';
import { WideCard } from './wide';

const BULLET = '•';

const STATUS_TONE: Record<MethodStatus, PillTone> = { sourced: 'accent', rule: 'neutral', missing: 'warning' };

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

/** One group ("Năng lượng", "Món ăn"…) as a card of items. */
export function MethodGroupCard({ group, lang }: { group: MethodGroup; lang: Lang }) {
  const { colors } = useTheme();
  return (
    <WideCard title={pickText(group.title, lang)} detail={group.note ? pickText(group.note, lang) : undefined}>
      {group.items.map((item, i) => (
        <View key={item.id} style={[styles.item, i > 0 ? { borderTopColor: colors.separator, borderTopWidth: StyleSheet.hairlineWidth } : null]}>
          <MethodItemView item={item} lang={lang} />
        </View>
      ))}
    </WideCard>
  );
}

function MethodItemView({ item, lang }: { item: MethodItem; lang: Lang }) {
  const { t } = useTranslation('admin');
  const { colors } = useTheme();
  return (
    <View style={styles.itemBody}>
      <View style={styles.itemHead}>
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

      <Field label={t('sources.usedIn')} value={pickText(item.usedIn, lang)} />
      <View style={styles.field}>
        <Text variant="caption" color="secondary" weight="600">
          {t('sources.source')}
        </Text>
        {item.sources.length === 0 ? (
          <Text variant="footnote" color="secondary">
            {t('sources.noSource')}
          </Text>
        ) : (
          item.sources.map((s) => <SourceLink key={s.label} label={s.label} url={s.url} />)
        )}
      </View>
      <View style={styles.field}>
        <Text variant="caption" color="secondary" weight="600">
          {t('sources.code')}
        </Text>
        {item.code.map((path) => (
          <Text key={path} variant="caption" color="secondary" style={styles.mono} selectable>
            {path}
          </Text>
        ))}
      </View>
    </View>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.field}>
      <Text variant="caption" color="secondary" weight="600">
        {label}
      </Text>
      <Text variant="footnote">{value}</Text>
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
  item: { paddingHorizontal: spacing.lg, paddingVertical: spacing.lg },
  itemBody: { gap: spacing.sm },
  itemHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  formula: { borderRadius: radii.tile, paddingHorizontal: spacing.md, paddingVertical: 10, gap: 4 },
  mono: { fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, Menlo, Consolas, monospace' }) },
  bullets: { gap: 4 },
  bullet: { flexDirection: 'row', gap: 6 },
  field: { gap: 2 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingVertical: 2 },
});
