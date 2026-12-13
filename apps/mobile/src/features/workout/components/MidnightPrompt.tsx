/**
 * WRK-26 · hỏi khi bắt đầu sau 0 giờ (MidnightPrompt mockup). Tapping start between 00:00 and
 * 02:59 asks first: log yesterday's workout (past-workout form on yesterday) or start a new one
 * (unchanged behaviour: the session counts for today). Never moves the day silently. "Don't ask
 * again" is kept on the device (`shouldAskAtMidnight`).
 */
import { time } from '@aurafit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useLanguage } from '@/i18n';
import { deviceTimeZone } from '@/lib/locale';
import { kv } from '@/lib/storage';
import { BottomSheet, Button, SymbolIcon, Text, haptics, radii, spacing, useTheme, type SFSymbol } from '@/ui';

import { formatTime } from '../format';
import { isBeforeCutoff } from '../pastLog';
import { dayLabel } from './PastLogParts';

const DONT_ASK_KEY = 'aurafit.workout.midnightDontAsk';

/** True when a start tapped at `now` should ask first (00:00–02:59 and not turned off). */
export function shouldAskAtMidnight(now: Date = new Date()): boolean {
  return isBeforeCutoff(now, deviceTimeZone()) && !kv.getBoolean(DONT_ASK_KEY);
}

export interface MidnightPromptProps {
  visible: boolean;
  /** When the start was tapped. */
  now: Date;
  onLogYesterday: () => void;
  onStartNew: () => void;
  onClose: () => void;
}

export function MidnightPrompt({ visible, now, onLogYesterday, onStartNew, onClose }: MidnightPromptProps) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const [language] = useLanguage();
  const [dontAsk, setDontAsk] = useState(false);
  const zone = deviceTimeZone();
  const today = time.localDate(now, zone);
  const yesterday = time.addDays(today, -1);
  const todayText = dayLabel(today, language);
  const yesterdayText = dayLabel(yesterday, language);

  const remember = () => {
    if (dontAsk) kv.setBoolean(DONT_ASK_KEY, true);
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      accessibilityLabel={t('pastLog.midnight.title', { time: formatTime(now.toISOString(), language), date: todayText })}
      maxHeight={0.9}>
      <View style={styles.body}>
        <View style={[styles.moon, { backgroundColor: colors.fill }]}>
          <SymbolIcon name="moon.fill" size={26} color="tint" />
        </View>
        <View style={styles.head}>
          <Text variant="title" align="center" accessibilityRole="header">
            {t('pastLog.midnight.title', { time: formatTime(now.toISOString(), language), date: todayText })}
          </Text>
          <Text variant="subheadline" color="secondary" align="center">
            {t('pastLog.midnight.body')}
          </Text>
        </View>

        <Choice
          symbol="clock.arrow.circlepath"
          primary
          title={t('pastLog.midnight.logYesterday', { date: yesterdayText })}
          subtitle={t('pastLog.midnight.logYesterdaySub')}
          onPress={() => {
            remember();
            onLogYesterday();
          }}
        />
        <Choice
          symbol="play.fill"
          title={t('pastLog.midnight.startNew')}
          subtitle={t('pastLog.midnight.startNewSub', { date: todayText })}
          onPress={() => {
            remember();
            onStartNew();
          }}
        />

        <View style={[styles.info, { backgroundColor: colors.surfaceNested }]}>
          <SymbolIcon name="info.circle" size={16} color="secondary" />
          <Text variant="footnote" color="secondary" style={styles.flex}>
            {t('pastLog.midnight.info', { cutoff: time.formatTimeOfDay(time.CLOSE_DAY_HOUR * 60), date: yesterdayText })}
          </Text>
        </View>

        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: dontAsk }}
          aria-checked={dontAsk}
          onPress={() => {
            haptics.selection();
            setDontAsk(!dontAsk);
          }}
          style={styles.check}>
          <View
            style={[
              styles.box,
              dontAsk ? { backgroundColor: colors.tint, borderColor: colors.tint } : { borderColor: colors.separatorStrong },
            ]}>
            {dontAsk ? <SymbolIcon name="checkmark" size={14} color="onTint" /> : null}
          </View>
          <Text variant="subheadline" style={styles.flex}>
            {t('pastLog.midnight.dontAsk')}
          </Text>
        </Pressable>

        <Button title={t('pastLog.midnight.cancel')} variant="plain" size="medium" block onPress={onClose} />
      </View>
    </BottomSheet>
  );
}

function Choice({
  symbol,
  title,
  subtitle,
  primary = false,
  onPress,
}: {
  symbol: SFSymbol;
  title: string;
  subtitle: string;
  primary?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${subtitle}`}
      onPress={() => {
        haptics.light();
        onPress();
      }}
      style={({ pressed }) => [
        styles.choice,
        { backgroundColor: primary ? colors.tint : colors.surfaceNested, opacity: pressed ? 0.75 : 1 },
      ]}>
      <SymbolIcon name={symbol} size={20} color={primary ? 'onTint' : 'label'} />
      <View style={styles.flex}>
        <Text variant="headline" color={primary ? 'onTint' : 'label'}>
          {title}
        </Text>
        <Text variant="footnote" color={primary ? 'onTint' : 'secondary'}>
          {subtitle}
        </Text>
      </View>
      <SymbolIcon name="chevron.right" size={14} color={primary ? 'onTint' : 'tertiary'} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md, paddingBottom: spacing.sm },
  head: { gap: spacing.xs },
  moon: { width: 56, height: 56, borderRadius: 28, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 2 },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 64,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.inner,
  },
  info: { flexDirection: 'row', gap: spacing.sm, padding: spacing.md, borderRadius: radii.inner },
  check: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
