import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, StyleSheet, View } from 'react-native';

import {
  adminErrorKey,
  canEditConfig,
  canPublishConfig,
  useAdminConfig,
  usePublishConfig,
  useRollbackConfig,
  type ConfigHistoryEntry,
} from '@/features/admin/api';
import {
  AccessState,
  AdminSection,
  HistoryList,
  LiveStatus,
  Notice,
  adminContentStyle,
  useAdminAccess,
} from '@/features/admin/components/common';
import { AdminFrame, useAdminWide } from '@/features/admin/components/frame';
import { ConfirmedNotice, ReauthStep } from '@/features/admin/components/ReauthStep';
import { ContrastRow, SwatchRow, TodayPreview } from '@/features/admin/components/theme';
import { AdminWidePage, HistoryTable, WideColumns } from '@/features/admin/components/wide';
import {
  choiceOf,
  configFromDraft,
  draftOf,
  isHex,
  normalizeHex,
  presetByKey,
  presetConfig,
  sameTheme,
  type ThemeChoice,
  type ThemeDraft,
} from '@/features/admin/themeEditor';
import { loadReturnedWork, themeReturnSchema } from '@/features/admin/reauth';
import { useReauthGate } from '@/features/admin/useReauthGate';
import { applyThemeNow } from '@/features/appConfig/api';
import {
  THEME_PRESETS,
  contrastChecks,
  defaultThemeConfig,
  type ThemeConfig,
} from '@/features/appConfig/theme';
import { useLanguage } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { useUnsavedChangesGuard } from '@/lib/useUnsavedChangesGuard';
import { Button, GroupedList, ListRow, Screen, SkeletonRows, TextField, dialog, haptics, radii, spacing, useTheme } from '@/ui';

/**
 * Màu mặc định của app – the accent of the sign-in screen and of accounts without their own colour
 * (AdminThemeDefault.dc.html · A24b, UI-05). Presets or two hand-picked
 * colours, the four WCAG checks, a light + dark preview of the candidate (the app keeps its
 * colours meanwhile), publish / roll back. Only the accent changes; nutrition, warning and
 * recovery colours are fixed. Other devices pick it up at their next start; this one right away,
 * unless the admin's own account has a colour of its own.
 */
