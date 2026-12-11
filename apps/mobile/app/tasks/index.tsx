import { time } from '@aurafit/core';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { localToday } from '@/features/coach/lib/clock';
import { useFormat } from '@/features/coach/lib/format';
import { useDailySummaries } from '@/features/health/api';
import { RowActionButton } from '@/features/nutrition/components/RowActionButton';
import {
  TaskLimitError,
  useAddTask,
  useRemoveTask,
  useSetTaskLog,
  useTaskDefinitions,
  useTaskLogs,
  useTaskTemplates,
  type TaskDefinition,
} from '@/features/tasks/api';
import { restorableFocusSession } from '@/features/tasks/focusSession';
import { DEFAULT_FOCUS_MIN, MAX_ACTIVE_TASKS, isTaskComplete, taskProgress, tasksForWeekday } from '@/features/tasks/logic';
import { useLanguage } from '@/i18n';
import { useAuth } from '@/lib/auth';
import {
  Button,
  Chip,
  FadeIn,
  GroupedList,
  Screen,
  Skeleton,
  SkeletonGroup,
  SkeletonRows,
  SkeletonText,
  Stepper,
  SymbolIcon,
  Text,
  TextField,
  dialog,
  haptics,
  radii,
  spacing,
  useTheme,
  MIN_TOUCH,
} from '@/ui';
import { sfx } from '@/lib/sfx';

/** Web: a visible remove button per task – long-press cannot be discovered with a mouse or keyboard. */
const REMOVE_BUTTON = Platform.OS === 'web';
/** Widths of the loading template chips. */
const CHIP_SKELETON = [112, 92, 128, 84] as const;

