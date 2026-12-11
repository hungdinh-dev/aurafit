import { health, time } from '@aurafit/core';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Easing, Pressable, StyleSheet, Text as RNText, View } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { localToday } from '@/features/coach/lib/clock';
import { useFormat } from '@/features/coach/lib/format';
import { useAddMeasure, useMeasureSamples } from '@/features/health/tracking';
import { useAuth } from '@/lib/auth';
import { useUnsavedChangesGuard } from '@/lib/useUnsavedChangesGuard';
import { sfx } from '@/lib/sfx';
import {
  Button,
  Card,
  Chip,
  GroupedList,
  ListRow,
  Screen,
  Text,
  TextField,
  haptics,
  spacing,
  useReducedMotion,
  useTheme,
} from '@/ui';

const MOOD_EMOJI: Record<health.MoodScore, string> = { 1: '😞', 2: '🙁', 3: '😐', 4: '🙂', 5: '😄' };

/** Tâm trạng & bài thở (GĐ4): check-in 1–5 + stress, a 1-minute slow-breathing exercise, last 7 days. */
export default function MoodScreen() {
  const { t } = useTranslation(['health', 'common']);
  const f = useFormat();
  const { user } = useAuth();
  const today = localToday();
  const from = time.addDays(today, -6);
  const samples = useMeasureSamples('mood', from);
  const add = useAddMeasure();

  const [mood, setMood] = useState<health.MoodScore | null>(null);
  const [stress, setStress] = useState<health.MoodScore | null>(null);
  const [note, setNote] = useState('');
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  useUnsavedChangesGuard(mood != null || stress != null || note.trim().length > 0);

  const days = health.moodByDay(
    (samples.data ?? []).map((s) => ({
      local_date: s.local_date,
      mood: s.value,
      stress: health.parseMoodMetadata(s.metadata).stress,
    })),
  );
  const avg = health.moodAverage(days);

  const onSave = () => {
    if (mood == null) return;
    add.mutate(
      { type: 'mood', unit: 'score', value: mood, metadata: health.moodMetadata({ stress, note }) },
      {
        onSuccess: () => {
          haptics.success();
          sfx.play('pop');
          setMessage({ text: t('health:mood.saved'), error: false });
          setMood(null);
          setStress(null);
          setNote('');
        },
        onError: () => {
          haptics.error();
          setMessage({ text: t('health:mood.saveError'), error: true });
        },
      },
    );
  };

  return (
    <>
      <BackHeader />
      <Screen title={t('health:mood.title')}>
        <Card style={styles.stack}>
          <Text variant="headline" accessibilityRole="header">
            {t('health:mood.checkIn')}
          </Text>
          <View style={styles.faces} accessibilityRole="radiogroup">
            {health.MOOD_SCORES.map((s) => (
              <Face
                key={s}
                emoji={MOOD_EMOJI[s]}
                label={t(`health:mood.moodLabel.${s}`)}
                selected={mood === s}
                onPress={() => {
                  haptics.selection();
                  setMood(s);
                  setMessage(null);
                }}
              />
            ))}
          </View>
          <Text variant="footnote" color="secondary">
            {t('health:mood.stress')}
          </Text>
          <View style={styles.chips}>
            {health.MOOD_SCORES.map((s) => (
              <Chip
                key={s}
                label={t(`health:mood.stressLabel.${s}`)}
                selected={stress === s}
                onPress={() => setStress(stress === s ? null : s)}
              />
            ))}
          </View>
          <TextField label={t('health:mood.note')} value={note} onChangeText={setNote} maxLength={300} multiline />
          {message ? (
            <Text variant="footnote" color={message.error ? 'destructive' : 'tint'} accessibilityLiveRegion="polite">
              {message.text}
            </Text>
          ) : null}
          <Button title={t('health:mood.save')} onPress={onSave} disabled={!user || mood == null} loading={add.isPending} />
        </Card>

        <Breathing />

        <GroupedList
          header={t('health:mood.week')}
          footer={
            avg
              ? avg.stress != null
                ? t('health:mood.avg', { mood: f.num(avg.mood, 1), stress: f.num(avg.stress, 1) })
                : t('health:mood.avgNoStress', { mood: f.num(avg.mood, 1) })
              : t('health:mood.empty')
          }>
          {[...days].reverse().map((d) => {
            const rounded = Math.min(5, Math.max(1, Math.round(d.mood))) as health.MoodScore;
            return (
              <ListRow
                key={d.local_date}
                title={`${MOOD_EMOJI[rounded]}  ${f.dayMonth(d.local_date)}`}
                subtitle={d.stress != null ? t('health:mood.dayStress', { stress: f.num(d.stress, 1) }) : undefined}
                value={t('health:mood.dayValue', { mood: f.num(d.mood, 1) })}
              />
            );
          })}
        </GroupedList>

        <Text variant="caption" color="secondary">
          {t('health:mood.help')}
        </Text>
      </Screen>
    </>
  );
}