export default function AdminThemeScreen() {
  const { t } = useTranslation(['admin', 'common']);
  const [language] = useLanguage();
  const { colors } = useTheme();
  const { user } = useAuth();
  const wide = useAdminWide();
  const access = useAdminAccess();
  const allowed = access.state === 'ok' && canEditConfig(access.role);
  const publisher = access.state === 'ok' && canPublishConfig(access.role);
  const query = useAdminConfig('theme', allowed);
  const publish = usePublishConfig('theme');
  const rollback = useRollbackConfig('theme');
  /** Back from confirming with Google: the palette that was being published. */
  const [returned] = useState(() => loadReturnedWork('/admin/theme', user?.id ?? null, themeReturnSchema));
  /** Local choice; null = show what is live. */
  const [edit, setEdit] = useState<{ choice: ThemeChoice; draft: ThemeDraft } | null>(() => {
    const work = returned?.data.edit;
    return work ? { choice: presetByKey(work.choice)?.key ?? 'custom', draft: work.draft } : null;
  });

  const fail = (error: unknown) => {
    haptics.error();
    void dialog.notify({ title: t(adminErrorKey(error)) });
  };
  const gate = useReauthGate(fail, returned);
  // Local colour edits are lost when leaving before publishing.
  useUnsavedChangesGuard(edit != null && !gate.leaving);
  const title = t('theme.title');

  if (access.state !== 'ok' || !allowed) {
    return (
      <AdminFrame>
        <AccessState access={access.state === 'ok' ? { state: 'none' } : access} title={title} />
      </AdminFrame>
    );
  }

  if (gate.pending) {
    return (
      <AdminFrame>
        <ReauthStep gate={gate} title={title} path="/admin/theme" work={{ purpose: gate.pending.purpose, edit }} />
      </AdminFrame>
    );
  }

  const data = query.data;
  const liveConfig: ThemeConfig = data?.live?.body ?? defaultThemeConfig();
  const liveChoice = choiceOf(liveConfig);
  const current = edit ?? { choice: liveChoice, draft: draftOf(liveConfig) };
  const candidate = configFromDraft(current.draft);
  const checks = candidate ? contrastChecks(candidate) : null;
  const passes = !!checks && checks.every((c) => c.pass);
  const changed = !!candidate && !sameTheme(candidate, liveConfig);
  const busy = publish.isPending || rollback.isPending;

  const nameOf = (choice: ThemeChoice, lang = language) =>
    choice === 'custom' ? t('theme.customName') : (presetByKey(choice)?.name[lang] ?? t('theme.customName'));
  const candidateName = candidate ? nameOf(choiceOf(candidate)) : nameOf(current.choice);

  const pickPreset = (choice: ThemeChoice) => {
    if (choice === 'custom') {
      // Start from the colours on screen.
      setEdit({ choice, draft: current.draft });
      return;
    }
    setEdit({ choice, draft: draftOf(presetConfig(choice)) });
  };

  const setHex = (scheme: keyof ThemeDraft, value: string) =>
    setEdit({ choice: 'custom', draft: { ...current.draft, [scheme]: value } });

  const publishNow = async () => {
    if (!candidate) return;
    const config = candidate;
    const name = candidateName;
    const ok = await dialog.confirm({
      title: t('theme.publishTitle', { name }),
      message: t('theme.publishBody'),
      confirmLabel: t('theme.publishConfirm'),
      cancelLabel: t('common:actions.cancel'),
    });
    if (!ok) return;
    await gate.run('publish', async () => {
      // The note names the palette in the history list.
      const version = await publish.mutateAsync({ body: config, note: nameOf(choiceOf(config)) });
      applyThemeNow(config); // this device now; others at their next start
      setEdit(null);
      haptics.success();
      void dialog.notify({ title: t('theme.published', { name, version }), message: t('theme.publishedBody') });
    });
  };

  const rollbackTo = async (entry: ConfigHistoryEntry) => {
    const next = (data?.live?.version ?? 0) + 1;
    const ok = await dialog.confirm({
      title: t('history.rollbackTitle', { version: entry.version }),
      message: t('theme.rollbackBody', { version: entry.version, next }),
      confirmLabel: t('history.rollbackConfirm'),
      cancelLabel: t('common:actions.cancel'),
    });
    if (!ok) return;
    await gate.run('rollback', async () => {
      const version = await rollback.mutateAsync(entry.version);
      const fresh = await query.refetch();
      applyThemeNow(fresh.data?.live?.body ?? null);
      setEdit(null);
      haptics.success();
      void dialog.notify({ title: t('history.rolledBackDone', { from: entry.version, version }) });
    });
  };

  const publishLabel = !candidate
    ? t('theme.fixHex')
    : !changed
      ? t('theme.inUse')
      : !passes
        ? t('theme.notPassing')
        : t('theme.publish', { name: candidateName });

  const hexField = (scheme: keyof ThemeDraft, label: string) => {
    const value = current.draft[scheme];
    const valid = isHex(normalizeHex(value));
    return (
      <TextField
        label={label}
        value={value}
        onChangeText={(v) => setHex(scheme, v)}
        onBlur={() => valid && setHex(scheme, normalizeHex(value))}
        autoCapitalize="characters"
        autoCorrect={false}
        spellCheck={false}
        maxLength={7}
        placeholder={t('theme.hexPlaceholder')}
        error={!valid}
        message={valid ? t('theme.tintUse') : t('theme.hexError')}
      />
    );
  };

  const loading = query.isLoading ? (
    <SkeletonRows rows={6} />
  ) : query.isError ? (
    <>
      <Notice tone="danger" title={t('loadError')} text={t(adminErrorKey(query.error))} />
      <Button title={t('common:actions.retry')} variant="gray" block={!wide} onPress={() => void query.refetch()} />
    </>
  ) : null;

  const status = (
    <>
      <ConfirmedNotice gate={gate} />
      <LiveStatus live={data?.live ?? null} extra={t('theme.applyNote')} />
      <Notice text={t('theme.live', { name: nameOf(liveChoice) })} symbol="checkmark.seal.fill" />
      {data?.live && !data.live.body ? <Notice tone="warning" text={t('theme.unreadable')} /> : null}
    </>
  );

  const presets = (
    <AdminSection title={t('theme.presets')} note={t('theme.presetsNote')}>
      <View accessibilityRole="radiogroup" style={[styles.group, { backgroundColor: colors.surface }]}>
        {THEME_PRESETS.map((p, i) => (
          <View key={p.key}>
            {i > 0 ? <View style={[styles.separator, { backgroundColor: colors.separator }]} /> : null}
            <SwatchRow
              name={p.name[language]}
              dark={p.dark}
              light={p.light}
              selected={current.choice === p.key}
              live={liveChoice === p.key}
              onPress={() => pickPreset(p.key)}
            />
          </View>
        ))}
        <View style={[styles.separator, { backgroundColor: colors.separator }]} />
        <SwatchRow
          name={t('theme.custom')}
          dark={null}
          light={null}
          selected={current.choice === 'custom'}
          live={liveChoice === 'custom'}
          onPress={() => pickPreset('custom')}
        />
      </View>
    </AdminSection>
  );

  const tints =
    current.choice === 'custom' ? (
      <AdminSection title={t('theme.colors')}>
        {hexField('dark', t('theme.darkTint'))}
        {hexField('light', t('theme.lightTint'))}
      </AdminSection>
    ) : (
      <GroupedList header={t('theme.colors')}>
        <ListRow title={t('theme.darkTint')} subtitle={t('theme.tintUse')} value={current.draft.dark} />
        <ListRow title={t('theme.lightTint')} subtitle={t('theme.tintUse')} value={current.draft.light} />
      </GroupedList>
    );

  const contrast = (
    <>
      {checks ? (
        <AdminSection title={t('theme.contrast')} note={t('theme.contrastNote')}>
          <View style={[styles.group, { backgroundColor: colors.surface }]}>
            {checks.map((c, i) => (
              <View key={c.id}>
                {i > 0 ? <View style={[styles.separator, { backgroundColor: colors.separator }]} /> : null}
                <ContrastRow check={c} name={t(`theme.checks.${c.id}`)} />
              </View>
            ))}
          </View>
        </AdminSection>
      ) : null}
      {checks && !passes ? <Notice tone="danger" text={t('theme.failAlert')} /> : null}
      <Notice text={t('theme.fixedNote')} />
    </>
  );

  const preview = candidate ? (
    <AdminSection title={t('theme.preview')}>
      <View style={styles.previews}>
        <TodayPreview config={candidate} scheme="dark" />
        <TodayPreview config={candidate} scheme="light" />
      </View>
    </AdminSection>
  ) : null;

  const resetButton =
    edit && changed ? (
      <Button title={t('theme.reset')} variant="gray" size="medium" block={!wide} disabled={busy} onPress={() => setEdit(null)} />
    ) : null;

  const publishButton = publisher ? (
    <Button
      title={publishLabel}
      size={wide ? 'medium' : 'large'}
      block={!wide}
      loading={publish.isPending}
      disabled={busy || !candidate || !changed || !passes}
      onPress={() => void publishNow()}
    />
  ) : null;

  const history = {
    history: data?.history ?? [],
    canRollback: publisher,
    busyVersion: rollback.isPending ? (rollback.variables ?? null) : null,
    onRollback: (entry: ConfigHistoryEntry) => void rollbackTo(entry),
  };

  // ---------------------------------------------------------------------------------------------
  // Wide window: palettes and checks on the left, the two previews on the right (A24)

  if (wide) {
    return (
      <AdminFrame>
        <AdminWidePage
          crumb={`${t('hub.content')} / ${title}`}
          title={title}
          actions={
            loading ? null : (
              <>
                {resetButton}
                {publishButton}
              </>
            )
          }>
          {loading ?? (
            <>
              {status}
              <WideColumns
                left={
                  <>
                    {presets}
                    {tints}
                    {contrast}
                  </>
                }
                right={
                  <>
                    {preview}
                    {publisher ? null : <Notice text={t('theme.editorOnly')} />}
                  </>
                }
              />
              <HistoryTable {...history} />
            </>
          )}
        </AdminWidePage>
      </AdminFrame>
    );
  }

  // ---------------------------------------------------------------------------------------------
  // Phone

  return (
    <AdminFrame>
      <Screen
        title={title}
        contentStyle={adminContentStyle}
        scrollProps={{
          refreshControl: <RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />,
        }}>
        {loading ?? (
          <>
            {status}
            {presets}
            {tints}
            {contrast}
            {preview}
            <AdminSection note={publisher ? undefined : t('theme.editorOnly')}>
              {resetButton}
              {publishButton}
            </AdminSection>
            <HistoryList {...history} />
          </>
        )}
      </Screen>
    </AdminFrame>
  );
}

const styles = StyleSheet.create({
  group: { borderRadius: radii.group, overflow: 'hidden' },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: spacing.lg },
  previews: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
});