/** Sống chất lượng – daily tasks of 4 kinds (TSK-01) + template library (TSK-03). */
export default function TasksScreen() {
  const { t } = useTranslation(['tasks', 'common']);
  const router = useRouter();
  const { colors } = useTheme();
  const f = useFormat();
  const [language] = useLanguage();
  const { user } = useAuth();
  const today = localToday();
  const defs = useTaskDefinitions();
  const logs = useTaskLogs(today);
  const templates = useTaskTemplates();
  const summary = useDailySummaries(today, today);
  const setLog = useSetTaskLog(today);
  const add = useAddTask();
  const remove = useRemoveTask();
  const [custom, setCustom] = useState('');
  const [error, setError] = useState<string | null>(null);
  /** Task of a focus session still running (or paused) after leaving the timer / a reload. */
  const readFocusTask = () => restorableFocusSession(user?.id ?? null, Date.now())?.taskId ?? null;
  const [focusTaskId, setFocusTaskId] = useState(readFocusTask);
  useFocusEffect(
    useCallback(() => {
      setFocusTaskId(readFocusTask());
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id]),
  );

  const all = defs.data ?? [];
  const scheduled = tasksForWeekday(all, time.isoWeekday(today));
  const progress = taskProgress(scheduled, logs.data ?? []);
  const logOf = (id: string) => (logs.data ?? []).find((l) => l.task_id === id);
  const usedCodes = new Set(all.map((d) => d.template_code).filter(Boolean));
  const available = (templates.data ?? []).filter((tpl) => !usedCodes.has(tpl.code));
  const full = all.length >= MAX_ACTIVE_TASKS;
  const listLoading = defs.isLoading || logs.isLoading;
  // `available` hides templates already in use, so it needs the definitions too.
  const templatesLoading = templates.isLoading || defs.isLoading;

  const onError = (e: unknown) => {
    haptics.error();
    setError(e instanceof TaskLimitError ? t('tasks:limit') : t('tasks:error'));
  };

  const setValue = (task: TaskDefinition, value: number) =>
    setLog.mutate(
      { taskId: task.id, value, completed: isTaskComplete(task.kind, value, task.target_value) },
      { onError },
    );

  const confirmRemove = async (task: TaskDefinition) => {
    const ok = await dialog.confirm({
      title: t('tasks:removeTitle'),
      message: t('tasks:removeBody'),
      confirmLabel: t('tasks:remove'),
      cancelLabel: t('common:actions.cancel'),
      destructive: true,
    });
    if (ok) remove.mutate(task.id, { onError });
  };

  return (
    <>
      <BackHeader />
      <Screen title={t('tasks:title')}>
        {listLoading ? (
          <SkeletonText variant="subheadline" width="45%" />
        ) : (
          <FadeIn>
            <Text variant="subheadline" color="secondary">
              {t('tasks:summary', progress)}
            </Text>
          </FadeIn>
        )}
        {!user ? (
          <Text variant="footnote" color="secondary">
            {t('tasks:preview')}
          </Text>
        ) : null}
        {error ? (
          <Text variant="footnote" color="destructive" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}

        {listLoading ? (
          <SkeletonRows rows={3} subtitle />
        ) : (
          <FadeIn>
            <GroupedList footer={user && !defs.isLoading && all.length === 0 ? t('tasks:empty') : undefined}>
              {scheduled.map((task) => {
                const removing = remove.isPending && remove.variables === task.id;
                const log = logOf(task.id);
                const value = Number(log?.value ?? 0);
                const done = !!log?.is_completed;
                const kind = task.kind as 'check' | 'count' | 'timer' | 'auto';
                const target = task.target_value ?? 1;
                let meta = t(`tasks:kinds.${kind}`);
                let trailing: React.ReactNode = null;
                if (kind === 'check') {
                  meta = `${meta} · ${t('tasks:everyDay')}`;
                  trailing = (
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: done }}
                      accessibilityLabel={done ? t('tasks:markUndone', { name: task.title }) : t('tasks:markDone', { name: task.title })}
                      onPress={() => {
                        haptics.light();
                        sfx.play(done ? 'undo' : 'tick');
                        setValue(task, done ? 0 : 1);
                      }}
                      style={styles.checkHit}>
                      <View
                        style={[
                          styles.check,
                          done ? { backgroundColor: colors.tint } : { borderWidth: 2, borderColor: colors.separatorStrong },
                        ]}>
                        {done ? <SymbolIcon name="checkmark" size={15} color={colors.onTint} weight="bold" /> : null}
                      </View>
                    </Pressable>
                  );
                } else if (kind === 'count') {
                  meta = `${meta} · ${t('tasks:countTarget', { target: f.num(target), unit: task.unit ?? '' }).trim()}`;
                  trailing = (
                    <Stepper
                      value={value}
                      onChange={(v) => setValue(task, v)}
                      min={0}
                      max={9999}
                      format={(v) => `${f.num(v)}/${f.num(target)}`}
                      accessibilityLabel={task.title}
                      decrementLabel={t('common:actions.decrease')}
                      incrementLabel={t('common:actions.increase')}
                    />
                  );
                } else if (kind === 'timer') {
                  meta = `${meta} · ${t('tasks:timerSessions', { done: f.num(value), target: f.num(target), min: DEFAULT_FOCUS_MIN })}`;
                  const resumes = focusTaskId === task.id;
                  trailing = (
                    <Button
                      title={resumes ? t('tasks:resume') : t('tasks:start')}
                      accessibilityLabel={resumes ? t('tasks:resumeA11y', { name: task.title }) : t('tasks:startA11y', { name: task.title })}
                      size="small"
                      variant="tinted"
                      onPress={() =>
                        router.push({
                          pathname: '/tasks/focus',
                          params: { taskId: task.id, title: task.title, done: String(value), target: String(target) },
                        })
                      }
                    />
                  );
                } else {
                  const steps = summary.data?.[0]?.steps ?? null;
                  meta = t('tasks:autoMeta');
                  trailing = summary.isLoading ? (
                    <SkeletonText variant="headline" width={48} />
                  ) : (
                    <Text variant="headline" color={steps != null && steps >= target ? 'tint' : 'label'}>
                      {steps != null ? f.num(steps) : '—'}
                    </Text>
                  );
                }
                const content = (
                  <>
                    <View style={styles.texts}>
                      <Text variant="body" color={done ? 'secondary' : 'label'}>
                        {task.title}
                      </Text>
                      <Text variant="footnote" color="secondary" numberOfLines={2}>
                        {meta}
                      </Text>
                    </View>
                    {trailing}
                  </>
                );
                return REMOVE_BUTTON ? (
                  <View key={task.id} style={[styles.row, styles.rowWithAction]}>
                    {content}
                    {removing ? (
                      <View style={styles.actionHit}>
                        <ActivityIndicator color={colors.secondaryLabel} />
                      </View>
                    ) : (
                      <RowActionButton
                        symbol="trash"
                        destructive
                        accessibilityLabel={t('tasks:removeA11y', { name: task.title })}
                        onPress={() => void confirmRemove(task)}
                      />
                    )}
                  </View>
                ) : (
                  <Pressable
                    key={task.id}
                    onLongPress={() => void confirmRemove(task)}
                    disabled={removing}
                    accessibilityHint={t('tasks:removeTitle')}
                    accessibilityState={{ busy: removing }}
                    style={styles.row}>
                    {content}
                    {removing ? <ActivityIndicator color={colors.secondaryLabel} /> : null}
                  </Pressable>
                );
              })}
            </GroupedList>
          </FadeIn>
        )}

        {user ? (
          <View style={{ gap: spacing.sm }}>
            <Text variant="footnote" color="secondary" style={styles.caption}>
              {t('tasks:templatesTitle')}
            </Text>
            {templatesLoading ? (
              <SkeletonGroup style={styles.chips}>
                {CHIP_SKELETON.map((w, i) => (
                  <Skeleton key={i} width={w} height={34} radius={radii.pill} />
                ))}
              </SkeletonGroup>
            ) : (
              <FadeIn style={styles.chips}>
                {available.map((tpl) => {
                  const title = language === 'vi' ? tpl.title_vi : tpl.title_en;
                  return (
                    <Chip
                      key={tpl.code}
                      label={title}
                      symbol="plus"
                      disabled={full || add.isPending}
                      onPress={() => add.mutate({ template: tpl, title, activeCount: all.length }, { onError })}
                    />
                  );
                })}
              </FadeIn>
            )}
            <View style={styles.customRow}>
              <View style={styles.flex}>
                <TextField
                  value={custom}
                  onChangeText={setCustom}
                  placeholder={t('tasks:customPlaceholder')}
                  accessibilityLabel={t('tasks:custom')}
                  maxLength={80}
                />
              </View>
              <Button
                title={t('tasks:add')}
                accessibilityLabel={t('tasks:addA11y', { name: custom })}
                size="medium"
                variant="tinted"
                disabled={full || custom.trim().length === 0}
                loading={add.isPending}
                onPress={() =>
                  add.mutate(
                    { title: custom, activeCount: all.length },
                    {
                      onSuccess: () => {
                        haptics.success();
                        setCustom('');
                      },
                      onError,
                    },
                  )
                }
              />
            </View>
          </View>
        ) : null}
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    minHeight: MIN_TOUCH + 16,
  },
  /** The 44-pt remove button's glyph lines up with the 16-pt gutter. */
  rowWithAction: { paddingRight: spacing.xs, gap: spacing.sm },
  texts: { flex: 1, gap: 2 },
  checkHit: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  /** Same box as `RowActionButton`, so the row keeps its width while removing. */
  actionHit: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  check: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  caption: { paddingHorizontal: spacing.lg },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  customRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
});