function Face({ emoji, label, selected, onPress }: { emoji: string; label: string; selected: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.face,
        {
          backgroundColor: selected ? colors.tintSoft : pressed ? colors.surfaceNested : colors.fill,
          borderColor: selected ? colors.tint : 'transparent',
        },
      ]}>
      <RNText style={styles.faceEmoji} allowFontScaling={false}>
        {emoji}
      </RNText>
      <Text variant="caption" align="center" numberOfLines={2} color={selected ? 'tint' : 'label'}>
        {label}
      </Text>
    </Pressable>
  );
}

/** 4 s in, 6 s out, 6 rounds: a circle grows and shrinks (static with Reduce Motion), phase + countdown. */
function Breathing() {
  const { t } = useTranslation('health');
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [finished, setFinished] = useState(false);
  const [scale] = useState(() => new Animated.Value(0.6));

  const elapsed = startedAt != null ? (now - startedAt) / 1000 : 0;
  const phase = startedAt != null ? health.breathingPhase(elapsed) : null;

  useEffect(() => {
    if (startedAt == null) return;
    const id = setInterval(() => {
      const ts = Date.now();
      if (health.breathingPhase((ts - startedAt) / 1000).phase === 'done') {
        setStartedAt(null);
        setFinished(true);
        haptics.success();
        sfx.play('chime');
      } else {
        setNow(ts);
      }
    }, 200);
    return () => clearInterval(id);
  }, [startedAt]);

  const currentPhase = phase?.phase;
  const round = phase?.round;
  useEffect(() => {
    if (reduced || startedAt == null || currentPhase == null || currentPhase === 'done') return;
    const inhale = currentPhase === 'inhale';
    Animated.timing(scale, {
      toValue: inhale ? 1 : 0.6,
      duration: (inhale ? health.BREATHING.inhaleSec : health.BREATHING.exhaleSec) * 1000,
      easing: Easing.inOut(Easing.sin),
      useNativeDriver: true,
    }).start();
    haptics.light();
  }, [currentPhase, round, reduced, scale, startedAt]);

  const start = () => {
    setFinished(false);
    scale.setValue(0.6);
    const ts = Date.now();
    setNow(ts);
    setStartedAt(ts);
  };
  const stop = () => {
    setStartedAt(null);
    scale.stopAnimation();
    scale.setValue(0.6);
  };

  const running = startedAt != null && phase != null && phase.phase !== 'done';
  const label = running ? t(phase.phase === 'inhale' ? 'mood.breath.inhale' : 'mood.breath.exhale') : null;

  return (
    <Card style={[styles.stack, styles.center]}>
      <Text variant="headline" accessibilityRole="header" align="center">
        {t('mood.breath.title')}
      </Text>
      <Text variant="footnote" color="secondary" align="center">
        {t('mood.breath.body')}
      </Text>
      <View style={styles.circleBox} accessibilityLiveRegion="polite">
        <Animated.View
          style={[styles.circle, { backgroundColor: colors.tintSoft, borderColor: colors.tint, transform: [{ scale }] }]}
        />
        <View style={styles.circleText}>
          {running && phase ? (
            <>
              <Text variant="headline" align="center">
                {label}
              </Text>
              <Text variant="metric" align="center">
                {phase.remainingSec}
              </Text>
              <Text variant="caption" color="secondary" align="center">
                {t('mood.breath.round', { round: phase.round, rounds: health.BREATHING.rounds })}
              </Text>
            </>
          ) : finished ? (
            <Text variant="subheadline" align="center" style={styles.doneText}>
              {t('mood.breath.done')}
            </Text>
          ) : null}
        </View>
      </View>
      <Button
        title={running ? t('mood.breath.stop') : t('mood.breath.start')}
        variant={running ? 'gray' : 'filled'}
        size="medium"
        onPress={running ? stop : start}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
  center: { alignItems: 'stretch' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  faces: { flexDirection: 'row', gap: 6 },
  face: {
    flex: 1,
    minWidth: 0,
    minHeight: 76,
    borderWidth: 2,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
    gap: 2,
  },
  faceEmoji: { fontSize: 28, lineHeight: 34 },
  circleBox: { height: 200, alignItems: 'center', justifyContent: 'center' },
  circle: { width: 180, height: 180, borderRadius: 90, borderWidth: 2 },
  circleText: { position: 'absolute', alignItems: 'center', gap: 2, maxWidth: 160 },
  doneText: { maxWidth: 160 },
});
