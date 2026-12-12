import { health, type nutrition } from '@aurafit/core';
import * as WebBrowser from 'expo-web-browser';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Card, GroupedList, ListRow, Text, spacing } from '@/ui';

import type { EnergyBody } from '../energyRows';
import { ENERGY_SOURCES } from '../sources';
import { useEnergyText } from '../useEnergyText';

import { ActivityBonusSettingRow } from './ActivityBonusSettingRow';

/** Second half of the FR-6 page: methods, why 50 %, the usual day, the setting and the sources. */
export function HowReference({
  body,
  usual,
  plannedCount,
  manualUsualKcal,
  deviceUsualKcal,
}: {
  body: EnergyBody;
  usual: nutrition.UsualActivity | null;
  plannedCount: number;
  manualUsualKcal: number;
  deviceUsualKcal: number;
}) {
  const { t } = useTranslation('health');
  const text = useEnergyText();
  const { f, rules } = text;
  const bmr = body.bmrKcal != null && body.bmrKcal > 0 ? body.bmrKcal : null;

  const methods = [
    { key: 'device', title: t('energy.page.methods.device'), why: t('energy.page.methods.deviceWhy'), refs: '[7]' },
    {
      key: 'speed',
      title: t('energy.page.methods.speed'),
      why: t('energy.page.methods.speedWhy', {
        band2: f.num(health.CYCLING_SPEED_MET[1]?.[1], 1),
        band3: f.num(health.CYCLING_SPEED_MET[2]?.[1], 1),
      }),
      refs: '[2][1]',
    },
    {
      key: 'hr',
      title: t('energy.page.methods.hr'),
      why: t('energy.page.methods.hrWhy', { uth: f.num(health.UTH_VO2MAX_FACTOR, 1) }),
      refs: '[4][5][6]',
    },
    {
      key: 'table',
      title: t('energy.page.methods.table'),
      why: t('energy.page.methods.tableWhy', {
        light: f.num(health.GYM_MET.light, 1),
        heavy: f.num(health.GYM_MET.heavy, 1),
        swim: f.num(health.CARDIO_MET.swim, 1),
      }),
      refs: '[1][10]',
    },
  ];

  const methodItems = methods.map((m, i) => ({ ...m, heading: `${i + 1}. ${m.title}`, body: `${m.why} ${m.refs}` }));
  const restNote = `${bmr !== null ? t('energy.page.restNote', { perHour: f.num(health.restKcal(bmr, 60)) }) : t('energy.page.restNoteNoBody')} [3]`;
  const why = [
    `${t('energy.page.why.device')} [8]`,
    `${t('energy.page.why.compensate')} [9]`,
    t('energy.page.why.deficit'),
    t('energy.page.why.cap', { max: rules.max }),
  ];

  const basis =
    usual?.source === 'history'
      ? t('energy.impact.basisHistory', { days: usual.daysWithData })
      : usual && usual.usualKcal > 0
        ? t('energy.impact.basisFallback')
        : t('energy.impact.basisNone');
  const usualRows = [
    {
      key: 'first',
      when: t('energy.page.usual.firstWhen'),
      text: [
        plannedCount > 0
          ? t('energy.page.usual.firstManual', { count: plannedCount, usual: f.num(manualUsualKcal) })
          : t('energy.page.usual.firstManualNone'),
        bmr !== null && body.activityFactor != null
          ? t('energy.page.usual.firstWatch', {
              factor: f.num(body.activityFactor, 3),
              base: rules.base,
              usual: f.num(deviceUsualKcal),
            })
          : null,
      ]
        .filter(Boolean)
        .join(' '),
    },
    {
      key: 'after',
      when: t('energy.page.usual.afterWhen'),
      text: [
        t('energy.page.usual.after', { window: rules.window }),
        usual ? t('energy.page.usual.now', { usual: f.num(usual.usualKcal), basis }) : null,
      ]
        .filter(Boolean)
        .join(' '),
    },
    { key: 'both', when: t('energy.page.usual.bothWhen'), text: t('energy.page.usual.both') },
  ];

  return (
    <>
      <Card style={styles.card}>
        <Text variant="headline" accessibilityRole="header">
          {t('energy.page.methodsTitle')}
        </Text>
        <Text variant="footnote" color="secondary">
          {t('energy.page.methodsIntro')}
        </Text>
        {methodItems.map((m) => (
          <View key={m.key} style={styles.item} accessible accessibilityLabel={`${m.heading}. ${m.why}`}>
            <Text variant="subheadline" weight="600">
              {m.heading}
            </Text>
            <Text variant="footnote" color="secondary">
              {m.body}
            </Text>
          </View>
        ))}
        <Text variant="footnote">
          {restNote}
        </Text>
      </Card>

      <Card style={styles.card}>
        <Text variant="headline" accessibilityRole="header">
          {t('energy.page.whyTitle', { share: rules.share, max: rules.max })}
        </Text>
        {why.map((w) => (
          <View key={w} style={styles.bullet}>
            <Text variant="footnote" color="secondary" importantForAccessibility="no" accessibilityElementsHidden>
              •
            </Text>
            <Text variant="footnote" style={styles.flex}>
              {w}
            </Text>
          </View>
        ))}
      </Card>

      <Card style={styles.card}>
        <Text variant="headline" accessibilityRole="header">
          {t('energy.page.usualTitle')}
        </Text>
        {usualRows.map((r) => (
          <View key={r.key} style={styles.item} accessible accessibilityLabel={`${r.when}: ${r.text}`}>
            <Text variant="subheadline" weight="600">
              {r.when}
            </Text>
            <Text variant="footnote" color="secondary">
              {r.text}
            </Text>
          </View>
        ))}
      </Card>

      <GroupedList header={t('energy.page.settingTitle')}>
        <ActivityBonusSettingRow />
      </GroupedList>

      <GroupedList header={t('energy.page.sourcesTitle')}>
        {ENERGY_SOURCES.map((s) => (
          <ListRow
            key={s.n}
            title={`[${s.n}] ${s.title}`}
            subtitle={t(`energy.page.sourceNote.n${s.n}`)}
            accessibilityLabel={t('energy.page.sourceA11y', { n: s.n, title: s.title })}
            onPress={() => void WebBrowser.openBrowserAsync(s.url)}
          />
        ))}
      </GroupedList>
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  item: { gap: spacing.xxs, paddingTop: spacing.xs },
  bullet: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
});
